import { useRef, useState } from 'react';
import { ApiError, api, useApiQuery } from '~/core/api';
import { useLocalStorage } from '~/core/hooks';
import {
  Badge,
  Button,
  Cluster,
  CopyButton,
  DescriptionList,
  FieldEditor,
  FormField,
  NativeSelect,
  Notice,
  Page,
  Panel,
  Section,
  Skeleton,
  Stack,
  Text,
  Textarea,
  ToolLayout,
} from '~/core/ui';
import {
  checkFigures,
  type Draft,
  type FieldDef,
  type Figure,
  fieldsProblem,
  MESSAGE_LIMITS,
  type Reading,
  strangeContacts,
  valueText,
  visitorLimits,
} from '~/core/utils';
import { BUSINESSES, type Business, COMMON_DETAILS } from './presets';

/* Message reply: paste a customer's message, get what they want, what they left out and a reply drafted from
   the owner's own prices. Every price in the reply is checked against those prices as the owner edits it.
   Nothing is sent from here: the owner copies the reply and sends it. */

const SETUP_KEY = 'app.message-reply.setups';

interface Setup {
  fields: FieldDef[];
  prices: string;
}
/** What each business has set up, so looking at another one loses nothing. */
interface Setups {
  business: string;
  own: Record<string, Setup>;
}
const START: Setups = { business: BUSINESSES[0].id, own: {} };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

/** Storage is only a convenience: anything a reader could not use is ignored. */
function saneSetup(v: unknown): Setup | undefined {
  if (!isRecord(v) || typeof v.prices !== 'string' || !Array.isArray(v.fields)) return undefined;
  try {
    const fields = v.fields as FieldDef[];
    return fieldsProblem(fields) === null ? { fields, prices: v.prices } : undefined;
  } catch {
    return undefined;
  }
}
function saneSetups(stored: unknown): Setups {
  if (!isRecord(stored) || !isRecord(stored.own)) return START;
  const own: Record<string, Setup> = {};
  for (const [id, setup] of Object.entries(stored.own)) {
    const sane = saneSetup(setup);
    if (sane) own[id] = sane;
  }
  return { business: String(stored.business), own };
}

/** A draft with what it was made from, so a later change can be told apart from it. */
interface Drafted extends Draft {
  message: string;
  fields: FieldDef[];
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

type Phase = 'empty' | 'drafting' | 'drafted' | 'failed';
type Source = 'model' | 'prepared';

function Detail({ field, reading }: { field: FieldDef; reading: Reading }) {
  const missing = reading.value === null;
  return (
    <Stack gap={1}>
      <Cluster gap={2}>
        {!missing && <Text>{valueText(field, reading.value)}</Text>}
        {missing && (
          <Badge variant="warning" icon="minus">
            Not said
          </Badge>
        )}
        {reading.sure === 'guess' && (
          <Badge variant="neutral" icon="eye">
            A guess
          </Badge>
        )}
      </Cluster>
      {reading.why && (
        <Text size="small" tone="muted">
          {reading.why}
        </Text>
      )}
    </Stack>
  );
}

const FIGURE_WORDS: Record<Figure['from'], string> = {
  list: 'In your prices',
  sum: 'Worked out from your prices',
  nowhere: 'Not in your prices. Check it before you send.',
};

function Figures({ figures }: { figures: readonly Figure[] }) {
  return (
    <DescriptionList
      items={figures.map((f) => ({
        term: f.text,
        detail: (
          <Cluster gap={2}>
            <Badge
              variant={f.from === 'nowhere' ? 'danger' : 'success'}
              icon={f.from === 'nowhere' ? 'alert' : 'check'}
            >
              {FIGURE_WORDS[f.from]}
            </Badge>
            {f.working && <Text>{f.working}</Text>}
          </Cluster>
        ),
      }))}
    />
  );
}

export default function MessageReplyPage() {
  const status = useApiQuery(api.readerStatus);
  const reader = status.status === 'success' ? status.data : undefined;
  const live = reader?.live === true;
  const samplesOnly = reader?.live === false;
  const [stored, setStored] = useLocalStorage<unknown>(SETUP_KEY, START);
  const setups = saneSetups(stored);
  const business: Business = BUSINESSES.find((b) => b.id === setups.business) ?? BUSINESSES[0];
  const setup: Setup = setups.own[business.id] ?? {
    fields: business.fields,
    prices: business.prices,
  };
  const [message, setMessage] = useState('');
  const [phase, setPhase] = useState<Phase>('empty');
  const [source, setSource] = useState<Source>('model');
  const [draft, setDraft] = useState<Drafted | null>(null);
  const [reply, setReply] = useState('');
  const [problem, setProblem] = useState('');
  const [editing, setEditing] = useState(false);
  // only the latest request may change the page
  const turn = useRef(0);

  const busy = phase === 'drafting';
  const asSample =
    message === business.message &&
    same(setup, { fields: business.fields, prices: business.prices });

  // the draft stays: its prices are checked again against the new ones, and what the owner wrote is theirs
  const change = (next: Partial<Setup>) =>
    setStored({ ...setups, own: { ...setups.own, [business.id]: { ...setup, ...next } } });

  const chooseBusiness = (id: string) => {
    ++turn.current;
    setStored({ ...setups, business: id });
    if (message === business.message) setMessage('');
    setDraft(null);
    setReply('');
    setProblem('');
    setPhase('empty');
  };

  const show = (next: Draft, from: Source, made: Pick<Drafted, 'message' | 'fields'>) => {
    setDraft({ ...next, ...made });
    setReply(next.reply);
    setSource(from);
    setProblem('');
    setPhase('drafted');
  };

  const write = async () => {
    const mine = ++turn.current;
    const { fields, prices } = setup;
    setProblem('');
    setPhase('drafting');
    try {
      const next = await api.draftReply({ message, prices, fields });
      if (mine === turn.current) show(next, 'model', { message, fields });
    } catch (err) {
      if (mine !== turn.current) return;
      setPhase('failed');
      // the money ran out since the page opened: the page then says so itself, with only the samples left
      if (err instanceof ApiError && err.code === 'reader_used_up') status.reload();
      setProblem(err instanceof ApiError ? err.message : 'No reply was drafted. Try again.');
    }
  };

  const figures = checkFigures(reply, setup.prices, draft?.sums ?? []);
  const wrong = figures.filter((f) => f.from === 'nowhere').length;
  const readingOf = (f: FieldDef): Reading =>
    draft?.readings.find((r) => r.id === f.id) ?? {
      id: f.id,
      value: null,
      sure: 'unsure',
      why: '',
    };
  const drafted = draft?.fields ?? [];
  const missing = drafted.filter((f) => readingOf(f).value === null);
  const contacts = strangeContacts(reply, setup.prices);
  const stale = draft !== null && (draft.message !== message || !same(draft.fields, setup.fields));

  return (
    <Page
      title="Message reply"
      description="Paste a customer’s message, check the reply, send it yourself."
    >
      <ToolLayout
        inputsTitle="Message"
        inputs={
          <>
            <FormField label="Business">
              <NativeSelect
                value={business.id}
                disabled={busy}
                onChange={(e) => chooseBusiness(e.target.value)}
              >
                {BUSINESSES.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </NativeSelect>
            </FormField>
            <FormField label="Their message">
              <Textarea
                rows={5}
                value={message}
                maxLength={MESSAGE_LIMITS.message}
                readOnly={busy}
                placeholder="Paste it as it came"
                onChange={(e) => setMessage(e.target.value)}
              />
            </FormField>
            {message === '' && (
              <Button variant="outline" onClick={() => setMessage(business.message)}>
                Use a sample message
              </Button>
            )}
            <FormField label="Your prices and notes">
              <Textarea
                rows={7}
                value={setup.prices}
                maxLength={MESSAGE_LIMITS.prices}
                readOnly={busy}
                onChange={(e) => change({ prices: e.target.value })}
              />
            </FormField>
            <Button variant="outline" disabled={busy} onClick={() => setEditing(true)}>
              Choose what to look for
            </Button>
            {live && (
              <Button
                loading={busy}
                variant={draft ? 'outline' : 'primary'}
                disabled={message.trim() === '' || setup.prices.trim() === ''}
                onClick={write}
              >
                {draft ? 'Draft it again' : 'Draft a reply'}
              </Button>
            )}
            {asSample && (samplesOnly || phase === 'failed') && !draft && (
              <Button
                variant={samplesOnly ? 'primary' : 'outline'}
                onClick={() =>
                  show(business.prepared, 'prepared', { message, fields: setup.fields })
                }
              >
                Show the prepared reply
              </Button>
            )}
            {live && reader.visitor && (
              <Text size="small" tone="muted">
                {visitorLimits(reader.visitor)}
              </Text>
            )}
            {samplesOnly && (
              <Notice tone="info">
                {reader.usedUp
                  ? 'The AI allowance here has been used up. The sample messages still work, with replies prepared by hand.'
                  : 'Live replies are not switched on here. The sample messages show replies prepared by hand.'}
              </Notice>
            )}
            {status.status === 'error' && (
              <Notice tone="warning">
                Live replies could not be checked. Reload to try again.
              </Notice>
            )}
            {problem && !reader?.usedUp && <Notice tone="danger">{problem}</Notice>}
          </>
        }
        resultsTitle="Reply"
        results={
          <Panel gap={5} aria-busy={busy}>
            {draft && source === 'prepared' && (
              <Notice tone="info">A sample reply, prepared by hand. No AI was used.</Notice>
            )}
            {draft ? (
              <>
                {stale && (
                  <Notice tone="warning">
                    You have changed the message or what to look for since this was drafted.
                  </Notice>
                )}
                <FormField label="Your reply">
                  <Textarea
                    rows={11}
                    readOnly={busy}
                    value={reply}
                    maxLength={MESSAGE_LIMITS.reply}
                    onChange={(e) => setReply(e.target.value)}
                  />
                </FormField>
                <Text role="status">
                  {wrong > 0
                    ? `${wrong} ${wrong === 1 ? 'price is' : 'prices are'} not in your list. Check before you send.`
                    : 'Read it through, then copy it and send it yourself.'}
                </Text>
                {contacts.length > 0 && (
                  <Notice tone="warning">
                    Not in your notes: {contacts.join(', ')}. Make sure it is yours before you send.
                  </Notice>
                )}
                <CopyButton text={reply} label="Copy the reply" variant="primary" size="md" />
                {figures.length > 0 && (
                  <Section title="Prices in the reply" level={3} gap={2}>
                    <Figures figures={figures} />
                  </Section>
                )}
                <Section title="What they said" level={3} gap={2}>
                  {missing.length > 0 && (
                    <Text>Still to ask: {missing.map((f) => f.label).join(', ')}.</Text>
                  )}
                  <DescriptionList
                    items={drafted.map((f) => ({
                      term: f.label,
                      detail: <Detail field={f} reading={readingOf(f)} />,
                    }))}
                  />
                </Section>
              </>
            ) : busy ? (
              <>
                <Text role="status">Drafting a reply.</Text>
                <Skeleton height={240} />
              </>
            ) : (
              <Text tone="muted">
                The reply appears here, with every price checked against yours. It looks for:{' '}
                {setup.fields.map((f) => f.label).join(', ')}.
              </Text>
            )}
          </Panel>
        }
      />
      <FieldEditor
        open={editing}
        title="Choose what to look for"
        description="What you need to know before you can say yes."
        ideas={COMMON_DETAILS}
        fields={setup.fields}
        onOpenChange={setEditing}
        onUse={(fields) => {
          change({ fields });
          setEditing(false);
        }}
      />
    </Page>
  );
}
