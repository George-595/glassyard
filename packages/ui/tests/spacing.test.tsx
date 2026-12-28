// @vitest-environment jsdom
/* docs/SPACING.md where jsdom can hold it: surfaces share one corner, a state never adds a border
   that moves the row, words line up under their heading, and an empty error takes no space. */
import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ActionItem,
  ActionList,
  buttonAttrs,
  Card,
  Checkbox,
  DataTable,
  FeedItem,
  FeedList,
  FormField,
  Icon,
  Input,
  KpiTile,
  RadioGroup,
  StatTile,
} from '../src';

let box: HTMLDivElement;
let root: Root;
beforeEach(() => {
  box = document.body.appendChild(document.createElement('div'));
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
});
const render = (ui: ReactNode) => act(() => root.render(ui));
const classes = (selector: string) => [...(box.querySelector(selector)?.classList ?? [])];

const ROWS = [{ id: 'a', name: 'Ada' }];
const COLUMNS = [{ key: 'name', header: 'Name' }] as const;

describe('spacing, edges and corners', () => {
  it('gives every surface the same corner', () => {
    render(
      <>
        <Card>Card</Card>
        <KpiTile label="Revenue" value={1} />
        <StatTile label="Users" value="2" />
        <DataTable caption="People" columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} />
      </>,
    );
    for (const s of ['.ui-card', '.ui-kpi', '.ui-stat-tile', '.ui-table-frame'])
      expect([s, classes(s).filter((c) => c.startsWith('rounded'))]).toEqual([s, ['rounded-lg']]);
  });

  it('marks a selected row without a border, which would push the table off its frame', () => {
    render(
      <DataTable caption="People" columns={COLUMNS} rows={ROWS} rowKey={(r) => r.id} selectable />,
    );
    expect(box.querySelector('tbody tr')?.className).not.toMatch(/border-s-\d/);
    act(() => box.querySelector<HTMLInputElement>('tbody input')?.click());
    const row = box.querySelector('tbody tr');
    expect(row?.getAttribute('data-state')).toBe('selected');
    expect(row?.className).not.toMatch(/border-s-\d/);
    expect(row?.className).toContain('inset-shadow-[3px_0_0]');
  });

  it('steps a hover wash out so the words line up with the heading', () => {
    render(
      <>
        <FeedList>
          <FeedItem title="One" />
        </FeedList>
        <ActionList>
          <ActionItem title="Two" />
        </ActionList>
        <Checkbox label="Three" />
        <RadioGroup
          legend="Four"
          options={[{ value: 'a', label: 'A' }]}
          value="a"
          onValueChange={() => {}}
        />
      </>,
    );
    expect(classes('ul')).toContain('-mx-2');
    expect(classes('li > div')).toContain('px-2');
    expect(classes('.ui-actions')).toContain('-mx-2');
    expect(classes('.ui-check-row')).toContain('-ms-1');
    expect(classes('.ui-radio-row')).toContain('-ms-1');
  });

  it('starts the words of stacked button links on one line', () => {
    const names = (align?: 'start') => buttonAttrs('ghost', 'sm', align).className.split(' ');
    expect(names('start')).toContain('justify-start');
    expect(names('start')).not.toContain('justify-center');
    expect(names()).toContain('justify-center');
  });

  it('draws every icon with one line thickness, whatever its size', () => {
    render([12, 14, 16, 18, 24].map((size) => <Icon key={size} name="search" size={size} />));
    const px = [...box.querySelectorAll('svg')].map(
      (svg) => (Number(svg.getAttribute('stroke-width')) * Number(svg.getAttribute('width'))) / 24,
    );
    for (const width of px) expect(width).toBeCloseTo(1.5);
    render(<Icon name="search" size={48} />);
    expect(box.querySelector('svg')?.getAttribute('stroke-width')).toBe('1.5');
  });

  it('gives back the gap of an error that is not there', () => {
    const field = (error?: string) => (
      <FormField label="Email" error={error}>
        <Input />
      </FormField>
    );
    render(field());
    expect(classes('[aria-live]')).toContain('-mt-1.5');
    render(field('Enter an email address'));
    expect(classes('[aria-live]')).not.toContain('-mt-1.5');
  });
});
