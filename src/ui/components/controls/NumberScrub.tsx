'use client';
import { useEffect, useRef } from 'react';

export function NumberScrub({
  label,
  value,
  onChange,
  step = 1,
  min,
  max,
  onScrubStart,
  onScrubEnd,
  onScrubCancel,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
  onScrubCancel?: () => void;
}) {
  const scrub = useRef<{ x: number; value: number; moved: boolean } | null>(null),
    wheelTimer = useRef<ReturnType<typeof setTimeout> | null>(null),
    wheelOpen = useRef(false);
  useEffect(
    () => () => {
      if (wheelTimer.current) clearTimeout(wheelTimer.current);
      if (wheelOpen.current) onScrubEnd?.();
    },
    [onScrubEnd],
  );
  const clamp = (n: number) => Math.max(min ?? -Infinity, Math.min(max ?? Infinity, n));
  return (
    <div
      className="field-wrap number-scrub"
      onWheel={(e) => {
        e.preventDefault();
        if (!wheelOpen.current) {
          onScrubStart?.();
          wheelOpen.current = true;
        }
        onChange(clamp(value + (e.deltaY < 0 ? step : -step)));
        if (wheelTimer.current) clearTimeout(wheelTimer.current);
        wheelTimer.current = setTimeout(() => {
          wheelOpen.current = false;
          onScrubEnd?.();
        }, 220);
      }}
    >
      <label
        className="field-label scrub-label"
        title="Drag horizontally to adjust · scroll to step"
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.preventDefault();
          onScrubStart?.();
          scrub.current = { x: e.clientX, value, moved: false };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (!scrub.current) return;
          const delta = e.clientX - scrub.current.x;
          if (!delta) return;
          scrub.current.moved = true;
          const raw = scrub.current.value + (delta * step) / 4;
          onChange(clamp(Math.round(raw / step) * step));
        }}
        onPointerUp={() => {
          if (!scrub.current) return;
          if (scrub.current.moved) onScrubEnd?.();
          else onScrubCancel?.();
          scrub.current = null;
        }}
        onPointerCancel={() => {
          if (scrub.current) onScrubCancel?.();
          scrub.current = null;
        }}
      >
        {label}
      </label>
      <input
        className="field small-field"
        type="number"
        value={value}
        step={step}
        min={min}
        max={max}
        onChange={(e) => onChange(clamp(+e.target.value))}
      />
    </div>
  );
}
