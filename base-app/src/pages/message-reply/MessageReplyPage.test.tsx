import { describe, expect, it } from 'vitest';
import { checkFigures } from '~/core/utils';
import { formatViolations, runAxe } from '~/test/axe';
import { changeValue, click, getByRole } from '~/test/dom';
import { type MockApiOptions, mockApi } from '~/test/mockApi';
import { flush, render } from '~/test/render';
import MessageReplyPage from './MessageReplyPage';
import { BUSINESSES } from './presets';

const button = (name: string | RegExp) => getByRole(document.body, 'button', name);
const box = (name: string) =>
  getByRole(document.body, 'textbox', name) as unknown as HTMLInputElement;
const text = () => document.body.textContent ?? '';
const CATERER = BUSINESSES[0];
const NOT_LIVE = { 'GET /api/readings/status': { body: { ok: true, live: false, usedUp: false } } };

async function open(routes: MockApiOptions['routes'] = {}) {
  const api = mockApi({
    routes: {
      'POST /api/readings/message': { body: { ok: true, ...CATERER.prepared } },
      ...routes,
    },
  });
  await render(<MessageReplyPage />);
  await flush();
  return api;
}
async function draft() {
  await click(button('Use a sample message'));
  await click(button('Draft a reply'));
  await flush();
}

describe('MessageReplyPage', () => {
  it('drafts a reply, names what is missing and shows where each price came from', async () => {
    const api = await open();
    await draft();
    expect(api.calls).toContain('POST /api/readings/message');
    expect(box('Your reply').value).toContain('£560');
    expect(text()).toContain('Still to ask: Date.');
    expect(text()).toContain('40 × £14');
    expect(text()).not.toContain('Not in your prices');
    expect(button('Copy the reply')).toBeTruthy();
  });

  it('warns about a price the owner does not charge as soon as it is typed', async () => {
    await open();
    await draft();
    await changeValue(box('Your reply'), 'That is £99.');
    expect(text()).toContain('1 price is not in your list.');
    expect(text()).toContain('Not in your prices');
  });

  it('keeps the edited reply, and checks it again, when the prices change', async () => {
    await open();
    await draft();
    await changeValue(box('Your reply'), 'That is £99.');
    await changeValue(box('Your prices and notes'), 'Party £99');
    expect(box('Your reply').value).toBe('That is £99.');
    expect(text()).not.toContain('Not in your prices');
    await changeValue(box('Their message'), 'actually 50');
    expect(box('Your reply').value).toBe('That is £99.');
    expect(text()).toContain('since this was drafted');
  });

  it('keeps the edited reply when drafting it again fails', async () => {
    let fail = false;
    await open({
      'POST /api/readings/message': () =>
        fail
          ? { status: 502, body: { ok: false, error: { code: 'x', message: 'It failed.' } } }
          : { body: { ok: true, ...CATERER.prepared } },
    });
    await draft();
    await changeValue(box('Your reply'), 'My own words');
    fail = true;
    await click(button('Draft it again'));
    await flush();
    expect(text()).toContain('It failed.');
    expect(box('Your reply').value).toBe('My own words');
  });

  it('keeps each business’s own prices when another is looked at', async () => {
    await open();
    await changeValue(box('Your prices and notes'), 'Mine £1');
    const choose = getByRole(document.body, 'combobox', 'Business') as unknown as HTMLInputElement;
    await changeValue(choose, 'bike-repair');
    expect(box('Your prices and notes').value).toContain('Puncture');
    await changeValue(choose, 'caterer');
    expect(box('Your prices and notes').value).toBe('Mine £1');
  });

  it('points out a link the notes do not hold', async () => {
    await open();
    await draft();
    await changeValue(box('Your reply'), 'Pay at www.pay-here.com');
    expect(text()).toContain('Not in your notes: www.pay-here.com.');
  });

  it('with no key, shows only the prepared reply, marked as one', async () => {
    const api = await open(NOT_LIVE);
    await click(button('Use a sample message'));
    await click(button('Show the prepared reply'));
    expect(text()).toContain('prepared by hand. No AI was used.');
    expect(api.calls).not.toContain('POST /api/readings/message');
  });

  it('says why when a draft is refused, and keeps the message', async () => {
    const message = 'All of today’s reads have been used. Try again tomorrow.';
    await open({
      'POST /api/readings/message': {
        status: 429,
        body: { ok: false, error: { code: 'reader_daily_limit', message } },
      },
    });
    await draft();
    expect(text()).toContain(message);
    expect(box('Their message').value).toBe(CATERER.message);
  });

  it('a11y: a finished draft has no violations', async () => {
    await open();
    await draft();
    expect(formatViolations(await runAxe(document.body))).toBe('');
  });

  it('says a demo visitor’s limits, and falls back to the samples when the AI money runs out', async () => {
    let usedUp = false;
    await open({
      'GET /api/readings/status': () => ({
        body: { ok: true, live: !usedUp, usedUp, visitor: { everySeconds: 60, perDay: 10 } },
      }),
      'POST /api/readings/message': () => {
        usedUp = true;
        return {
          status: 429,
          body: { ok: false, error: { code: 'reader_used_up', message: 'Used up.' } },
        };
      },
    });
    expect(text()).toContain('once every 60 seconds and up to 10 times a day');
    await draft();
    await flush();
    expect(text()).toContain('The AI allowance here has been used up.');
    expect(text()).not.toContain('once every 60 seconds');
  });
});

it('every prepared reply answers every detail and holds only prices the business charges', () => {
  for (const b of BUSINESSES) {
    expect(b.prepared.readings.map((r) => r.id)).toEqual(b.fields.map((f) => f.id));
    const figures = checkFigures(b.prepared.reply, b.prices, b.prepared.sums);
    expect(figures.length).toBeGreaterThan(0);
    expect(figures.filter((f) => f.from === 'nowhere')).toEqual([]);
  }
});
