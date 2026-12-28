import { act } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { formatViolations, runAxe } from '~/test/axe';
import { changeValue, click, getByRole } from '~/test/dom';
import { type MockApiOptions, mockApi } from '~/test/mockApi';
import { flush, render } from '~/test/render';
import PhotoTaggingPage from './PhotoTaggingPage';
import { PRESETS } from './presets';
import { fitWithin } from './shrinkPhoto';

const PIXEL = 'data:image/jpeg;base64,/9j/4A==';
const prepare = async () => ({ url: PIXEL, base64: '/9j/4A==', thumb: PIXEL });
const button = (name: string | RegExp) => getByRole(document.body, 'button', name);
const control = (role: string, name: string | RegExp) =>
  getByRole(document.body, role, name) as HTMLInputElement;
const text = () => document.body.textContent ?? '';

const READINGS = PRESETS[0].sample.readings;
const reading = (over: MockApiOptions['routes'] = {}) =>
  mockApi({
    routes: {
      'POST /api/readings/photo': { body: { ok: true, readings: READINGS } },
      ...over,
    },
  });
const NOT_LIVE = { 'GET /api/readings/status': { body: { ok: true, live: false, usedUp: false } } };

async function addPhoto() {
  const input = document.querySelector<HTMLInputElement>('input[type="file"]');
  if (!input) throw new Error('no file input');
  Object.defineProperty(input, 'files', {
    configurable: true,
    value: [new File(['x'], 'bike.jpg', { type: 'image/jpeg' })],
  });
  await act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await flush();
}
const save = vi.fn<(name: string, csv: string) => void>();
async function open(routes?: MockApiOptions['routes']) {
  const api = reading(routes);
  await render(<PhotoTaggingPage prepare={prepare} csvSink={{ save }} />);
  await flush();
  return api;
}

describe('PhotoTaggingPage', () => {
  beforeEach(() => save.mockClear());

  it('shows the chosen fields before there is a photo, and nothing to save', async () => {
    await open();
    for (const f of PRESETS[0].fields) expect(text()).toContain(f.label);
    expect(document.body.querySelectorAll('button')).not.toHaveLength(0);
    expect(() => button('Save')).toThrow('found 0');
  });

  it('fills the fields from a photo, lets one be corrected, saves it and downloads a CSV', async () => {
    const api = await open();
    await addPhoto();
    await click(button('Read the photo'));
    await flush();
    expect(api.calls).toContain('POST /api/readings/photo');
    expect(control('textbox', 'Brand').value).toBe('Peugeot');
    expect(text()).toContain('Not sure');
    expect(text()).toContain('3 to check before you save.');

    await changeValue(control('textbox', 'Brand'), 'Raleigh');
    expect(text()).toContain('Yours');
    await click(button('Save'));
    await flush();
    await click(button('Download CSV'));
    const [name, csv] = save.mock.calls[0] ?? [];
    expect(name).toBe('photo-tags.csv');
    expect(csv).toContain('Raleigh');
    expect(csv).not.toContain('Peugeot');
  });

  it('keeps a correction when the photo is read again, and the box while it is typed in', async () => {
    await open();
    await addPhoto();
    await click(button('Read the photo'));
    await flush();
    const box = control('textbox', 'Brand');
    await changeValue(box, 'R'.repeat(80));
    expect(control('textbox', 'Brand')).toBe(box);
    await click(button('Read it again'));
    await flush();
    expect(control('textbox', 'Brand').value).toBe('R'.repeat(80));
  });

  it('asks for a field the person added', async () => {
    await open();
    await click(button('Choose fields'));
    await click(button('How many'));
    await click(button('Use these fields'));
    await flush();
    expect(text()).toContain('How many');
    expect(JSON.stringify(localStorage)).toContain('How many');
  });

  it('will not use a field with no name', async () => {
    await open();
    await click(button('Choose fields'));
    await click(button('Your own'));
    await click(button('Use these fields'));
    expect(text()).toContain('Give this field a name.');
  });

  it('with no key, offers no upload and marks the sample answers as prepared', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    const api = await open({ ...NOT_LIVE });
    expect(document.querySelector('input[type="file"]')).toBeNull();
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (url: string, init?: RequestInit) =>
      String(url).includes('/api/') ? realFetch(url, init) : new Response('x'),
    );
    await click(button('Bicycle'));
    await flush();
    await click(button('Show the answers'));
    expect(text()).toContain('prepared by hand. No AI was used.');
    expect(control('textbox', 'Brand').value).toBe('Peugeot');
    expect(api.calls).not.toContain('POST /api/readings/photo');
  });

  it('says why when a read is refused, and keeps the photo', async () => {
    const message = 'All of today’s photo reads have been used. Try again tomorrow.';
    await open({
      'POST /api/readings/photo': {
        status: 429,
        body: { ok: false, error: { code: 'reader_daily_limit', message } },
      },
    });
    await addPhoto();
    await click(button('Read the photo'));
    await flush();
    expect(text()).toContain(message);
    expect(button('Read the photo')).toBeTruthy();
  });

  it('a11y: a filled form and the field editor have no violations', async () => {
    await open();
    await addPhoto();
    await click(button('Read the photo'));
    await flush();
    expect(formatViolations(await runAxe(document.body))).toBe('');
    await click(button('Choose fields'));
    await flush();
    expect(formatViolations(await runAxe(document.body))).toBe('');
  });

  it('says a demo visitor’s limits, and falls back to the samples when the AI money runs out', async () => {
    let usedUp = false;
    await open({
      'GET /api/readings/status': () => ({
        body: { ok: true, live: !usedUp, usedUp, visitor: { everySeconds: 60, perDay: 10 } },
      }),
      'POST /api/readings/photo': () => {
        usedUp = true;
        return {
          status: 429,
          body: { ok: false, error: { code: 'reader_used_up', message: 'Used up.' } },
        };
      },
    });
    expect(text()).toContain('once every 60 seconds and up to 10 times a day');
    await addPhoto();
    await click(button('Read the photo'));
    await flush();
    expect(text()).toContain('The AI allowance here has been used up.');
    expect(text()).not.toContain('once every 60 seconds');
  });
});

describe('the samples', () => {
  it('every sample answers every field of its set, and only with a value the field can hold', () => {
    for (const p of PRESETS) {
      expect(p.sample.readings.map((r) => r.id)).toEqual(p.fields.map((f) => f.id));
      for (const r of p.sample.readings) {
        const options = p.fields.find((f) => f.id === r.id)?.options;
        for (const v of options && r.value !== null ? [r.value].flat() : []) {
          expect(options, `${p.id} ${r.id}`).toContain(v);
        }
        expect(r.value === null).toBe(r.sure === 'unsure');
      }
    }
  });
});

it('fitWithin keeps the shape and never enlarges', () => {
  expect(fitWithin(4000, 3000, 1280)).toEqual({ width: 1280, height: 960 });
  expect(fitWithin(300, 200, 1280)).toEqual({ width: 300, height: 200 });
});
