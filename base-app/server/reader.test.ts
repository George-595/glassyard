import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createDbClient, migrate } from '@glassyard/server/db';
import { afterEach, describe, expect, it } from 'vitest';
import type { FieldDef } from '../lib/fields.ts';
import { MIGRATION_SETS } from './infra/db/migrations/index.ts';
import { LlmError } from './infra/llm/types.ts';
import { createRepositories } from './repositories/index.ts';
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
const status = async () => json(await app.call('GET', '/api/readings/status', cookie));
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
    expect(sent).toMatchObject({ model: 'chosen-model', effort: 'low', maxTokens: 4000 });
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

  it('makes a shared login wait between two reads, and says why', async () => {
    await start({ sharedLogins: ['usr_viewer'] });
    expect((await read()).status).toBe(200);
    const soon = await read();
    expect(soon.status).toBe(429);
    expect((await json(soon)).error).toMatchObject({
      code: 'reader_cooldown',
      message: 'This can only be used once every 60 seconds, as this is a demo.',
    });
    expect(app.llmCalls).toHaveLength(1);
  });

  it('gives each visitor of a shared login so many a day', async () => {
    await start({ sharedLogins: ['usr_viewer'], visitor: { everySeconds: 0, perDay: 2 } });
    expect((await read()).status).toBe(200);
    expect((await read()).status).toBe(200);
    const over = await read();
    expect(over.status).toBe(429);
    expect((await json(over)).error.code).toBe('reader_visitor_limit');
    expect(app.llmCalls).toHaveLength(2);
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

  it('says whether live reading is on, and a shared login’s limits', async () => {
    await start();
    expect(await status()).toMatchObject({ live: true, usedUp: false });
    await app.close();
    await start({ sharedLogins: ['usr_viewer'] });
    expect((await status()).visitor).toEqual({ everySeconds: 60, perDay: 10 });
    await app.close();
    await start({ dailyMax: 0 });
    expect(await status()).toMatchObject({ live: false, usedUp: false });
  });
});

describe('a total in money', () => {
  // up to about $0.06 is set aside for each of these reads, and the recorded one costs $0.02
  const model = 'claude-sonnet-5-6';
  const spent = async () => createRepositories(app.db).spend.total('reader');
  const costing = (outputTokens: number, as = model) => {
    const answer = app.llm.reply;
    app.llm.reply = async (...a) => ({
      ...(await answer(...a)),
      model: as,
      usage: { inputTokens: 5_000, outputTokens },
    });
  };

  it('counts what each read did cost, and stops before the total can be passed', async () => {
    await start({ limit: { model, budgetUsd: 0.09 } });
    costing(1_000);
    expect((await read()).status).toBe(200);
    expect(await spent()).toBe(20_000);
    expect((await read()).status).toBe(200);
    expect(await status()).toMatchObject({ live: false, usedUp: true });
    const over = await read();
    expect(over.status).toBe(429);
    expect((await json(over)).error.code).toBe('reader_used_up');
    expect(await spent()).toBe(40_000);
    expect(app.llmCalls).toHaveLength(2);
  });

  it('holds when many arrive at once', async () => {
    await start({ limit: { model, budgetUsd: 0.15 } });
    costing(4_000);
    const all = await Promise.all(Array.from({ length: 8 }, () => read()));
    expect(app.llmCalls.length).toBeLessThanOrEqual(3);
    expect(all.filter((r) => r.status === 429)).toHaveLength(8 - app.llmCalls.length);
    expect(await spent()).toBeLessThanOrEqual(150_000);
  });

  it('keeps the most a read can cost when what it did cost is not known', async () => {
    await start({ limit: { model, budgetUsd: 5 } });
    costing(1_000, 'some-fallback');
    expect((await read()).status).toBe(200);
    const held = await spent();
    expect(held).toBeGreaterThan(40_000); // the whole reply alone, and more than the $0.02 it says
    app.llm.reply = async () => {
      throw new LlmError('timeout', 'anthropic', 'too slow');
    };
    expect((await read()).status).toBe(504);
    expect(await spent()).toBe(2 * held);
    app.llm.reply = async () => {
      throw new LlmError('http', 'anthropic', 'bad picture', 400);
    };
    expect((await read()).status).toBe(502);
    expect(await spent()).toBe(2 * held);
  });

  it('sets aside more for text that is many tokens a letter', async () => {
    await start({ limit: { model, budgetUsd: 0.12 } });
    const options = Array.from({ length: 30 }, (_, i) => `${'𒀀'.repeat(18)}${i}`);
    const fields = Array.from({ length: 12 }, (_, i) => ({
      id: `f${i}`,
      label: `Field ${i}`,
      kind: 'choice',
      options,
    }));
    expect((await json(await read({ photo: PHOTO, fields }))).error.code).toBe('reader_used_up');
    expect(app.llmCalls).toHaveLength(0);
  });

  it('remembers across a restart, with the counts, in the reader’s own database', async () => {
    const file = join(mkdtempSync(join(tmpdir(), 'reader-')), 'counts.db');
    const open = async () => {
      const own = await createDbClient(`sqlite:${file}`);
      await migrate(own, MIGRATION_SETS);
      return own;
    };
    const opts = { sharedLogins: ['usr_viewer'], limit: { model, budgetUsd: 5 } };
    const first = await open();
    await start({ ...opts, db: first });
    costing(1_000);
    expect((await read()).status).toBe(200);
    expect(await spent()).toBe(0); // not in the app's own database
    await app.close();
    await first.close();

    const second = await open();
    await start({ ...opts, db: second });
    expect(await createRepositories(second).spend.total('reader')).toBe(20_000);
    expect((await json(await read())).error.code).toBe('reader_cooldown');
    await second.close();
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
