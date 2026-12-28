import {
  Button,
  type Column,
  type CsvSink,
  DataTable,
  downloadCsv,
  Photo,
  Section,
} from '~/core/ui';

/* What the person has saved, in this browser only (docs/READERS.md says why, and what an app that must share
   them adds). The columns are every field any saved item has, so a changed set of fields loses nothing. */
export interface SavedItem {
  id: string;
  thumb: string;
  values: { label: string; text: string }[];
}

const MAX_SAVED = 50;

/** Whatever storage holds, reduced to well-formed items. */
export function saneItems(stored: unknown): SavedItem[] {
  if (!Array.isArray(stored)) return [];
  return stored
    .filter(
      (s): s is SavedItem =>
        typeof s === 'object' &&
        s !== null &&
        typeof s.id === 'string' &&
        typeof s.thumb === 'string' &&
        s.thumb.startsWith('data:image/') &&
        Array.isArray(s.values) &&
        s.values.every(
          (v: unknown) =>
            typeof v === 'object' &&
            v !== null &&
            typeof (v as { label?: unknown }).label === 'string' &&
            typeof (v as { text?: unknown }).text === 'string',
        ),
    )
    .slice(0, MAX_SAVED);
}

const textOf = (item: SavedItem, label: string) =>
  item.values.find((v) => v.label === label)?.text ?? '';

function columnsOf(items: readonly SavedItem[]): Column<SavedItem>[] {
  const labels = [...new Set(items.flatMap((i) => i.values.map((v) => v.label)))];
  return labels.map((label, n) => ({
    key: `c${n}`,
    header: label,
    cell: (i) => textOf(i, label) || '–',
    sortValue: (i) => textOf(i, label),
    csv: (i) => textOf(i, label),
  }));
}

export function SavedItems({
  items,
  onRemove,
  csvSink,
}: {
  items: readonly SavedItem[];
  onRemove: (item: SavedItem) => void;
  csvSink?: CsvSink | undefined;
}) {
  if (items.length === 0) return null;
  const columns = columnsOf(items);
  return (
    <Section
      title="Saved"
      gap={3}
      actions={
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadCsv('photo-tags.csv', columns, items, csvSink)}
        >
          Download CSV
        </Button>
      }
    >
      <DataTable
        caption="Saved items, kept in this browser"
        columns={[
          {
            key: 'photo',
            header: 'Photo',
            cell: (i) => (
              <Photo src={i.thumb} alt={`Saved item ${items.indexOf(i) + 1}`} ratio="1/1" />
            ),
          },
          ...columns,
        ]}
        rows={items}
        rowKey={(i) => i.id}
        rowLabel={(i) => i.values[0]?.text || 'item'}
        rowActions={(i) => [
          { id: 'remove', label: 'Remove', icon: 'trash', onSelect: () => onRemove(i) },
        ]}
        pageSize={10}
        facets={false}
      />
    </Section>
  );
}
