import { fileInput } from '@glassyard/server/schema';
import { FIELD_KINDS, FIELD_LIMITS, type FieldDef, SURENESS } from '../../../lib/fields.ts';
import { IMAGE_TYPES } from '../files.ts';
import type { Reader } from '../reader.ts';
import { type Action, defineAction } from './define.ts';

/** The page sends a photo it has already made smaller; this leaves room for a detailed one. */
export const READER_PHOTO_MAX_BYTES = 2 * 1024 * 1024;

const FIELD = {
  type: 'object',
  properties: {
    id: { type: 'string', minLength: 1, maxLength: 40 },
    label: { type: 'string', minLength: 1, maxLength: FIELD_LIMITS.label },
    kind: { type: 'string', enum: FIELD_KINDS },
    options: {
      type: 'array',
      items: { type: 'string', minLength: 1, maxLength: FIELD_LIMITS.option },
      maxItems: FIELD_LIMITS.options,
    },
    unit: { type: 'string', minLength: 1, maxLength: FIELD_LIMITS.unit },
    hint: { type: 'string', maxLength: FIELD_LIMITS.hint },
  },
  required: ['id', 'label', 'kind'],
  additionalProperties: false,
} as const;

/* Reading a photo as an action, so the role check, the input check and the contract are the usual ones.
   `agent: false`: it spends money on each call, and a model that can already see has no use for it. */
export function readerActions({ reader }: { reader: Reader }): Action[] {
  return [
    defineAction({
      name: 'reader_status',
      title: 'Check photo reading',
      description: 'Whether this server can read photos.',
      effect: 'read',
      role: 'viewer',
      agent: false,
      http: { method: 'GET', path: '/api/readings/status' },
      input: { type: 'object', properties: {}, additionalProperties: false },
      output: {
        type: 'object',
        properties: { live: { type: 'boolean' } },
        required: ['live'],
        additionalProperties: false,
      },
      run: async () => ({ live: reader.available() }),
    }),
    defineAction({
      name: 'read_photo',
      title: 'Read a photo',
      description: 'Fill in the chosen fields from one photo. Nothing is stored.',
      effect: 'read',
      role: 'viewer',
      agent: false,
      http: { method: 'POST', path: '/api/readings/photo' },
      input: {
        type: 'object',
        properties: {
          photo: fileInput({
            maxBytes: READER_PHOTO_MAX_BYTES,
            types: IMAGE_TYPES,
            description: 'The photo, base64 encoded.',
          }),
          fields: { type: 'array', items: FIELD, minItems: 1, maxItems: FIELD_LIMITS.fields },
        },
        required: ['photo', 'fields'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          readings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                value: {
                  anyOf: [
                    { type: 'string' },
                    { type: 'number' },
                    { type: 'boolean' },
                    { type: 'array', items: { type: 'string' } },
                    { type: 'null' },
                  ],
                  description: 'Null when the photo cannot tell.',
                },
                sure: { type: 'string', enum: SURENESS },
                why: { type: 'string' },
              },
              required: ['id', 'value', 'sure', 'why'],
              additionalProperties: false,
            },
          },
        },
        required: ['readings'],
        additionalProperties: false,
      },
      run: async (ctx, i) => ({
        readings: await reader.read(ctx.user, ctx.ip, { photo: i.photo }, i.fields as FieldDef[]),
      }),
    }),
  ];
}
