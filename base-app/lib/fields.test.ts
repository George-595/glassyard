import { describe, expect, it } from 'vitest';
import {
  type FieldDef,
  fieldBrief,
  fieldsProblem,
  readReply,
  replySchema,
  valueText,
} from './fields.ts';

const COLOUR: FieldDef = {
  id: 'colour',
  label: 'Colour',
  kind: 'choices',
  options: ['Red', 'Blue'],
};
const SIZE: FieldDef = { id: 'size', label: 'Size', kind: 'choice', options: ['Small', 'Large'] };
const WIDTH: FieldDef = { id: 'width', label: 'Width', kind: 'number', unit: 'cm' };
const COUNT: FieldDef = { id: 'count', label: 'How many', kind: 'number' };
const BOXED: FieldDef = { id: 'boxed', label: 'Boxed', kind: 'yesno' };
const NOTE: FieldDef = { id: 'note', label: 'Note', kind: 'text' };
const ALL = [COLOUR, SIZE, WIDTH, COUNT, BOXED, NOTE];

const reply = (...answers: unknown[]) =>
  JSON.stringify(Object.fromEntries(answers.map((a, i) => [`f${i + 1}`, a])));
const says = (value: unknown, sure = 'clear') => ({ value, sure, why: 'Seen.' });

describe('fieldsProblem', () => {
  it('accepts a good set', () => expect(fieldsProblem(ALL)).toBeNull());
  it.each([
    ['no fields', [], /at least one/],
    [
      'too many',
      Array.from({ length: 13 }, (_, i) => ({ ...NOTE, id: `${i}`, label: `${i}` })),
      /at most 12/,
    ],
    ['the same name twice', [NOTE, { ...NOTE, id: 'b', label: 'note ' }], /Two fields are called/],
    ['no name', [{ ...NOTE, label: ' ' }], /name/],
    ['a list with one choice', [{ ...SIZE, options: ['Small'] }], /at least two/],
    ['a choice twice', [{ ...SIZE, options: ['Small', 'small'] }], /twice/],
  ] as [string, FieldDef[], RegExp][])('refuses %s', (_, fields, message) => {
    expect(fieldsProblem(fields)).toMatch(message);
  });
});

describe('replySchema', () => {
  it('requires every field, lets each be null, and keeps the person’s names out of the keys', () => {
    const schema = replySchema(ALL) as {
      properties: Record<
        string,
        { properties: { value: { anyOf: unknown[] } }; required: string[] }
      >;
      required: string[];
      additionalProperties: boolean;
    };
    expect(schema.required).toEqual(['f1', 'f2', 'f3', 'f4', 'f5', 'f6']);
    expect(schema.additionalProperties).toBe(false);
    for (const field of Object.values(schema.properties)) {
      expect(field.required).toEqual(['value', 'sure', 'why']);
      expect(field.properties.value.anyOf).toContainEqual({ type: 'null' });
    }
    expect(schema.properties.f2?.properties.value.anyOf[0]).toEqual({
      type: 'string',
      enum: ['Small', 'Large'],
    });
  });

  it('tells the model each name, unit and option as data', () => {
    const brief = JSON.parse(fieldBrief([SIZE, WIDTH])) as Record<string, unknown>[];
    expect(brief[0]).toMatchObject({ key: 'f1', name: 'Size', options: ['Small', 'Large'] });
    expect(brief[1]).toMatchObject({ key: 'f2', answer: 'a number in cm' });
  });
});

describe('readReply', () => {
  it('reads every kind, in the person’s own spelling', () => {
    const got = readReply(
      ALL,
      reply(
        says(['red', 'BLUE', 'red']),
        says('large'),
        says(40),
        says(3),
        says(false),
        says(' Hi '),
      ),
    );
    expect(got?.map((r) => r.value)).toEqual([['Red', 'Blue'], 'Large', 40, 3, false, 'Hi']);
  });

  it('never calls a measurement clear, but a count may be', () => {
    const got = readReply([WIDTH, COUNT], reply(says(40), says(3)));
    expect(got?.map((r) => r.sure)).toEqual(['guess', 'clear']);
  });

  it('turns anything a field cannot hold, or an unsure answer, into not sure with no value', () => {
    const got = readReply(
      ALL,
      reply(says(['Green']), says('Huge'), says('wide'), says(3, 'unsure'), says('yes')),
    );
    expect(got).toHaveLength(6);
    for (const r of got ?? []) expect(r).toMatchObject({ value: null, sure: 'unsure' });
  });

  it('is null when the reply is not a JSON object', () => {
    expect(readReply(ALL, 'Sorry')).toBeNull();
    expect(readReply(ALL, '[]')).toBeNull();
  });
});

it('valueText writes a value for a table', () => {
  expect(valueText(WIDTH, 40)).toBe('40 cm');
  expect(valueText(COLOUR, ['Red', 'Blue'])).toBe('Red, Blue');
  expect(valueText(BOXED, false)).toBe('No');
  expect(valueText(NOTE, null)).toBe('');
});
