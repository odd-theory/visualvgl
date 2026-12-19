'use client';
import type { Project } from '@/application/project/schema';

type Capabilities = NonNullable<Project['display']['capabilities']>;
const fields = [
  ['audio', 'Audio output'],
  ['gpio', 'GPIO output'],
  ['hardwareInput', 'Hardware input'],
] as const;

/** Unknown capabilities remain distinct from explicitly unavailable hardware. */
export function CapabilityFields({
  value,
  onChange,
}: {
  value?: Capabilities;
  onChange: (value: Capabilities) => void;
}) {
  return (
    <div style={{ marginTop: 10 }}>
      <div className="field-label">Target capabilities</div>
      {fields.map(([key, label]) => (
        <label className="field-label" key={key} style={{ display: 'block', marginTop: 6 }}>
          {label}
          <select
            className="field"
            value={
              value?.[key] === undefined ? 'unknown' : value[key] ? 'available' : 'unavailable'
            }
            onChange={(event) =>
              onChange({
                ...value,
                [key]:
                  event.target.value === 'unknown' ? undefined : event.target.value === 'available',
              })
            }
          >
            <option value="unknown">Unspecified</option>
            <option value="available">Available</option>
            <option value="unavailable">Unavailable</option>
          </select>
        </label>
      ))}
    </div>
  );
}
