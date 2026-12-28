/* The fields a person asks a reader for (docs/READERS.md): what each may hold, the JSON schema a set of them
   becomes, and the check of the reply. Pure, so the page and the server hold one set to the same rules. */

export const FIELD_KINDS = ['choice', 'choices', 'text', 'number', 'yesno'] as const;
export type FieldKind = (typeof FIELD_KINDS)[number];

export interface FieldDef {
  /** Stable while the field exists; never shown and never sent to the model. */
  id: string;
  /** The person's own word for it ("Colour"). */
  label: string;
  kind: FieldKind;
  /** The allowed answers of a `choice` or `choices` field. */
  options?: string[];
  /** The unit of a `number` field ("cm"). */
  unit?: string;
  /** What to look for, in the person's words. */
  hint?: string;
}

export type FieldValue = string | string[] | number | boolean;
export const SURENESS = ['clear', 'guess', 'unsure'] as const;
export type Sureness = (typeof SURENESS)[number];

/** One field as read. A null value is always `unsure`, and `unsure` always has a null value. */
export interface Reading {
  id: string;
  value: FieldValue | null;
  sure: Sureness;
  /** One short reason ("The name is on the frame"). */
  why: string;
}

export const FIELD_LIMITS = {
  fields: 12,
  options: 30,
  label: 40,
  option: 40,
  hint: 160,
  unit: 12,
  text: 300,
  why: 160,
} as const;

export const hasOptions = (kind: FieldKind): boolean => kind === 'choice' || kind === 'choices';
const fold = (s: string): string => s.trim().toLocaleLowerCase('en-GB');
const repeated = (words: readonly string[]): string | undefined =>
  words.find((w, i) => words.findIndex((o) => fold(o) === fold(w)) !== i);

/** What is wrong with one field, in words, or null. */
export function fieldProblem(f: FieldDef): string | null {
  if (f.label.trim() === '') return 'Give this field a name.';
  if (f.label.length > FIELD_LIMITS.label) {
    return `Keep the name under ${FIELD_LIMITS.label} characters.`;
  }
  if (!hasOptions(f.kind)) return null;
  const options = f.options ?? [];
  if (options.length < 2) return 'Add at least two choices.';
  if (options.length > FIELD_LIMITS.options) return `Use at most ${FIELD_LIMITS.options} choices.`;
  if (options.some((o) => o.trim() === '' || o.length > FIELD_LIMITS.option)) {
    return `Each choice needs 1 to ${FIELD_LIMITS.option} characters.`;
  }
  const twice = repeated(options);
  return twice ? `"${twice}" is in the choices twice.` : null;
}

/** What is wrong with a set of fields, in words, or null when a reader may use it. */
export function fieldsProblem(fields: readonly FieldDef[]): string | null {
  if (fields.length === 0) return 'Add at least one field.';
  if (fields.length > FIELD_LIMITS.fields) return `Use at most ${FIELD_LIMITS.fields} fields.`;
  if (new Set(fields.map((f) => f.id)).size !== fields.length) return 'Two fields share an id.';
  const twice = repeated(fields.map((f) => f.label));
  if (twice) return `Two fields are called "${twice}".`;
  for (const f of fields) {
    const problem = fieldProblem(f);
    if (problem) return f.label.trim() === '' ? problem : `${f.label}: ${problem}`;
  }
  return null;
}

/** The model sees `f1`, `f2`…: the person's words are data, never part of the schema's shape. */
const keyOf = (index: number): string => `f${index + 1}`;

function valueSchema(f: FieldDef): Record<string, unknown> {
  switch (f.kind) {
    case 'choice':
      return { type: 'string', enum: f.options ?? [] };
    case 'choices':
      return { type: 'array', items: { type: 'string', enum: f.options ?? [] } };
    case 'number':
      return { type: 'number' };
    case 'yesno':
      return { type: 'boolean' };
    case 'text':
      return { type: 'string' };
  }
}

/** The JSON schema of the reply: every field required, every value allowed to be null. */
export function replySchema(fields: readonly FieldDef[]): Record<string, unknown> {
  const properties = Object.fromEntries(
    fields.map((f, i) => [
      keyOf(i),
      {
        type: 'object',
        properties: {
          value: { anyOf: [valueSchema(f), { type: 'null' }] },
          sure: { type: 'string', enum: [...SURENESS] },
          why: { type: 'string' },
        },
        required: ['value', 'sure', 'why'],
        additionalProperties: false,
      },
    ]),
  );
  return {
    type: 'object',
    properties,
    required: Object.keys(properties),
    additionalProperties: false,
  };
}

/** The fields as the model is told about them, as JSON (their words stay data). */
export function fieldBrief(fields: readonly FieldDef[]): string {
  return JSON.stringify(
    fields.map((f, i) => ({
      key: keyOf(i),
      name: f.label,
      answer: {
        choice: 'exactly one of the options',
        choices: 'every option that applies',
        text: 'a few words',
        number: f.unit ? `a number in ${f.unit}` : 'a number',
        yesno: 'true for yes, false for no',
      }[f.kind],
      ...(hasOptions(f.kind) ? { options: f.options } : {}),
      ...(f.hint ? { lookFor: f.hint } : {}),
    })),
  );
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** The person's own spelling of an answer, or undefined when it is not one of the options. */
const optionFor = (f: FieldDef, v: unknown): string | undefined =>
  typeof v === 'string' ? f.options?.find((o) => fold(o) === fold(v)) : undefined;

/** A value of the field's kind, or null for anything that is not one. */
function cleanValue(f: FieldDef, v: unknown): FieldValue | null {
  switch (f.kind) {
    case 'choice':
      return optionFor(f, v) ?? null;
    case 'choices': {
      if (!Array.isArray(v)) return null;
      const picked = [...new Set(v.map((x) => optionFor(f, x)).filter((x) => x !== undefined))];
      return picked.length > 0 ? picked : null;
    }
    case 'number':
      return typeof v === 'number' && Number.isFinite(v) ? v : null;
    case 'yesno':
      return typeof v === 'boolean' ? v : null;
    case 'text':
      return typeof v === 'string' && v.trim() !== '' ? v.trim().slice(0, FIELD_LIMITS.text) : null;
  }
}

/** The reply as readings, one per field in order, or null when it is not a reply at all. A value the
    field cannot hold becomes "not sure" instead of being passed on. */
export function readReply(fields: readonly FieldDef[], json: string): Reading[] | null {
  let reply: unknown;
  try {
    reply = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(reply)) return null;
  return fields.map((f, i): Reading => {
    const raw = reply[keyOf(i)];
    const answer = isRecord(raw) ? raw : {};
    const why = typeof answer.why === 'string' ? answer.why.trim().slice(0, FIELD_LIMITS.why) : '';
    const value = answer.sure === 'unsure' ? null : cleanValue(f, answer.value);
    if (value === null) return { id: f.id, value, sure: 'unsure', why };
    // a measurement judged by eye is a guess, however sure the model says it is
    const measured = f.kind === 'number' && f.unit !== undefined;
    return { id: f.id, value, sure: answer.sure === 'clear' && !measured ? 'clear' : 'guess', why };
  });
}

/** A value as text, for a table or a CSV. Null is an empty string. */
export function valueText(f: Pick<FieldDef, 'unit'>, value: FieldValue | null): string {
  if (value === null) return '';
  if (Array.isArray(value)) return value.join(', ');
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'number') return f.unit ? `${value} ${f.unit}` : String(value);
  return value;
}

/** What a visitor to a shared demo is told before they meet a limit. */
export function visitorLimits(v: { everySeconds: number; perDay: number }): string {
  const each = v.everySeconds > 0 ? `once every ${v.everySeconds} seconds and ` : '';
  return `This is a demo: you can use the AI ${each}up to ${v.perDay} times a day.`;
}
