import { fileInput } from '@glassyard/server/schema';
import { FIELD_KINDS, FIELD_LIMITS, type FieldDef, SURENESS } from '../../../lib/fields.ts';
import { MESSAGE_LIMITS } from '../../../lib/reply.ts';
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

const FIELDS = { type: 'array', items: FIELD, minItems: 1, maxItems: FIELD_LIMITS.fields } as const;

const READINGS = {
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
        description: 'Null when it cannot be told.',
      },
      sure: { type: 'string', enum: SURENESS },
      why: { type: 'string' },
    },
    required: ['id', 'value', 'sure', 'why'],
    additionalProperties: false,
  },
} as const;

/* Reading as an action, so the role check, the input check and the contract are the usual ones.
   `agent: false`: it spends money on each call, and a model that can already see has no use for it. */
export function readerActions({ reader }: { reader: Reader }): Action[] {
  return [
    defineAction({
      name: 'reader_status',
      title: 'Check live reading',
      description: 'Whether this server can read photos and messages.',
      effect: 'read',
      role: 'viewer',
      agent: false,
      http: { method: 'GET', path: '/api/readings/status' },
      input: { type: 'object', properties: {}, additionalProperties: false },
      output: {
        type: 'object',
        properties: {
          live: { type: 'boolean' },
          usedUp: { type: 'boolean', description: 'The money set for reading has been spent.' },
          visitor: {
            type: 'object',
            description: 'The limits of a login many people share, per visitor.',
            properties: { everySeconds: { type: 'number' }, perDay: { type: 'number' } },
            required: ['everySeconds', 'perDay'],
            additionalProperties: false,
          },
        },
        required: ['live', 'usedUp'],
        additionalProperties: false,
      },
      run: (ctx) => reader.status(ctx.user),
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
          fields: FIELDS,
        },
        required: ['photo', 'fields'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          readings: READINGS,
        },
        required: ['readings'],
        additionalProperties: false,
      },
      run: async (ctx, i) => ({
        readings: await reader.read(ctx.user, ctx.ip, i.photo, i.fields as FieldDef[]),
      }),
    }),
    defineAction({
      name: 'draft_reply',
      title: 'Draft a reply',
      description:
        'Fill in the chosen fields from a customer’s message and draft a reply from the owner’s notes. Nothing is stored or sent.',
      effect: 'read',
      role: 'viewer',
      agent: false,
      http: { method: 'POST', path: '/api/readings/message' },
      input: {
        type: 'object',
        properties: {
          message: { type: 'string', minLength: 1, maxLength: MESSAGE_LIMITS.message },
          prices: { type: 'string', minLength: 1, maxLength: MESSAGE_LIMITS.prices },
          fields: FIELDS,
        },
        required: ['message', 'prices', 'fields'],
        additionalProperties: false,
      },
      output: {
        type: 'object',
        properties: {
          readings: READINGS,
          reply: { type: 'string' },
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
        },
        required: ['readings', 'reply', 'sums'],
        additionalProperties: false,
      },
      run: (ctx, i) =>
        reader.draft(
          ctx.user,
          ctx.ip,
          { message: i.message, prices: i.prices },
          i.fields as FieldDef[],
        ),
    }),
  ];
}
