'use client';
import type { Element, Variable } from '@/application/project/schema';
import { NumberScrub } from './NumberScrub';
export function NumericBindingEditor({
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
  const map = element.bindingMap,
    format = element.numberFormat;
  const field = (label: string, key: 'inputMin' | 'inputMax' | 'outputMin' | 'outputMax') => (
    <NumberScrub
      label={label}
      value={map![key]}
      onChange={(value) => onChange({ bindingMap: { ...map!, [key]: value } })}
      onScrubStart={onStart}
      onScrubEnd={onEnd}
      onScrubCancel={onCancel}
    />
  );
  return (
    <div className="numeric-binding">
      <label className="variable-check">
        <input
          type="checkbox"
          checked={!!map}
          onChange={(event) =>
            onChange({
              bindingMap: event.target.checked
                ? {
                    inputMin: variable.min ?? 0,
                    inputMax: variable.max ?? 100,
                    outputMin:
                      element.type === 'arc'
                        ? (element.arcRangeMin ?? 0)
                        : element.type === 'line'
                          ? -135
                          : (variable.min ?? 0),
                    outputMax:
                      element.type === 'arc'
                        ? (element.arcRangeMax ?? 100)
                        : element.type === 'line'
                          ? 135
                          : (variable.max ?? 100),
                    clamp: true,
                  }
                : undefined,
            })
          }
        />{' '}
        Map input range
      </label>
      {map && (
        <>
          <div className="field-row">
            {field('Input min', 'inputMin')}
            {field('Input max', 'inputMax')}
          </div>
          <div className="field-row">
            {field('Output min', 'outputMin')}
            {field('Output max', 'outputMax')}
          </div>
          <label className="variable-check">
            <input
              type="checkbox"
              checked={map.clamp}
              onChange={(event) =>
                onChange({ bindingMap: { ...map, clamp: event.target.checked } })
              }
            />{' '}
            Clamp to input range
          </label>
          {(map.inputMin === map.inputMax ||
            (element.type === 'arc' && map.outputMin === map.outputMax)) && (
            <div className="diagnostics">Mapping ranges must have different endpoints.</div>
          )}
        </>
      )}
      {(element.type === 'text' || element.arcShowValue) && (
        <>
          <label className="variable-check">
            <input
              type="checkbox"
              checked={!!format}
              onChange={(event) =>
                onChange({
                  numberFormat: event.target.checked
                    ? { decimals: 0, prefix: '', suffix: '' }
                    : undefined,
                })
              }
            />{' '}
            Format displayed number
          </label>
          {format && (
            <>
              <div className="field-row">
                <div>
                  <label className="field-label">Prefix</label>
                  <input
                    className="field"
                    maxLength={32}
                    value={format.prefix}
                    onChange={(event) =>
                      onChange({ numberFormat: { ...format, prefix: event.target.value } })
                    }
                  />
                </div>
                <div>
                  <label className="field-label">Suffix</label>
                  <input
                    className="field"
                    maxLength={32}
                    value={format.suffix}
                    onChange={(event) =>
                      onChange({ numberFormat: { ...format, suffix: event.target.value } })
                    }
                  />
                </div>
              </div>
              <NumberScrub
                label="Decimal places"
                value={format.decimals}
                min={0}
                max={6}
                onChange={(value) =>
                  onChange({
                    numberFormat: {
                      ...format,
                      decimals: Math.max(0, Math.min(6, Math.round(value))),
                    },
                  })
                }
                onScrubStart={onStart}
                onScrubEnd={onEnd}
                onScrubCancel={onCancel}
              />
            </>
          )}
        </>
      )}
    </div>
  );
}
