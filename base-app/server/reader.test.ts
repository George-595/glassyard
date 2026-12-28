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

  it('counts a failed read that was charged, and gives back one that was not', async () => {
    await start({ dailyMax: 1 });
    app.llm.reply = async () => {
      throw new LlmError('http', 'anthropic', 'secret provider words', 529);
    };
    const failed = await read();
    expect(failed.status).toBe(502);
    expect(await failed.text()).not.toContain('secret');
    app.llm.reply = async () => {
      const cut = new LlmError('bad_response', 'anthropic', 'cut off', 200);
      cut.usage = { inputTokens: 10, outputTokens: 8000 };
      throw cut;
    };
    expect((await read()).status).toBe(502);
    expect((await read()).status).toBe(429);
  });

  it('says whether live reading is on', async () => {
    await start();
    const status = await app.call('GET', '/api/readings/status', cookie);
    expect((await json(status)).live).toBe(true);
  });
});
