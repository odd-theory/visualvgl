'use client';
import { clamp } from '@/application/common/numbers';
import { useRef } from 'react';
export function PanelResizeHandle({
  side,
  width,
  onChange,
  limit,
}: {
  side: 'left' | 'right';
  width: number;
  onChange: (width: number) => void;
  limit: number;
}) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const clampWidth = (value: number) => clamp(value, 180, limit);
  return (
    <div
      className={`panel-resizer ${side}`}
      role="separator"
      aria-label={`Resize ${side} sidebar`}
      aria-orientation="vertical"
      aria-valuemin={180}
      aria-valuemax={limit}
      aria-valuenow={width}
      tabIndex={0}
      style={side === 'left' ? { left: width - 3 } : { right: width - 3 }}
      onPointerDown={(event) => {
        if (event.button !== 0) return;
        event.preventDefault();
        drag.current = { x: event.clientX, width };
        event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        if (!drag.current) return;
        const delta = event.clientX - drag.current.x;
        onChange(clampWidth(drag.current.width + (side === 'left' ? delta : -delta)));
      }}
      onPointerUp={(event) => {
        drag.current = null;
        if (event.currentTarget.hasPointerCapture(event.pointerId))
          event.currentTarget.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = null;
      }}
      onKeyDown={(event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const direction = event.key === 'ArrowRight' ? 1 : -1;
        onChange(
          clampWidth(width + direction * (side === 'left' ? 1 : -1) * (event.shiftKey ? 40 : 10)),
        );
      }}
    />
  );
}
