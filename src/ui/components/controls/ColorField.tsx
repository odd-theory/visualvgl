'use client';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

type HSV = { h: number; s: number; v: number };
function toHsv(color: string): HSV {
  const match = color.match(/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i);
  if (!match) return { h: 0, s: 0, v: 0 };
  let hex = match[1].slice(0, 6);
  if (hex.length === 3) hex = [...hex].map((c) => c + c).join('');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255),
    max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h = (h * 60 + 360) % 360;
  }
  return { h, s: max ? d / max : 0, v: max };
}
function toHex({ h, s, v }: HSV) {
  const c = v * s,
    x = c * (1 - Math.abs(((h / 60) % 2) - 1)),
    m = v - c,
    [r, g, b] =
      h < 60
        ? [c, x, 0]
        : h < 120
          ? [x, c, 0]
          : h < 180
            ? [0, c, x]
            : h < 240
              ? [0, x, c]
              : h < 300
                ? [x, 0, c]
                : [c, 0, x];
  return (
    '#' +
    [r, g, b]
      .map((n) =>
        Math.round((n + m) * 255)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}
export function ColorField({
  value,
  onChange,
  compact = false,
}: {
  value: string;
  onChange: (value: string) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false),
    [hsv, setHsv] = useState(() => toHsv(value)),
    [position, setPosition] = useState({ left: 0, top: 0 });
  const anchor = useRef<HTMLButtonElement>(null),
    popover = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const dismiss = (e: PointerEvent) => {
      if (
        !popover.current?.contains(e.target as Node) &&
        !anchor.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        setOpen(false);
        anchor.current?.focus();
      }
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', key, true);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', key, true);
    };
  }, [open]);
  const toggle = () => {
    if (!open) {
      const rect = anchor.current?.getBoundingClientRect();
      if (rect)
        setPosition({
          left: Math.max(8, Math.min(rect.left, window.innerWidth - 250)),
          top: Math.max(8, Math.min(rect.bottom + 6, window.innerHeight - 240)),
        });
      setHsv(toHsv(value));
    }
    setOpen(!open);
  };
  const update = (next: HSV) => {
    setHsv(next);
    onChange(toHex(next));
  };
  const pick = (event: React.PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    update({
      ...hsv,
      s: Math.max(0, Math.min(1, (event.clientX - rect.left) / rect.width)),
      v: 1 - Math.max(0, Math.min(1, (event.clientY - rect.top) / rect.height)),
    });
  };
  return (
    <div className={`color-field${compact ? ' compact' : ''}`}>
      <button
        ref={anchor}
        type="button"
        className="color-swatch-button"
        aria-label="Choose color"
        aria-expanded={open}
        style={{ background: /^#[\da-f]{3,8}$/i.test(value) ? value : '#000000' }}
        onClick={toggle}
      />
      <input
        aria-label="Color value"
        className="field"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
      />
      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={popover}
            className="color-popover"
            role="dialog"
            aria-label="Color picker"
            style={position}
          >
            <div
              className="color-sv"
              style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                pick(event);
              }}
              onPointerMove={(event) => {
                if (event.buttons) pick(event);
              }}
            >
              <span style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
            </div>
            <label className="color-hue-label">
              Hue
              <input
                aria-label="Hue"
                type="range"
                min="0"
                max="359"
                value={Math.round(hsv.h)}
                onChange={(event) => update({ ...hsv, h: Number(event.target.value) })}
              />
            </label>
            <div className="color-popover-value">
              <span>HEX</span>
              <input
                className="field"
                aria-label="Hex color"
                value={value}
                onChange={(event) => {
                  onChange(event.target.value);
                  setHsv(toHsv(event.target.value));
                }}
              />
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
