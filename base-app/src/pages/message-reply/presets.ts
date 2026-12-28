import type { Draft, FieldDef } from '~/core/utils';

/* Two made-up businesses: what each needs to know, their prices, a messy message, and an answer prepared by
   hand so the page shows how it works with no model behind it. */

/** Offered in the field editor, beside a blank one. */
export const COMMON_DETAILS: readonly Omit<FieldDef, 'id'>[] = [
  { label: 'What they want', kind: 'text' },
  { label: 'Date', kind: 'text' },
  { label: 'Time', kind: 'text' },
  { label: 'Where', kind: 'text' },
  { label: 'How many', kind: 'number' },
  { label: 'Budget', kind: 'text' },
  { label: 'Dietary needs', kind: 'text' },
  { label: 'Phone number', kind: 'text' },
  { label: 'Urgent', kind: 'yesno' },
  { label: 'Been before', kind: 'yesno' },
];

export interface Business {
  id: string;
  name: string;
  fields: FieldDef[];
  prices: string;
  message: string;
  prepared: Draft;
}

export const BUSINESSES: readonly [Business, ...Business[]] = [
  {
    id: 'caterer',
    name: 'Caterer',
    fields: [
      { id: 'event', label: 'What it is for', kind: 'text' },
      { id: 'people', label: 'How many people', kind: 'number' },
      { id: 'date', label: 'Date', kind: 'text' },
      { id: 'where', label: 'Where', kind: 'text' },
      { id: 'diet', label: 'Dietary needs', kind: 'text' },
    ],
    prices: `Cold buffet £14 a head, 20 people or more
Hot buffet £19 a head, 30 people or more
Vegetarian and vegan plates at the same price
Delivery £25 within 10 miles
We ask for two weeks' notice`,
    message: 'hi do u do bday food, 40ppl, 2 veggie, somewhere nr the station? how much x',
    prepared: {
      readings: [
        { id: 'event', value: 'A birthday', sure: 'clear', why: '“bday food”' },
        { id: 'people', value: 40, sure: 'clear', why: '“40ppl”' },
        { id: 'date', value: null, sure: 'unsure', why: 'No date given.' },
        {
          id: 'where',
          value: 'Near the station',
          sure: 'guess',
          why: 'No address, only “nr the station”.',
        },
        { id: 'diet', value: '2 vegetarian', sure: 'clear', why: '“2 veggie”' },
      ],
      reply: `Hello! Yes, we'd love to help with the birthday.

Our cold buffet is £14 a head, so £560 for 40, and the two vegetarian plates are the same price. If you'd like it hot, that is £19 a head, or £760. Delivery is £25 within 10 miles.

What date is it, and what is the address? We ask for two weeks' notice.`,
      sums: [
        { item: 'Cold buffet', count: 40, each: 14 },
        { item: 'Hot buffet', count: 40, each: 19 },
      ],
    },
  },
  {
    id: 'bike-repair',
    name: 'Bike repair shop',
    fields: [
      { id: 'job', label: 'What needs doing', kind: 'text' },
      { id: 'bike', label: 'Kind of bike', kind: 'text' },
      { id: 'when', label: 'When they need it', kind: 'text' },
      { id: 'collect', label: 'Wants it collected', kind: 'yesno' },
      { id: 'phone', label: 'Phone number', kind: 'text' },
    ],
    prices: `Basic service £45
Full service £90
Puncture £12, inner tube included
New chain fitted £30
Collection and return £15
Most jobs take three working days`,
    message:
      'my sons bike has a flat AND the chain keeps comin off, can u pick it up?? needs it for school monday',
    prepared: {
      readings: [
        {
          id: 'job',
          value: 'A flat tyre, and the chain comes off',
          sure: 'clear',
          why: '“a flat AND the chain keeps comin off”',
        },
        {
          id: 'bike',
          value: 'A child’s bike',
          sure: 'guess',
          why: '“my sons bike”, no size given.',
        },
        { id: 'when', value: 'By Monday', sure: 'clear', why: '“needs it for school monday”' },
        { id: 'collect', value: true, sure: 'clear', why: '“can u pick it up??”' },
        { id: 'phone', value: null, sure: 'unsure', why: 'No number given.' },
      ],
      reply: `Hello! Yes, we can collect it and bring it back for £15.

Fixing the puncture is £12 with a new inner tube. If the chain needs replacing, that is £30 fitted, so £57 for everything. We'll look at the chain first in case it only needs adjusting.

Most jobs take three working days, so I'll check whether we can make Monday and come back to you. What size is the bike, and what is the best number and address for collecting it?`,
      sums: [
        { item: 'Collection and return', count: 1, each: 15 },
        { item: 'Puncture', count: 1, each: 12 },
        { item: 'New chain fitted', count: 1, each: 30 },
      ],
    },
  },
];
