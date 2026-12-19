'use client';
import type { LucideIcon } from 'lucide-react';

export function ToolButton({
  label,
  shortcut,
  active,
  icon: Icon,
  onClick,
  help,
}: {
  label: string;
  shortcut: string;
  active: boolean;
  icon: LucideIcon;
  onClick: () => void;
  help?: string;
}) {
  return (
    <button
      type="button"
      className={`tool tool-shortcut${active ? ' active' : ''}`}
      title={`${label} (${shortcut})${help ? ` · ${help}` : ''}`}
      aria-label={`${label}, shortcut ${shortcut}${help ? `. ${help}` : ''}`}
      aria-pressed={active}
      onClick={onClick}
    >
      <Icon size={15} />
      <kbd>{shortcut}</kbd>
    </button>
  );
}
