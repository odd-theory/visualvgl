'use client';
import { Link2, Plus, Unlink } from 'lucide-react';
import type { Variable } from '@/application/project/schema';
import { ColorField } from './ColorField';

export function ColorTokenField({
  value,
  binding,
  variables,
  onColor,
  onBind,
  onCreate,
  onDetach,
  showCustomPicker = true,
}: {
  value: string;
  binding?: string;
  variables: Variable[];
  onColor: (value: string) => void;
  onBind: (name: string | undefined) => void;
  onCreate: () => void;
  onDetach: (value: string) => void;
  showCustomPicker?: boolean;
}) {
  const tokens = variables.filter(
      (variable) => variable.category === 'token' && variable.tokenType === 'color',
    ),
    token = tokens.find((item) => item.name === binding),
    display = typeof token?.value === 'string' ? token.value : value;
  return (
    <div className="token-field">
      <div className="token-field-head">
        <label className="field-label">Color source</label>
        <button
          className="token-create"
          type="button"
          onClick={onCreate}
          title="Save this color as a design token"
        >
          <Plus size={11} /> Create token
        </button>
      </div>
      <div className="token-source">
        <Link2 size={12} />
        <select
          className="field"
          aria-label="Color source"
          value={binding || ''}
          onChange={(event) =>
            event.target.value ? onBind(event.target.value) : onDetach(display)
          }
        >
          <option value="">Custom color</option>
          {binding && !token && <option value={binding}>Missing: {binding}</option>}
          {tokens.map((item) => (
            <option key={item.name} value={item.name}>
              {item.name}
            </option>
          ))}
        </select>
        {binding && (
          <button
            className="icon-btn"
            type="button"
            title="Detach token and keep its current color"
            aria-label="Detach color token"
            onClick={() => onDetach(display)}
          >
            <Unlink size={12} />
          </button>
        )}
      </div>
      {binding ? (
        <div className="token-applied">
          <span className="token-swatch" style={{ background: display }} />
          <span>{token ? `${token.name} · ${display}` : `Missing token · fallback ${value}`}</span>
        </div>
      ) : showCustomPicker ? (
        <ColorField value={value} onChange={onColor} />
      ) : null}
    </div>
  );
}
