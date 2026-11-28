'use client';
import type { Element, Variable } from '@/application/project/schema';
import { NumberScrub } from './NumberScrub';
import { ColorField } from './ColorField';

export function ThresholdEditor({
  element,
  variable,
  onChange,
  onStart,
  onEnd,
  onCancel,
}: {
  element: Element;
  variable: Variable;
  onChange: (patch: Partial<Element>) => void;
  onStart: () => void;
  onEnd: () => void;
  onCancel: () => void;
}) {
  const threshold = element.valueThreshold;
  return (
    <div className="numeric-binding">
      <label className="variable-check">
        <input
          type="checkbox"
          checked={!!threshold}
          onChange={(event) =>
            onChange({
              valueThreshold: event.target.checked
                ? { at: variable.max ?? Number(variable.value), color: '#ff4b4b' }
                : undefined,
            })
          }
        />{' '}
        Color at or above threshold
      </label>
      {threshold && (
        <>
          <NumberScrub
            label="Raw input threshold"
            value={threshold.at}
            onChange={(at) => onChange({ valueThreshold: { ...threshold, at } })}
            onScrubStart={onStart}
            onScrubEnd={onEnd}
            onScrubCancel={onCancel}
          />
          <label className="field-label">Threshold color</label>
          <ColorField
            value={threshold.color}
            onChange={(color) => onChange({ valueThreshold: { ...threshold, color } })}
          />
          <p className="field-label">Compares the input before range mapping.</p>
        </>
      )}
    </div>
  );
}
