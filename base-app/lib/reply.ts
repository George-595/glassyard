import { type FieldDef, type Reading, readReply, replySchema } from './fields.ts';

/* A drafted reply to a customer's message (docs/READERS.md): the schema it comes back in, and the check that
   every price in it is one the owner charges. The check is arithmetic, not the model's word. Pure, so the
   page can check again as the owner edits. Pounds only. */

export const MESSAGE_LIMITS = {
  message: 4000,
  prices: 6000,
  reply: 3000,
  item: 80,
  sums: 12,
} as const;

/** One line of working: this many, at this price each. */
export interface Sum {
  item: string;
  count: number;
  each: number;
}
export interface Draft {
  readings: Reading[];
  reply: string;
  sums: Sum[];
}

/** One price in a reply. `list`: written in the owner's prices. `sum`: worked out from them. */
export interface Figure {
  text: string;
  from: 'list' | 'sum' | 'nowhere';
  working?: string;
}

export function draftSchema(fields: readonly FieldDef[]): Record<string, unknown> {
  return {
    type: 'object',
    properties: {
      answers: replySchema(fields),
      sums: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            item: { type: 'string' },
            count: { type: 'number' },
            each: { type: 'number' },
          },
          required: ['item', 'count', 'each'],
          additionalProperties: false,
        },
      },
      reply: { type: 'string' },
    },
    required: ['answers', 'sums', 'reply'],
    additionalProperties: false,
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const amount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** The model's reply as a draft, or null when it is not one. */
export function readDraft(fields: readonly FieldDef[], json: string): Draft | null {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!isRecord(raw) || typeof raw.reply !== 'string' || raw.reply.trim() === '') return null;
  const readings = readReply(fields, JSON.stringify(raw.answers ?? null));
  if (!readings) return null;
  const sums = (Array.isArray(raw.sums) ? raw.sums : [])
    .filter(
      (s): s is Sum =>
        isRecord(s) && typeof s.item === 'string' && amount(s.count) && amount(s.each),
    )
    .slice(0, MESSAGE_LIMITS.sums)
    .map((s) => ({ item: s.item.slice(0, MESSAGE_LIMITS.item), count: s.count, each: s.each }));
  return { readings, reply: raw.reply.trim().slice(0, MESSAGE_LIMITS.reply), sums };
}

/* A £ amount, and anything stuck to it that changes what it means: "£1.5k", "£25 000", "£14-18". */
const PRICE = /£ ?(\d[\d,]*(?:\.\d+)?)([km]\b| 000\b|[-–]\d+)?/gi;
const pence = (pounds: number): number => Math.round(pounds * 100);
interface Price {
  text: string;
  /** Null when what follows the amount changes it, so it cannot be checked as a number. */
  pence: number | null;
}
const pricesIn = (text: string): Price[] =>
  [...text.matchAll(PRICE)].map((m) => ({
    text: m[0].replace(/[\s,]+$/, ''),
    pence: m[2] ? null : pence(Number((m[1] ?? '').replaceAll(',', ''))),
  }));
const pounds = (p: number): string => `£${p % 100 === 0 ? p / 100 : (p / 100).toFixed(2)}`;

interface Line {
  pence: number;
  working: string;
}

/** The working that counts: a price the owner wrote down, times a whole or quarter number (2.5 hours). Any
    other count could be picked to reach any amount at all. */
function linesOf(sums: readonly Sum[], listed: ReadonlySet<number | null>): Line[] {
  return sums
    .filter((s) => listed.has(pence(s.each)) && s.count > 0 && Number.isInteger(s.count * 4))
    .map((s) => ({
      pence: Math.round(s.count * pence(s.each)),
      working: `${s.count === 1 ? '' : `${s.count} × `}${pounds(pence(s.each))} ${s.item}`.trim(),
    }));
}

/** The fewest lines that add up to an amount, or undefined. `MESSAGE_LIMITS.sums` keeps this small. */
function addingTo(amountPence: number, lines: readonly Line[]): Line[] | undefined {
  let best: Line[] | undefined;
  for (let mask = 1; mask < 1 << lines.length; mask++) {
    const picked = lines.filter((_, i) => mask & (1 << i));
    if (best && picked.length >= best.length) continue;
    if (picked.reduce((n, l) => n + l.pence, 0) === amountPence) best = picked;
  }
  return best;
}

/** Every price in a reply, and whether the owner's own prices bear it out. The working names what was added,
    because only a person can tell that two things added together were a choice. */
export function checkFigures(reply: string, prices: string, sums: readonly Sum[]): Figure[] {
  const inList = pricesIn(prices);
  const listed = new Set(inList.filter((p) => p.pence !== null).map((p) => p.pence));
  const lines = linesOf(sums.slice(0, MESSAGE_LIMITS.sums), listed);
  const seen = new Set<string>();
  const figures: Figure[] = [];
  for (const { text, pence: amountPence } of pricesIn(reply)) {
    const key = amountPence === null ? text : String(amountPence);
    if (seen.has(key)) continue;
    seen.add(key);
    if (amountPence === null) {
      const asWritten = inList.some((p) => p.text === text);
      figures.push({ text, from: asWritten ? 'list' : 'nowhere' });
      continue;
    }
    const working = listed.has(amountPence) ? undefined : addingTo(amountPence, lines);
    if (listed.has(amountPence)) figures.push({ text, from: 'list' });
    else if (working) {
      figures.push({ text, from: 'sum', working: working.map((l) => l.working).join(' + ') });
    } else figures.push({ text, from: 'nowhere' });
  }
  return figures;
}

const CONTACT =
  /(?:https?:\/\/|www\.)\S+|\S+@\S+\.\w+|\b[\w-]+\.(?:com|co\.uk|org|net|uk|io|shop|info)\b\S*|\b[\w-]+\.[a-z]{2,}\/\S+|\d(?:[\s-]?\d){5,}/gi;
const plain = (s: string): string => s.toLowerCase().replace(/[\s-]/g, '');

/** Links, addresses and long numbers (a phone, a bank account) in a reply that the owner's notes do not hold.
    A customer's message can ask for one to be put there. */
export function strangeContacts(reply: string, notes: string): string[] {
  const known = plain(notes);
  const found = [...reply.matchAll(CONTACT)].map((m) => m[0].replace(/[.,!?)]+$/, ''));
  return [...new Set(found)].filter((c) => !known.includes(plain(c)));
}
