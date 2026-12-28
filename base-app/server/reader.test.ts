import { afterEach, describe, expect, it } from 'vitest';
import type { FieldDef } from '../lib/fields.ts';
import { LlmError } from './infra/llm/types.ts';
import { json, startTestApp, type TestApp, VIEWER_EMAIL, VIEWER_PASSWORD } from './testing.ts';

/* The photo reader through its real door, with a recorded-shape reply in place of the model. */
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4]).toString('base64');
const FIELDS: FieldDef[] = [
  { id: 'size', label: 'Size', kind: 'choice', options: ['Small', 'Large'] },
  { id: 'brand', label: 'Brand', kind: 'text' },
];
const REPLY = JSON.stringify({
  f1: { value: 'large', sure: 'clear', why: 'Taller than the door.' },
  f2: { value: null, sure: 'unsure', why: 'No name shows.' },
});

let app: TestApp;
let cookie: string;
async function start(reader: NonNullable<Parameters<typeof startTestApp>[0]>['reader'] = {}) {
  app = await startTestApp({ reader });
  cookie = await app.signIn(VIEWER_EMAIL, VIEWER_PASSWORD);
  app.llm.reply = async () => ({
    text: REPLY,
    provider: 'anthropic',
    model: 'fake-1',
    stopReason: 'end_turn',
    usage: { inputTokens: 10, outputTokens: 5 },
  });
}
afterEach(() => app.close());
const read = (input: unknown = { photo: PHOTO, fields: FIELDS }) =>
  app.call('POST', '/api/readings/photo', cookie, input);

describe('POST /api/readings/photo', () => {
  it('sends the photo and the schema, and answers one reading per field', async () => {
    await start({ model: 'chosen-model' });
    const res = await read();
    expect(res.status).toBe(200);
    expect((await json(res)).readings).toEqual([
      { id: 'size', value: 'Large', sure: 'clear', why: 'Taller than the door.' },
      { id: 'brand', value: null, sure: 'unsure', why: 'No name shows.' },
    ]);
    const [sent] = app.llmCalls;
    expect(sent).toMatchObject({ model: 'chosen-model', effort: 'low', maxTokens: 8000 });
    expect(sent?.jsonSchema).toMatchObject({ required: ['f1', 'f2'] });
    expect(sent?.messages[0]?.content).toMatchObject([
      { type: 'image', mediaType: 'image/jpeg', data: PHOTO },
      { type: 'text' },
    ]);
  });

  it('refuses a signed-out caller, a file that is not a photo and a bad set of fields, all unpaid', async () => {
    await start();
    const input = { photo: PHOTO, fields: FIELDS };
    expect((await app.call('POST', '/api/readings/photo', undefined, input)).status).toBe(401);
    const notPhoto = Buffer.from('<svg onload=alert(1)>').toString('base64');
    expect((await read({ photo: notPhoto, fields: FIELDS })).status).toBe(400);
    const bad = await read({ photo: PHOTO, fields: [{ id: 'a', label: 'Size', kind: 'choice' }] });
    expect(bad.status).toBe(400);
    expect((await json(bad)).error.code).toBe('invalid_fields');
    expect(app.llmCalls).toHaveLength(0);
  });

  it('gives a shared login the small hourly limit', async () => {
    await start({ sharedLogins: ['usr_viewer'] });
    for (let i = 0; i < 6; i++) expect((await read()).status).toBe(200);
    const over = await read();
    expect(over.status).toBe(429);
    expect((await json(over)).error.code).toBe('reader_hourly_limit');
    expect(app.llmCalls).toHaveLength(6);
  });

  it('stops everyone at the daily limit', async () => {
    await start({ dailyMax: 1 });
    expect((await read()).status).toBe(200);
    const over = await read();
    expect(over.status).toBe(429);
    expect((await json(over)).error.code).toBe('reader_daily_limit');
  });

  it('counts a read the provider refused, so bad photos cannot be sent without end', async () => {
    await start({ dailyMax: 2 });
    app.llm.reply = async () => {
      throw new LlmError('http', 'anthropic', 'secret provider words', 400);
    };
    const failed = await read();
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('secret');
    expect((await read()).status).toBe(502);
    expect((await read()).status).toBe(429);
    expect(app.llmCalls).toHaveLength(2);
  });

  it('says whether live reading is on', async () => {
    await start();
    const status = await app.call('GET', '/api/readings/status', cookie);
    expect((await json(status)).live).toBe(true);
  });
});

describe('POST /api/readings/message', () => {
  const INPUT = { message: '40 ppl pls', prices: 'Buffet £14 a head', fields: FIELDS };
  const draft = (input: unknown = INPUT) =>
    app.call('POST', '/api/readings/message', cookie, input);
  const DRAFT = JSON.stringify({
    answers: JSON.parse(REPLY),
    sums: [{ item: 'Buffet', count: 40, each: 14 }],
    reply: 'Hello! That is £560.',
  });

  it('answers the details, the working and a draft, from the message and the notes as data', async () => {
    await start();
    const answer = app.llm.reply;
    app.llm.reply = async (...a) => ({ ...(await answer(...a)), text: DRAFT });
    const res = await draft();
    expect(res.status).toBe(200);
    expect(await json(res)).toMatchObject({
      readings: [
        { id: 'size', value: 'Large' },
        { id: 'brand', value: null },
      ],
      reply: 'Hello! That is £560.',
      sums: [{ item: 'Buffet', count: 40, each: 14 }],
    });
    const sent = app.llmCalls[0];
    expect(sent?.system).not.toContain('40 ppl');
    expect(JSON.stringify(sent?.messages)).toContain('40 ppl pls');
  });

  it('shares the photo reader’s limits, and says so when the reply is not a draft', async () => {
    await start({ dailyMax: 2 });
    expect((await read()).status).toBe(200);
    expect((await draft()).status).toBe(502); // the recorded photo answer is not a draft
    expect((await draft()).status).toBe(429);
    expect(app.llmCalls).toHaveLength(2);
  });

  it('refuses a message longer than the limit, unpaid', async () => {
    await start();
    expect((await draft({ ...INPUT, message: 'x'.repeat(4001) })).status).toBe(400);
    expect(app.llmCalls).toHaveLength(0);
  });
});
