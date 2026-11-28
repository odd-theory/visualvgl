'use client';
import { useState } from 'react';
import { ColorField } from './ColorField';
type Gradient = {
  type: 'linear' | 'radial';
  angle?: number;
  stops: { offset: number; color: string; opacity?: number }[];
};
export function FillEditor({
  fill,
  gradient,
  onChange,
}: {
  fill: string;
  gradient?: Gradient;
  onChange: (fill: string, gradient?: Gradient) => void;
}) {
  const [mode, setMode] = useState<'solid' | 'linear' | 'radial'>(gradient?.type || 'solid');
  const stops = gradient?.stops || [
    { offset: 0, color: fill },
    { offset: 1, color: '#b5ec64' },
  ];
  const setModeValue = (next: 'solid' | 'linear' | 'radial') => {
    setMode(next);
    onChange(
      fill,
      next === 'solid' ? undefined : { type: next, angle: gradient?.angle ?? 0, stops },
    );
  };
  const updateStop = (index: number, color: string) => {
    const next = stops.map((stop, i) => (i === index ? { ...stop, color } : stop));
    onChange(fill, {
      type: mode === 'radial' ? 'radial' : 'linear',
      angle: gradient?.angle ?? 0,
      stops: next,
    });
  };
  return (
    <div className="fill-editor">
      <div className="field-row">
        <div className="field-wrap">
          <label className="field-label">Fill type</label>
          <select
            className="field"
            value={mode}
            onChange={(event) => setModeValue(event.target.value as typeof mode)}
          >
            <option value="solid">Solid</option>
            <option value="linear">Linear gradient</option>
            <option value="radial">Radial gradient</option>
          </select>
        </div>
        {mode === 'solid' ? (
          <div className="field-wrap">
            <label className="field-label">Color</label>
            <ColorField compact value={fill} onChange={(value) => onChange(value)} />
          </div>
        ) : (
          <div className="field-wrap">
            <label className="field-label">Angle</label>
            <input
              className="field"
              type="number"
              min="0"
              max="360"
              value={gradient?.angle ?? 0}
              onChange={(event) =>
                onChange(fill, { type: mode, angle: Number(event.target.value), stops })
              }
            />
          </div>
        )}
      </div>
      {mode !== 'solid' && (
        <div className="field-row">
          <div className="field-wrap">
            <label className="field-label">Start stop · 0%</label>
            <ColorField compact value={stops[0].color} onChange={(value) => updateStop(0, value)} />
          </div>
          <div className="field-wrap">
            <label className="field-label">End stop · 100%</label>
            <ColorField
              compact
              value={stops.at(-1)!.color}
              onChange={(value) => updateStop(stops.length - 1, value)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
