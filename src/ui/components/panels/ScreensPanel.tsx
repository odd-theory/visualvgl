'use client';
import { useState } from 'react';
import { OverflowText } from '../controls/OverflowText';
import { Check, ChevronDown, ChevronUp, GripVertical, Pencil, Square, X } from 'lucide-react';

type Screen = { id: string; name: string; kind?: 'screen' | 'workspace' };
export function ScreensPanel({
  screens,
  activeId,
  onSelect,
  onRename,
  onMove,
}: {
  screens: Screen[];
  activeId: string;
  onSelect: (id: string) => void;
  onRename: (id: string, name: string) => void;
  onMove: (id: string, index: number) => void;
}) {
  const [editing, setEditing] = useState<string | null>(null),
    [draft, setDraft] = useState(''),
    [dragging, setDragging] = useState<string | null>(null);
  const begin = (screen: Screen) => {
    setEditing(screen.id);
    setDraft(screen.name);
  };
  const commit = (screen: Screen) => {
    const name = draft.trim();
    if (
      name &&
      name.toLowerCase() !== screen.name.toLowerCase() &&
      !screens.some(
        (other) => other.id !== screen.id && other.name.toLowerCase() === name.toLowerCase(),
      )
    )
      onRename(screen.id, name);
    setEditing(null);
  };
  return (
    <div className="page-list" aria-label="Pages">
      {screens.map((screen, index) => (
        <div
          key={screen.id}
          className={`page-row ${screen.id === activeId ? 'selected' : ''} ${dragging === screen.id ? 'page-row-dragging' : ''}`}
          draggable={editing !== screen.id}
          onClick={() => {
            if (editing !== screen.id) onSelect(screen.id);
          }}
          onDoubleClick={() => begin(screen)}
          onDragStart={(event) => {
            setDragging(screen.id);
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', screen.id);
          }}
          onDragOver={(event) => {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            const id = event.dataTransfer.getData('text/plain');
            if (!id || id === screen.id) return;
            const from = screens.findIndex((item) => item.id === id),
              to = screens.findIndex((item) => item.id === screen.id);
            if (from < 0 || to < 0) return;
            onMove(id, to);
            setDragging(null);
          }}
          onDragEnd={() => setDragging(null)}
        >
          <button
            className="page-drag"
            aria-label={`Reorder ${screen.name}`}
            title="Drag to reorder"
            onClick={(event) => event.stopPropagation()}
          >
            <GripVertical size={13} />
          </button>
          <Square size={12} />
          {editing === screen.id ? (
            <input
              autoFocus
              className="page-name-input"
              aria-label="Page name"
              value={draft}
              onClick={(event) => event.stopPropagation()}
              onChange={(event) => setDraft(event.target.value)}
              onBlur={() => commit(screen)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') commit(screen);
                if (event.key === 'Escape') setEditing(null);
              }}
            />
          ) : (
            <OverflowText
              button
              className="page-name"
              text={screen.name}
              onClick={(event) => {
                event.stopPropagation();
                onSelect(screen.id);
              }}
              onDoubleClick={(event) => {
                event.stopPropagation();
                begin(screen);
              }}
            />
          )}
          {editing === screen.id ? (
            <>
              <button
                className="page-action"
                title="Save name"
                onClick={(event) => {
                  event.stopPropagation();
                  commit(screen);
                }}
              >
                <Check size={12} />
              </button>
              <button
                className="page-action"
                title="Cancel"
                onClick={(event) => {
                  event.stopPropagation();
                  setEditing(null);
                }}
              >
                <X size={12} />
              </button>
            </>
          ) : (
            <>
              <button
                className="page-action"
                title="Rename page"
                aria-label={`Rename ${screen.name}`}
                onClick={(event) => {
                  event.stopPropagation();
                  begin(screen);
                }}
              >
                <Pencil size={11} />
              </button>
              <span className="page-order">{index + 1}</span>
              <span className="page-move">
                <button
                  disabled={index === 0}
                  aria-label={`Move ${screen.name} up`}
                  title="Move up"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMove(screen.id, index - 1);
                  }}
                >
                  <ChevronUp size={12} />
                </button>
                <button
                  disabled={index === screens.length - 1}
                  aria-label={`Move ${screen.name} down`}
                  title="Move down"
                  onClick={(event) => {
                    event.stopPropagation();
                    onMove(screen.id, index + 1);
                  }}
                >
                  <ChevronDown size={12} />
                </button>
              </span>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
