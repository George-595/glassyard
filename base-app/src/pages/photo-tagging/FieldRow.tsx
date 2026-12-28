import { useId } from 'react';
import {
  Badge,
  Cluster,
  FormField,
  Input,
  MultiSelect,
  NativeSelect,
  NumberField,
  Skeleton,
  Stack,
  Text,
  Textarea,
} from '~/core/ui';
import type { FieldDef, FieldValue, Reading } from '~/core/utils';

/* One field, the same row before and after a read: its name, a control of its own kind, and once it has been
   read, how sure the answer is and why. Changing the answer makes it the person's own. */
export interface FieldRowProps {
  field: FieldDef;
  value: FieldValue | null;
  reading: Reading | undefined;
  /** The person changed it since it was read. */
  edited: boolean;
  busy: boolean;
  onChange: (value: FieldValue | null) => void;
}

function Sure({ reading, edited }: { reading: Reading; edited: boolean }) {
  if (edited) {
    return (
      <Badge variant="neutral" icon="user">
        Yours
      </Badge>
    );
  }
  switch (reading.sure) {
    case 'clear':
      return (
        <Badge variant="success" icon="check">
          Clear
        </Badge>
      );
    case 'guess':
      return (
        <Badge variant="warning" icon="eye">
          A guess
        </Badge>
      );
    case 'unsure':
      return (
        <Badge variant="neutral" icon="minus">
          Not sure
        </Badge>
      );
  }
}

interface ControlProps {
  id: string;
  'aria-describedby'?: string;
}

function Control({
  field,
  value,
  onChange,
  control,
  roomy,
}: Pick<FieldRowProps, 'field' | 'value' | 'onChange'> & {
  control: ControlProps;
  roomy: boolean;
}) {
  const options = field.options ?? [];
  switch (field.kind) {
    case 'choice':
      return (
        <NativeSelect
          {...control}
          value={typeof value === 'string' ? value : ''}
          onChange={(e) => onChange(e.target.value || null)}
        >
          <option value="">Not set</option>
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </NativeSelect>
      );
    case 'choices':
      return (
        <MultiSelect
          {...control}
          options={options.map((o) => ({ value: o, label: o }))}
          value={Array.isArray(value) ? value : []}
          onValueChange={(v) => onChange(v.length > 0 ? v : null)}
          listLabel={field.label}
          placeholder="Add"
        />
      );
    case 'yesno':
      return (
        <NativeSelect
          {...control}
          value={typeof value === 'boolean' ? (value ? 'yes' : 'no') : ''}
          onChange={(e) => onChange(e.target.value === '' ? null : e.target.value === 'yes')}
        >
          <option value="">Not set</option>
          <option value="yes">Yes</option>
          <option value="no">No</option>
        </NativeSelect>
      );
    case 'number':
      return (
        <NumberField
          {...control}
          value={typeof value === 'number' ? value : null}
          onValueChange={onChange}
          suffix={field.unit}
          min={0}
          decrementLabel={`Decrease ${field.label}`}
          incrementLabel={`Increase ${field.label}`}
        />
      );
    case 'text': {
      const text = typeof value === 'string' ? value : '';
      // a long answer gets room to be read; decided by what was read, so typing never swaps the box
      return roomy ? (
        <Textarea {...control} rows={3} value={text} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input {...control} value={text} onChange={(e) => onChange(e.target.value || null)} />
      );
    }
  }
}

export function FieldRow({ field, value, reading, edited, busy, onChange }: FieldRowProps) {
  const whyId = useId();
  const label = field.unit ? `${field.label} (${field.unit})` : field.label;
  if (busy) {
    return (
      <Stack gap={2}>
        <Text weight="semibold">{label}</Text>
        <Skeleton height={40} />
      </Stack>
    );
  }
  return (
    <Stack gap={1}>
      <FormField label={label}>
        {(c) => (
          <Control
            field={field}
            value={value}
            onChange={onChange}
            roomy={typeof reading?.value === 'string' && reading.value.length > 60}
            control={reading ? { ...c, 'aria-describedby': whyId } : c}
          />
        )}
      </FormField>
      {reading && (
        <Cluster id={whyId} gap={2} align="start" nowrap>
          <Sure reading={reading} edited={edited} />
          {!edited && reading.why && (
            <Text size="small" tone="muted">
              {reading.why}
            </Text>
          )}
        </Cluster>
      )}
    </Stack>
  );
}
