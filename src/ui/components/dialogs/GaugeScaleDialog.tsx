'use client';
import { useState } from 'react';
import type { GaugeScaleOptions } from '@/application/features/gauges/gaugePreset';
import { ColorField } from '../controls/ColorField';

type Settings = Omit<GaugeScaleOptions, 'x' | 'y' | 'size'>;
type Props = { onClose: () => void; onCreate: (settings: Settings) => void };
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
export function GaugeScaleDialog({ onClose, onCreate }: Props) {
  const [settings, setSettings] = useState(defaults),
    [error, setError] = useState('');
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
