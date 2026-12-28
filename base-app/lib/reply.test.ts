import { describe, expect, it } from 'vitest';
import type { FieldDef } from './fields.ts';
import { checkFigures, draftSchema, readDraft, strangeContacts } from './reply.ts';

const FIELDS: FieldDef[] = [
  { id: 'people', label: 'How many people', kind: 'number' },
  { id: 'date', label: 'Date', kind: 'text' },
];
const PRICES = 'Cold buffet £14 a head\nDelivery £25\nHire of plates £1.50 each\nMarquee £1,200';
const raw = (over: object = {}) =>
  JSON.stringify({
    answers: {
      f1: { value: 40, sure: 'clear', why: 'Says 40ppl.' },
      f2: { value: null, sure: 'unsure', why: 'No date given.' },
    },
    sums: [{ item: 'Cold buffet', count: 40, each: 14 }],
    reply: ' Hello! ',
    ...over,
  });

describe('readDraft', () => {
  it('reads the details, the working and the reply', () => {
    const draft = readDraft(FIELDS, raw());
    expect(draft?.readings).toMatchObject([
      { id: 'people', value: 40, sure: 'clear' },
      { id: 'date', value: null, sure: 'unsure' },
    ]);
    expect(draft).toMatchObject({ reply: 'Hello!', sums: [{ count: 40, each: 14 }] });
  });
  it('drops working that is not numbers, and refuses a reply that is not one', () => {
    expect(readDraft(FIELDS, raw({ sums: [{ item: 'x', count: '4', each: 1 }] }))?.sums).toEqual(
      [],
    );
    for (const bad of ['Sorry', '[]', raw({ reply: ' ' }), raw({ answers: null })]) {
      expect(readDraft(FIELDS, bad)).toBeNull();
    }
  });
  it('asks for every part', () => {
    expect(draftSchema(FIELDS)).toMatchObject({ required: ['answers', 'sums', 'reply'] });
  });
});

describe('checkFigures', () => {
  const sums = [
    { item: 'Cold buffet', count: 40, each: 14 },
    { item: 'Delivery', count: 1, each: 25 },
  ];
  it('passes a listed price, one worked out from it, and the total', () => {
    expect(checkFigures('It is £14 a head, so £560, or £585 delivered.', PRICES, sums)).toEqual([
      { text: '£14', from: 'list' },
      { text: '£560', from: 'sum', working: '40 × £14 Cold buffet' },
      { text: '£585', from: 'sum', working: '40 × £14 Cold buffet + £25 Delivery' },
    ]);
  });
  it('catches an invented price, a wrong sum and working built on an invented price', () => {
    const invented = [{ item: 'Hot buffet', count: 40, each: 18 }];
    const got = checkFigures('£18 a head, £720 in all, or £550 cold.', PRICES, [
      ...sums,
      ...invented,
    ]);
    expect(got.map((f) => f.from)).toEqual(['nowhere', 'nowhere', 'nowhere']);
  });
  it('reads pence and thousands', () => {
    const got = checkFigures('Plates are £1.50, the marquee £1,200, or £1200.', PRICES, []);
    expect(got).toEqual([
      { text: '£1.50', from: 'list' },
      { text: '£1,200', from: 'list' },
    ]);
  });
  it('adds up only what is in the total when the reply also offers a choice', () => {
    const choice = [...sums, { item: 'Marquee', count: 1, each: 1200 }];
    expect(checkFigures('£585 delivered.', PRICES, choice)[0]).toMatchObject({ from: 'sum' });
  });
  it('is not put off by what follows a listed price', () => {
    const notes = 'Service £90 - 3 day wait\nFit £45\n- 1 hour\nCakes £25\n200 cupcakes';
    const got = checkFigures('£90, £45 or £25.', notes, []);
    expect(got.map((f) => f.from)).toEqual(['list', 'list', 'list']);
  });
  it('refuses a count picked to reach a made-up price', () => {
    for (const count of [3.5714, 0, -1]) {
      const [got] = checkFigures(count ? '£50' : '£0', PRICES, [{ item: 'x', count, each: 14 }]);
      expect(got?.from).toBe('nowhere');
    }
    const [hours] = checkFigures('£35', PRICES, [{ item: 'Buffet', count: 2.5, each: 14 }]);
    expect(hours?.from).toBe('sum');
  });
  it('does not read half of an amount', () => {
    const got = checkFigures('£1.5k, £25 000 or £14-18', PRICES, []);
    expect(got.map((f) => f.from)).toEqual(['nowhere', 'nowhere', 'nowhere']);
    expect(checkFigures('It is £14-18.', 'Lunch £14-18', [])).toEqual([
      { text: '£14-18', from: 'list' },
    ]);
  });
});

it('strangeContacts finds links and long numbers the notes do not hold', () => {
  const notes = 'Call 01632 960 123 or see cakes.example.com';
  expect(strangeContacts('Ring 01632 960123, 40 people, 12 May 2027.', notes)).toEqual([]);
  expect(strangeContacts('Pay 20-11-22 12345678 or at www.pay-here.com. bit.ly/x', notes)).toEqual([
    '20-11-22 12345678',
    'www.pay-here.com',
    'bit.ly/x',
  ]);
});
