'use client';
import { useEffect, useRef, useState, type MouseEventHandler } from 'react';
import { createPortal } from 'react-dom';

export function OverflowText({
  text,
  className,
  button = false,
  onClick,
  onDoubleClick,
}: {
  text: string;
  className?: string;
  button?: boolean;
  onClick?: MouseEventHandler<HTMLButtonElement>;
  onDoubleClick?: MouseEventHandler<HTMLButtonElement>;
}) {
  const node = useRef<HTMLElement | null>(null),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    [position, setPosition] = useState<{ left: number; top: number } | null>(null);
  const hide = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    setPosition(null);
  };
  const show = () => {
    hide();
    const element = node.current;
    if (!element || element.scrollWidth <= element.clientWidth) return;
    timer.current = setTimeout(() => {
      const rect = element.getBoundingClientRect();
      setPosition({
        left: Math.max(8, Math.min(rect.left, window.innerWidth - 280)),
        top: Math.min(window.innerHeight - 40, rect.bottom + 5),
      });
    }, 400);
  };
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );
  const events = { onMouseEnter: show, onMouseLeave: hide, onFocus: show, onBlur: hide };
  return (
    <>
      {button ? (
        <button
          ref={(element) => {
            node.current = element;
          }}
          type="button"
          className={className}
          onClick={onClick}
          onDoubleClick={onDoubleClick}
          {...events}
        >
          {text}
        </button>
      ) : (
        <span
          ref={(element) => {
            node.current = element;
          }}
          className={className}
          {...events}
        >
          {text}
        </span>
      )}
      {position &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="overflow-tooltip" role="tooltip" style={position}>
            {text}
          </div>,
          document.body,
        )}
    </>
  );
}
