'use client';
import { useState } from 'react';
import type { GaugeScaleOptions } from '@/application/features/gauges/gaugePreset';
import type { Variable } from '@/application/project/schema';
import { ColorField } from '../controls/ColorField';

type Settings = Omit<GaugeScaleOptions, 'x' | 'y' | 'size'>;
type Props = { onClose: () => void; onCreate: (settings: Settings) => void; variables: Variable[] };
const defaults: Settings = {
  min: 0,
  max: 100,
  divisions: 10,
  minorTicks: 0,
  startAngle: 135,
  endAngle: 405,
  tickColor: '#eaf0ee',
  labelColor: '#eaf0ee',
  unit: '',
};
export function GaugeScaleDialog({ onClose, onCreate, variables }: Props) {
  const [settings, setSettings] = useState(defaults),
    [error, setError] = useState(''),
    [showWarning, setShowWarning] = useState(false);
  const numeric = (
    name: keyof Pick<
      Settings,
      'min' | 'max' | 'divisions' | 'minorTicks' | 'startAngle' | 'endAngle'
    >,
    label: string,
  ) => (
    <label className="field-wrap">
      <span className="field-label">{label}</span>
      <input
        className="field"
        type="number"
        aria-label={label}
        value={settings[name] ?? 0}
        onChange={(event) =>
          setSettings((current) => ({ ...current, [name]: Number(event.target.value) }))
        }
      />
    </label>
  );
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal"
        style={{ maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }}
        role="dialog"
        aria-modal="true"
        aria-labelledby="gauge-scale-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <h2 id="gauge-scale-title">Create gauge scale</h2>
        <p>Creates editable tick and label layers. Angles are clockwise from the right.</p>
        <div className="field-row">
          {numeric('min', 'Minimum')}
          {numeric('max', 'Maximum')}
        </div>
        <div className="field-row">
          {numeric('divisions', 'Major divisions')}
          {numeric('minorTicks', 'Minor ticks per division')}
        </div>
        <div className="field-row">
          {numeric('startAngle', 'Start angle')}
          {numeric('endAngle', 'End angle')}
        </div>
        <label className="field-label" htmlFor="gauge-unit">
          Unit
        </label>
        <input
          id="gauge-unit"
          className="field"
          maxLength={32}
          value={settings.unit}
          onChange={(event) => setSettings((current) => ({ ...current, unit: event.target.value }))}
        />
        <div className="field-row">
          <div>
            <span className="field-label">Tick color</span>
            <ColorField
              compact
              value={settings.tickColor}
              onChange={(value) => setSettings((current) => ({ ...current, tickColor: value }))}
            />
          </div>
          <div>
            <span className="field-label">Label color</span>
            <ColorField
              compact
              value={settings.labelColor}
              onChange={(value) => setSettings((current) => ({ ...current, labelColor: value }))}
            />
          </div>
        </div>
        <label className="variable-check">
          <input
            type="checkbox"
            checked={showWarning}
            onChange={(event) => {
              const checked = event.target.checked;
              setShowWarning(checked);
              setSettings((current) => ({
                ...current,
                warningZone: checked
                  ? {
                      start: current.min + (current.max - current.min) * 0.8,
                      end: current.max,
                      color: '#ef6b56',
                    }
                  : undefined,
                needle:
                  !checked && current.needle
                    ? { ...current.needle, useWarningZone: false }
                    : current.needle,
              }));
            }}
          />{' '}
          Warning zone
        </label>
        {showWarning && settings.warningZone && (
          <>
            <div className="field-row">
              <label className="field-wrap">
                <span className="field-label">Warning from</span>
                <input
                  className="field"
                  type="number"
                  value={settings.warningZone.start}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      warningZone: { ...current.warningZone!, start: Number(event.target.value) },
                    }))
                  }
                />
              </label>
              <label className="field-wrap">
                <span className="field-label">Warning to</span>
                <input
                  className="field"
                  type="number"
                  value={settings.warningZone.end}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      warningZone: { ...current.warningZone!, end: Number(event.target.value) },
                    }))
                  }
                />
              </label>
            </div>
            <span className="field-label">Warning color</span>
            <ColorField
              compact
              value={settings.warningZone.color}
              onChange={(color) =>
                setSettings((current) => ({
                  ...current,
                  warningZone: { ...current.warningZone!, color },
                }))
              }
            />
          </>
        )}
        <label className="field-label" htmlFor="gauge-needle-variable">
          Needle variable
        </label>
        <select
          id="gauge-needle-variable"
          className="field"
          value={settings.needle?.variable || ''}
          onChange={(event) =>
            setSettings((current) => ({
              ...current,
              needle: event.target.value
                ? {
                    variable: event.target.value,
                    color: current.needle?.color ?? '#eaf0ee',
                    useWarningZone: current.needle?.useWarningZone,
                  }
                : undefined,
            }))
          }
        >
          <option value="">No needle</option>
          {variables
            .filter(
              (variable) =>
                variable.category !== 'token' &&
                (variable.type === 'integer' || variable.type === 'float'),
            )
            .map((variable) => (
              <option key={variable.name} value={variable.name}>
                {variable.name}
              </option>
            ))}
        </select>
        {settings.needle && (
          <>
            <span className="field-label">Needle color</span>
            <ColorField
              compact
              value={settings.needle.color}
              onChange={(color) =>
                setSettings((current) => ({ ...current, needle: { ...current.needle!, color } }))
              }
            />
            {showWarning && (
              <label className="variable-check">
                <input
                  type="checkbox"
                  checked={!!settings.needle.useWarningZone}
                  onChange={(event) =>
                    setSettings((current) => ({
                      ...current,
                      needle: { ...current.needle!, useWarningZone: event.target.checked },
                    }))
                  }
                />{' '}
                Use warning-zone color at its starting value
              </label>
            )}
            <p className="field-label">
              The scale range maps to the needle's start and end angles.
            </p>
          </>
        )}
        {error && (
          <p className="diagnostics" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button className="pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="pill-btn primary"
            onClick={() => {
              try {
                onCreate(settings);
                onClose();
              } catch (reason) {
                setError(reason instanceof Error ? reason.message : String(reason));
              }
            }}
          >
            Create scale
          </button>
        </div>
      </section>
    </div>
  );
}
