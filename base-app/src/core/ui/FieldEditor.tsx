import {
  Button,
  Cluster,
  FormField,
  Icon,
  Input,
  NativeSelect,
  Notice,
  Panel,
  Section,
  Sheet,
  Stack,
  TagInput,
  Text,
} from '@glassyard/ui';
import { useState } from 'react';
import {
  FIELD_LIMITS,
  type FieldDef,
  type FieldKind,
  fieldProblem,
  fieldsProblem,
  hasOptions,
} from '~/core/utils';

/* Where the person says what they want back. Edits are a draft until "Use these fields", so a half-made field
   never reaches the page or the server. */
const KIND_NAMES: Record<FieldKind, string> = {
  choice: 'One from a list',
  choices: 'Several from a list',
  text: 'Words',
  number: 'A number',
  yesno: 'Yes or no',
};

/** An id no field in the set has. */
function freeId(fields: readonly FieldDef[]): string {
  let n = fields.length + 1;
  while (fields.some((f) => f.id === `field-${n}`)) n += 1;
  return `field-${n}`;
}

function FieldCard({
  field,
  problem,
  onChange,
  onRemove,
}: {
  field: FieldDef;
  problem: string | null;
  onChange: (next: FieldDef) => void;
  onRemove: () => void;
}) {
  const name = field.label || 'new field';
  return (
    <Panel gap={3} padding="sm">
      <Cluster align="end" gap={2} nowrap growFirst>
        <FormField label="Name">
          <Input
            value={field.label}
            maxLength={FIELD_LIMITS.label}
            onChange={(e) => onChange({ ...field, label: e.target.value })}
          />
        </FormField>
        <Button size="icon" variant="ghost" aria-label={`Remove ${name}`} onClick={onRemove}>
          <Icon name="trash" />
        </Button>
      </Cluster>
      <FormField label="Answer">
        <NativeSelect
          value={field.kind}
          onChange={(e) => onChange({ ...field, kind: e.target.value as FieldKind })}
        >
          {Object.entries(KIND_NAMES).map(([kind, label]) => (
            <option key={kind} value={kind}>
              {label}
            </option>
          ))}
        </NativeSelect>
      </FormField>
      {hasOptions(field.kind) && (
        <FormField label="Choices">
          <TagInput
            value={field.options ?? []}
            max={FIELD_LIMITS.options}
            validate={(t) =>
              t.length > FIELD_LIMITS.option
                ? `Keep it under ${FIELD_LIMITS.option} letters.`
                : null
            }
            onValueChange={(options) => onChange({ ...field, options })}
            placeholder="Type one, then Enter"
          />
        </FormField>
      )}
      {field.kind === 'number' && (
        <FormField label="Unit">
          <Input
            value={field.unit ?? ''}
            maxLength={FIELD_LIMITS.unit}
            onChange={(e) => {
              const { unit: _, ...rest } = field;
              onChange(e.target.value ? { ...rest, unit: e.target.value } : rest);
            }}
          />
        </FormField>
      )}
      <FormField label="What to look for">
        <Input
          value={field.hint ?? ''}
          maxLength={FIELD_LIMITS.hint}
          onChange={(e) => onChange({ ...field, hint: e.target.value })}
        />
      </FormField>
      {problem && (
        <Text size="small" tone="danger">
          {problem}
        </Text>
      )}
    </Panel>
  );
}

function Editor({
  initial,
  ideas,
  onUse,
}: {
  initial: readonly FieldDef[];
  ideas: readonly Omit<FieldDef, 'id'>[];
  onUse: (fields: FieldDef[]) => void;
}) {
  const [draft, setDraft] = useState<FieldDef[]>([...initial]);
  const [tried, setTried] = useState(false);
  const full = draft.length >= FIELD_LIMITS.fields;
  const problem = fieldsProblem(draft);
  const unused = ideas.filter(
    (idea) => !draft.some((f) => f.label.toLowerCase() === idea.label.toLowerCase()),
  );
  const add = (idea: Omit<FieldDef, 'id'>) => {
    if (!full) setDraft([...draft, { ...idea, id: freeId(draft) }]);
  };
  return (
    <Stack gap={5}>
      <Section title="Add a field" level={3} gap={3}>
        <Cluster gap={2}>
          {unused.map((idea) => (
            <Button
              key={idea.label}
              variant="outline"
              size="sm"
              disabled={full}
              onClick={() => add(idea)}
            >
              <Icon name="plus" size={14} />
              {idea.label}
            </Button>
          ))}
          <Button
            variant="secondary"
            size="sm"
            disabled={full}
            onClick={() => add({ label: '', kind: 'text' })}
          >
            <Icon name="plus" size={14} />
            Your own
          </Button>
        </Cluster>
        {full && (
          <Text size="small" tone="muted">
            That is {FIELD_LIMITS.fields} fields, the most one read can fill.
          </Text>
        )}
      </Section>
      <Section title="Your fields" level={3} gap={3}>
        <Stack as="ul" gap={3} aria-label="Your fields">
          {draft.map((f) => (
            <li key={f.id}>
              <FieldCard
                field={f}
                problem={tried ? fieldProblem(f) : null}
                onChange={(next) => setDraft(draft.map((o) => (o.id === f.id ? next : o)))}
                onRemove={() => setDraft(draft.filter((o) => o.id !== f.id))}
              />
            </li>
          ))}
        </Stack>
      </Section>
      {tried && problem && <Notice tone="danger">{problem}</Notice>}
      <Button
        onClick={() => {
          setTried(true);
          if (!problem) onUse(draft.map((f) => ({ ...f, label: f.label.trim() })));
        }}
      >
        Use these fields
      </Button>
    </Stack>
  );
}

export interface FieldEditorProps {
  open: boolean;
  title: string;
  description: string;
  /** Fields offered beside a blank one. */
  ideas: readonly Omit<FieldDef, 'id'>[];
  fields: readonly FieldDef[];
  onOpenChange: (open: boolean) => void;
  onUse: (fields: FieldDef[]) => void;
}

export function FieldEditor({
  open,
  title,
  description,
  ideas,
  fields,
  onOpenChange,
  onUse,
}: FieldEditorProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={title} description={description}>
      {open && <Editor initial={fields} ideas={ideas} onUse={onUse} />}
    </Sheet>
  );
}
