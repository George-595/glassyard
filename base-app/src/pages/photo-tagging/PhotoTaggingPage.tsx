import { useRef, useState } from 'react';
import { ApiError, api, useApiQuery } from '~/core/api';
import { useLocalStorage } from '~/core/hooks';
import {
  Button,
  Cluster,
  type CsvSink,
  FieldEditor,
  FileDropzone,
  FormField,
  NativeSelect,
  Notice,
  Page,
  Panel,
  Photo,
  Stack,
  Text,
  ToolLayout,
  toast,
} from '~/core/ui';
import {
  type FieldDef,
  type FieldValue,
  fieldsProblem,
  type Reading,
  valueText,
  visitorLimits,
} from '~/core/utils';
import { FieldRow } from './FieldRow';
import { COMMON_FIELDS, PRESETS, type Preset } from './presets';
import { type SavedItem, SavedItems, saneItems } from './SavedItems';
import { type ReadyPhoto, shrinkPhoto } from './shrinkPhoto';

/* Photo tagging: choose the fields, add a photo, check what came back, save. The chosen fields are the form,
   so they are on screen before there is an answer and fill in place. Nothing is kept until Save. */

const FIELDS_KEY = 'app.photo-tagging.fields';
const SAVED_KEY = 'app.photo-tagging.saved';
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

interface Chosen {
  preset: string;
  fields: FieldDef[];
}
interface PagePhoto {
  ready: ReadyPhoto;
  alt: string;
  /** The preset whose sample this is; undefined for the person's own photo. */
  sampleOf?: string;
}
type Phase = 'empty' | 'preparing' | 'ready' | 'reading' | 'read' | 'failed';
type Source = 'model' | 'prepared';

const START: Chosen = { preset: PRESETS[0].id, fields: PRESETS[0].fields };

/** Storage is only a convenience: anything a reader could not use is ignored. */
function saneChosen(stored: unknown): Chosen {
  if (typeof stored !== 'object' || stored === null) return START;
  const { preset, fields } = stored as Partial<Chosen>;
  try {
    return typeof preset === 'string' && Array.isArray(fields) && fieldsProblem(fields) === null
      ? { preset, fields }
      : START;
  } catch {
    return START;
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The prepared answers that still fit the fields as they are now. */
function preparedFor(preset: Preset, fields: readonly FieldDef[]): Reading[] {
  return fields.map((f) => {
    const original = preset.fields.find((o) => o.id === f.id);
    const reading = preset.sample.readings.find((r) => r.id === f.id);
    return reading && same(original, f)
      ? reading
      : {
          id: f.id,
          value: null,
          sure: 'unsure',
          why: 'The prepared answer does not cover this field.',
        };
  });
}

export interface PhotoTaggingPageProps {
  /** Tests: stands in for the browser's canvas and its download. */
  prepare?: (file: Blob) => Promise<ReadyPhoto>;
  csvSink?: CsvSink;
}

export default function PhotoTaggingPage({
  prepare = shrinkPhoto,
  csvSink,
}: PhotoTaggingPageProps = {}) {
  const status = useApiQuery(api.readerStatus);
  const reader = status.status === 'success' ? status.data : undefined;
  const live = reader?.live === true;
  const samplesOnly = reader?.live === false;
  const [storedFields, setStoredFields] = useLocalStorage<unknown>(FIELDS_KEY, START);
  const { preset: presetId, fields } = saneChosen(storedFields);
  const [storedItems, setStoredItems] = useLocalStorage<unknown>(SAVED_KEY, []);
  const items = saneItems(storedItems);

  const [photo, setPhoto] = useState<PagePhoto | null>(null);
  const [phase, setPhase] = useState<Phase>('empty');
  const [problem, setProblem] = useState('');
  const [source, setSource] = useState<Source>('model');
  const [readings, setReadings] = useState<Reading[]>([]);
  const [edits, setEdits] = useState<Record<string, FieldValue | null>>({});
  const [editing, setEditing] = useState(false);
  // only the latest photo or read may change the page
  const turn = useRef(0);

  const clearAnswers = () => {
    setReadings([]);
    setEdits({});
    setProblem('');
  };

  const addPhoto = async (load: () => Promise<Blob>, about: Omit<PagePhoto, 'ready'>) => {
    const mine = ++turn.current;
    clearAnswers();
    setPhoto(null);
    setPhase('preparing');
    try {
      const ready = await prepare(await load());
      if (mine !== turn.current) return;
      setPhoto({ ready, ...about });
      setPhase('ready');
    } catch {
      if (mine !== turn.current) return;
      setProblem('That file could not be opened as a photo. Try a JPEG or PNG.');
      setPhase('empty');
    }
  };

  const choosePreset = (preset: Preset) => {
    setStoredFields({ preset: preset.id, fields: preset.fields });
    clearAnswers();
    if (photo) setPhase('ready');
  };

  const trySample = (preset: Preset) => {
    choosePreset(preset);
    void addPhoto(async () => (await fetch(preset.sample.src)).blob(), {
      alt: preset.sample.alt,
      sampleOf: preset.id,
    });
  };

  const samplePreset = PRESETS.find((p) => p.id === photo?.sampleOf);

  const showPrepared = (preset: Preset) => {
    ++turn.current;
    setEdits({});
    setProblem('');
    setReadings(preparedFor(preset, fields));
    setSource('prepared');
    setPhase('read');
  };

  const read = async () => {
    if (!photo) return;
    const mine = ++turn.current;
    // what the person corrected stays theirs when the photo is read again
    setReadings([]);
    setProblem('');
    setPhase('reading');
    try {
      const reply = await api.readPhoto({ photo: photo.ready.base64, fields });
      if (mine !== turn.current) return;
      setReadings(reply.readings);
      setSource('model');
      setPhase('read');
    } catch (err) {
      if (mine !== turn.current) return;
      setPhase('failed');
      // the money ran out since the page opened: the page then says so itself, with only the samples left
      if (err instanceof ApiError && err.code === 'reader_used_up') status.reload();
      setProblem(err instanceof ApiError ? err.message : 'The photo could not be read. Try again.');
    }
  };

  const applyFields = (next: FieldDef[]) => {
    // an answer stays only with the field it was given for
    const kept = new Set(
      next.filter((f) => fields.some((o) => o.id === f.id && same(o, f))).map((f) => f.id),
    );
    setReadings(readings.filter((r) => kept.has(r.id)));
    setEdits(Object.fromEntries(Object.entries(edits).filter(([id]) => kept.has(id))));
    setStoredFields({ preset: same(next, fields) ? presetId : 'own', fields: next });
    setEditing(false);
  };

  const readingOf = (id: string) => readings.find((r) => r.id === id);
  const answerTo = (id: string) =>
    id in edits ? (edits[id] ?? null) : (readingOf(id)?.value ?? null);
  const toCheck = readings.filter((r) => r.sure !== 'clear' && !(r.id in edits)).length;
  const missing = phase === 'read' && fields.some((f) => !readingOf(f.id));
  const busy = phase === 'reading' || phase === 'preparing';

  const save = () => {
    if (!photo) return;
    const item: SavedItem = {
      // not randomUUID, which a page opened over plain http (a phone on the LAN) does not have
      id: `${Date.now()}-${items.length}`,
      thumb: photo.ready.thumb,
      values: fields.map((f) => ({ label: f.label, text: valueText(f, answerTo(f.id)) })),
    };
    setStoredItems(saneItems([item, ...items]));
    toast.success('Saved');
    ++turn.current;
    clearAnswers();
    setPhoto(null);
    setPhase('empty');
  };

  const summary =
    phase === 'reading'
      ? 'Reading the photo.'
      : phase === 'read'
        ? toCheck === 0
          ? 'All filled in. Have a look, then save.'
          : `${toCheck} to check before you save.`
        : '';

  return (
    <Page title="Photo tagging" description="Choose the fields, add a photo, check the answers.">
      <ToolLayout
        inputsTitle="Photo"
        inputs={
          <>
            {photo ? (
              <>
                <Photo src={photo.ready.url} alt={photo.alt} fit="contain" eager />
                {live ? (
                  <Button
                    onClick={read}
                    loading={phase === 'reading'}
                    variant={phase === 'read' && !missing ? 'outline' : 'primary'}
                  >
                    {phase === 'read' ? 'Read it again' : 'Read the photo'}
                  </Button>
                ) : (
                  samplePreset &&
                  phase !== 'read' && (
                    <Button onClick={() => showPrepared(samplePreset)}>Show the answers</Button>
                  )
                )}
                <Button
                  variant="ghost"
                  onClick={() => {
                    ++turn.current;
                    clearAnswers();
                    setPhoto(null);
                    setPhase('empty');
                  }}
                >
                  Use a different photo
                </Button>
              </>
            ) : (
              live && (
                <FormField label="Your photo" hideLabel>
                  <FileDropzone
                    files={[]}
                    multiple={false}
                    accept="image/*"
                    maxSize={MAX_PHOTO_BYTES}
                    acceptPaste
                    disabled={phase === 'preparing'}
                    prompt="Add a photo"
                    onFilesChange={([file]) => {
                      if (file) void addPhoto(async () => file, { alt: 'Your photo' });
                    }}
                  />
                </FormField>
              )
            )}
            {live && reader.visitor && (
              <Text size="small" tone="muted">
                {visitorLimits(reader.visitor)}
              </Text>
            )}
            {samplesOnly && (
              <Notice tone="info">
                {reader.usedUp
                  ? 'The AI allowance here has been used up. The samples still work, with answers prepared by hand.'
                  : 'Reading your own photos is not switched on here. The samples show answers prepared by hand.'}
              </Notice>
            )}
            {status.status === 'error' && (
              <Notice tone="warning">
                Photo reading could not be checked. Reload to try again.
              </Notice>
            )}
            {problem && !reader?.usedUp && (
              <Notice tone="danger">
                <Stack gap={2} align="start">
                  <Text>{problem}</Text>
                  {samplePreset && (
                    <Button variant="outline" size="sm" onClick={() => showPrepared(samplePreset)}>
                      Show the prepared answers
                    </Button>
                  )}
                </Stack>
              </Notice>
            )}
            {!photo && (
              <Stack gap={2}>
                <Text size="small" tone="muted">
                  Or try a sample
                </Text>
                <Cluster gap={2}>
                  {PRESETS.map((p) => (
                    <Button
                      key={p.id}
                      variant="outline"
                      size="sm"
                      disabled={phase === 'preparing'}
                      onClick={() => trySample(p)}
                    >
                      {p.sample.name}
                    </Button>
                  ))}
                </Cluster>
              </Stack>
            )}
          </>
        }
        resultsTitle="Fields"
        results={
          <Panel gap={5} aria-busy={phase === 'reading'}>
            <FormField label="Start from">
              <NativeSelect
                value={presetId}
                disabled={busy}
                onChange={(e) => {
                  const next = PRESETS.find((p) => p.id === e.target.value);
                  if (next) choosePreset(next);
                }}
              >
                {PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
                {!PRESETS.some((p) => p.id === presetId) && (
                  <option value={presetId}>Your own</option>
                )}
              </NativeSelect>
            </FormField>
            <Button variant="outline" disabled={busy} onClick={() => setEditing(true)}>
              Choose fields
            </Button>
            {phase === 'read' && source === 'prepared' && (
              <Notice tone="info">Sample answers, prepared by hand. No AI was used.</Notice>
            )}
            {fields.map((f) => (
              <FieldRow
                key={f.id}
                field={f}
                value={answerTo(f.id)}
                reading={readingOf(f.id)}
                edited={f.id in edits}
                busy={phase === 'reading'}
                onChange={(v) => setEdits((now) => ({ ...now, [f.id]: v }))}
              />
            ))}
            <Text role="status">{summary}</Text>
            {phase === 'read' && <Button onClick={save}>Save</Button>}
          </Panel>
        }
      />
      <SavedItems
        items={items}
        csvSink={csvSink}
        onRemove={(gone) => setStoredItems(items.filter((i) => i.id !== gone.id))}
      />
      <FieldEditor
        open={editing}
        title="Choose fields"
        description="What you want to know about each photo."
        ideas={COMMON_FIELDS}
        fields={fields}
        onOpenChange={setEditing}
        onUse={applyFields}
      />
    </Page>
  );
}
