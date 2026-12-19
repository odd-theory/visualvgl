'use client';
import { useState } from 'react';
import { useEditor } from '@/application/state/store';
import type { Element } from '@/application/project/schema';
import {
  ChevronRight,
  ChevronDown,
  Layers,
  Text,
  MousePointer2,
  Circle,
  Square,
  LockKeyhole,
  UnlockKeyhole,
  Eye,
  EyeOff,
} from 'lucide-react';
import { OverflowText } from '../controls/OverflowText';
const flattenLayers = (elements: Element[], collapsed: Set<string>) => {
  const rows: { el: Element; depth: number }[] = [];
  const visit = (parentId: string | undefined, depth: number) =>
    elements
      .filter((el) => el.parentId === parentId)
      .reverse()
      .forEach((el) => {
        rows.push({ el, depth });
        if (el.type === 'group' && !collapsed.has(el.id)) visit(el.id, depth + 1);
      });
  visit(undefined, 0);
  return rows;
};
export function EditorLayers() {
  const state = useEditor();
  const { project, screenId, selectedIds } = state;
  const screen = project.screens.find((item) => item.id === screenId);
  const [collapsedLayers, setCollapsedLayers] = useState<Set<string>>(new Set());
  return (
    <div className="layers">
      {flattenLayers(screen?.elements || [], collapsedLayers).map(({ el, depth }) => (
        <div
          className={`layer-row ${selectedIds.includes(el.id) ? 'selected' : ''}`}
          key={el.id}
          style={{ paddingLeft: 8 + depth * 14 }}
          onClick={(e) => (e.shiftKey ? state.toggleSelection(el.id) : state.select(el.id))}
        >
          {el.type === 'group' && (
            <button
              className="layer-expand"
              aria-label={`${collapsedLayers.has(el.id) ? 'Expand' : 'Collapse'} ${el.name}`}
              onClick={(event) => {
                event.stopPropagation();
                setCollapsedLayers((current) => {
                  const next = new Set(current);
                  if (next.has(el.id)) next.delete(el.id);
                  else next.add(el.id);
                  return next;
                });
              }}
            >
              {collapsedLayers.has(el.id) ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            </button>
          )}
          <span style={{ color: el.type === 'text' ? '#91a5aa' : '#9da7a7' }}>
            {el.type === 'group' ? (
              <Layers size={13} />
            ) : el.type === 'text' ? (
              <Text size={13} />
            ) : el.type === 'button' ? (
              <MousePointer2 size={13} />
            ) : el.type === 'arc' ? (
              <Circle size={13} />
            ) : (
              <Square size={13} />
            )}
          </span>
          <OverflowText
            className={`name ${el.designOnly && !el.frameShape ? 'component-source-name' : ''}`}
            text={`${el.frameShape ? '▣ ' : el.designOnly ? '◇ ' : ''}${el.name}`}
          />
          <button
            className="icon-btn"
            title={el.locked ? 'Unlock layer' : 'Lock layer'}
            style={{ height: 20, minWidth: 22 }}
            onClick={(e) => {
              e.stopPropagation();
              state.updateElement(el.id, { locked: !el.locked });
            }}
          >
            {el.locked ? (
              <LockKeyhole size={12} />
            ) : (
              <UnlockKeyhole size={12} style={{ opacity: 0.35 }} />
            )}
          </button>
          <button
            className="icon-btn"
            title={el.visible ? 'Hide layer' : 'Show layer'}
            style={{ height: 20, minWidth: 22 }}
            onClick={(e) => {
              e.stopPropagation();
              state.updateElement(el.id, { visible: !el.visible });
            }}
          >
            {el.visible ? <Eye size={12} /> : <EyeOff size={12} />}
          </button>
        </div>
      ))}
    </div>
  );
}
