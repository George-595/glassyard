import type { FieldDef, Reading } from '~/core/utils';
import bicycle from './assets/bicycle.jpg';
import houseplant from './assets/houseplant.jpg';
import jacket from './assets/jacket.jpg';

/* The starting points: fields worth offering in any trade, three ready-made sets, and a sample photo for
   each set with an answer prepared by hand, so the page shows how it works with no model behind it. */

const COLOURS = [
  'Black',
  'White',
  'Grey',
  'Brown',
  'Beige',
  'Red',
  'Orange',
  'Yellow',
  'Green',
  'Blue',
  'Purple',
  'Pink',
];

type FieldIdea = Omit<FieldDef, 'id'>;

/** Offered in the field editor, beside a blank one. */
export const COMMON_FIELDS: readonly FieldIdea[] = [
  { label: 'Colour', kind: 'choices', options: COLOURS },
  { label: 'Type', kind: 'text', hint: 'What kind of thing it is' },
  { label: 'Size', kind: 'choice', options: ['Small', 'Medium', 'Large'] },
  {
    label: 'Condition',
    kind: 'choice',
    options: ['New', 'Good', 'Worn', 'Damaged'],
  },
  {
    label: 'Material',
    kind: 'choices',
    options: ['Wood', 'Metal', 'Plastic', 'Glass', 'Ceramic', 'Fabric', 'Leather', 'Paper'],
  },
  {
    label: 'Pattern',
    kind: 'choice',
    options: ['Plain', 'Striped', 'Checked', 'Floral', 'Printed'],
  },
  { label: 'Shape', kind: 'choice', options: ['Round', 'Square', 'Rectangular', 'Irregular'] },
  { label: 'Style', kind: 'text' },
  { label: 'Brand', kind: 'text', hint: 'Only if the name or logo can be seen' },
  { label: 'Words on it', kind: 'text', hint: 'Copy any writing exactly' },
  { label: 'How many', kind: 'number' },
  { label: 'Height', kind: 'number', unit: 'cm' },
  { label: 'Damage', kind: 'text', hint: 'Marks, cracks, missing parts' },
  { label: 'In its packaging', kind: 'yesno' },
  { label: 'Title', kind: 'text', hint: 'A short name for a listing' },
  { label: 'Description', kind: 'text', hint: 'One plain sentence for a listing' },
];

export interface Preset {
  id: string;
  name: string;
  fields: FieldDef[];
  sample: { src: string; alt: string; name: string; readings: Reading[] };
}

export const PRESETS: readonly [Preset, ...Preset[]] = [
  {
    id: 'bicycles',
    name: 'Bicycles',
    fields: [
      {
        id: 'type',
        label: 'Type',
        kind: 'choice',
        options: ['Road', 'Mountain', 'Hybrid', 'Folding', 'Electric', 'Children’s'],
      },
      { id: 'colour', label: 'Frame colour', kind: 'choices', options: COLOURS },
      { id: 'brand', label: 'Brand', kind: 'text', hint: 'Only if the name can be seen' },
      {
        id: 'handlebars',
        label: 'Handlebars',
        kind: 'choice',
        options: ['Drop', 'Flat', 'Bullhorn', 'Riser'],
      },
      { id: 'mudguards', label: 'Mudguards', kind: 'yesno' },
      {
        id: 'condition',
        label: 'Condition',
        kind: 'choice',
        options: ['New', 'Good', 'Worn', 'Needs repair'],
      },
      { id: 'frame', label: 'Frame size', kind: 'number', unit: 'cm' },
    ],
    sample: {
      src: bicycle,
      name: 'Bicycle',
      alt: 'A white bicycle with a brown saddle against a dark wall',
      readings: [
        { id: 'type', value: 'Road', sure: 'guess', why: 'Narrow tyres and a slim steel frame.' },
        {
          id: 'colour',
          value: ['White', 'Orange'],
          sure: 'clear',
          why: 'White frame with orange and yellow bands.',
        },
        {
          id: 'brand',
          value: 'Peugeot',
          sure: 'clear',
          why: 'The name is on the lower frame tube.',
        },
        {
          id: 'handlebars',
          value: 'Bullhorn',
          sure: 'clear',
          why: 'The bars curve forwards and up.',
        },
        { id: 'mudguards', value: false, sure: 'clear', why: 'Nothing sits over either wheel.' },
        {
          id: 'condition',
          value: 'Good',
          sure: 'guess',
          why: 'It looks clean, but wear may not show from here.',
        },
        {
          id: 'frame',
          value: null,
          sure: 'unsure',
          why: 'Nothing in the photo gives the scale.',
        },
      ],
    },
  },
  {
    id: 'clothes',
    name: 'Clothes',
    fields: [
      {
        id: 'type',
        label: 'Type',
        kind: 'choice',
        options: ['Jacket', 'Coat', 'Shirt', 'Dress', 'Trousers', 'Skirt', 'Knitwear', 'Shoes'],
      },
      { id: 'colour', label: 'Colour', kind: 'choices', options: COLOURS },
      {
        id: 'material',
        label: 'Material',
        kind: 'choice',
        options: ['Cotton', 'Denim', 'Leather', 'Wool', 'Linen', 'Synthetic'],
      },
      {
        id: 'fastening',
        label: 'Fastening',
        kind: 'choice',
        options: ['Zip', 'Buttons', 'Poppers', 'None'],
      },
      {
        id: 'size',
        label: 'Size',
        kind: 'choice',
        options: ['XS', 'S', 'M', 'L', 'XL', 'XXL'],
        hint: 'Only from a label',
      },
      {
        id: 'condition',
        label: 'Condition',
        kind: 'choice',
        options: ['New', 'Good', 'Worn', 'Damaged'],
      },
      { id: 'title', label: 'Listing title', kind: 'text' },
    ],
    sample: {
      src: jacket,
      name: 'Jacket',
      alt: 'A black leather biker jacket on a white sheet',
      readings: [
        {
          id: 'type',
          value: 'Jacket',
          sure: 'clear',
          why: 'Short biker jacket with wide lapels.',
        },
        { id: 'colour', value: ['Black'], sure: 'clear', why: 'Black all over.' },
        {
          id: 'material',
          value: 'Leather',
          sure: 'guess',
          why: 'It has the shine and creases of leather, but could be imitation.',
        },
        { id: 'fastening', value: 'Zip', sure: 'clear', why: 'A metal zip runs down the front.' },
        { id: 'size', value: null, sure: 'unsure', why: 'No size label can be read.' },
        {
          id: 'condition',
          value: 'Good',
          sure: 'guess',
          why: 'No marks show, but only part of it is in view.',
        },
        {
          id: 'title',
          value: 'Black leather biker jacket',
          sure: 'guess',
          why: 'Put together from the fields above.',
        },
      ],
    },
  },
  {
    id: 'houseplants',
    name: 'Houseplants',
    fields: [
      { id: 'plant', label: 'Plant', kind: 'text', hint: 'Its common name' },
      {
        id: 'leaves',
        label: 'Leaves',
        kind: 'choice',
        options: ['Split', 'Round', 'Pointed', 'Trailing', 'Spiky'],
      },
      {
        id: 'light',
        label: 'Light it likes',
        kind: 'choice',
        options: ['Bright', 'Some shade', 'Low light'],
      },
      { id: 'pot', label: 'Pot colour', kind: 'choices', options: COLOURS },
      {
        id: 'health',
        label: 'Health',
        kind: 'choice',
        options: ['Healthy', 'Needs care', 'Poor'],
      },
      { id: 'height', label: 'Height', kind: 'number', unit: 'cm' },
      { id: 'pets', label: 'Safe for pets', kind: 'yesno' },
    ],
    sample: {
      src: houseplant,
      name: 'Houseplant',
      alt: 'A plant with large split leaves held up in a white pot',
      readings: [
        {
          id: 'plant',
          value: 'Swiss cheese plant',
          sure: 'clear',
          why: 'Large glossy leaves with deep splits.',
        },
        { id: 'leaves', value: 'Split', sure: 'clear', why: 'Most leaves are cut to the edge.' },
        {
          id: 'light',
          value: 'Some shade',
          sure: 'guess',
          why: 'Known for this plant, not shown in the photo.',
        },
        { id: 'pot', value: ['White'], sure: 'clear', why: 'A plain white pot.' },
        {
          id: 'health',
          value: 'Healthy',
          sure: 'guess',
          why: 'Even green leaves with no brown edges.',
        },
        {
          id: 'height',
          value: 70,
          sure: 'guess',
          why: 'Judged against the hands holding it.',
        },
        {
          id: 'pets',
          value: false,
          sure: 'guess',
          why: 'This plant is known to upset cats and dogs.',
        },
      ],
    },
  },
];
