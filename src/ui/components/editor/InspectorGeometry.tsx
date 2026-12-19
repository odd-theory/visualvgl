'use client';
import { Copy } from 'lucide-react';
import { useEditor } from '@/application/state/store';
import type { Element } from '@/application/project/schema';
import { lineGeometryPatch, lineMetrics } from '@/application/features/canvas/geometry';
import { NumberScrub } from '../controls/NumberScrub';
type Props = {
  element: Element;
  selectedCount: number;
  change: (patch: Partial<Element>) => void;
  alignSelection: (axis: 'x' | 'y', edge: 'start' | 'center' | 'end') => void;
};
export function InspectorGeometry({ element, selectedCount, change, alignSelection }: Props) {
  const state = useEditor();
  return (
    <div className="inspector-section">
      <div className="inspector-heading">
        {selectedCount > 1 ? `${selectedCount} layers selected` : element.name}
        <Copy size={13} />
      </div>
      {selectedCount > 1 && (
        <div className="align-tools">
          <span>Align</span>
          {(
            [
              ['x', 'start', 'Left'],
              ['x', 'center', 'Center X'],
              ['x', 'end', 'Right'],
              ['y', 'start', 'Top'],
              ['y', 'center', 'Center Y'],
              ['y', 'end', 'Bottom'],
            ] as const
          ).map(([axis, edge, label]) => (
            <button
              className="icon-btn"
              key={label}
              title={label}
              onClick={() => alignSelection(axis, edge)}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {element.type === 'line' ? (
        <>
          <div className="field-row">
            {(
              [
                ['X', 'x'],
                ['Y', 'y'],
              ] as const
            ).map(([l, k]) => (
              <NumberScrub
                key={k}
                label={l}
                value={element[k]}
                onChange={(v) => change({ [k]: v })}
                onScrubStart={state.beginTransaction}
                onScrubEnd={state.commitTransaction}
                onScrubCancel={state.cancelTransaction}
              />
            ))}
          </div>
          <div className="field-row">
            <NumberScrub
              label="Angle"
              value={Number(lineMetrics(element).angle.toFixed(1))}
              onChange={(v) => change(lineGeometryPatch(element, { angle: v }))}
              onScrubStart={state.beginTransaction}
              onScrubEnd={state.commitTransaction}
              onScrubCancel={state.cancelTransaction}
              step={1}
            />
            <NumberScrub
              label="Length"
              value={Number(lineMetrics(element).length.toFixed(1))}
              onChange={(v) => change(lineGeometryPatch(element, { length: v }))}
              onScrubStart={state.beginTransaction}
              onScrubEnd={state.commitTransaction}
              onScrubCancel={state.cancelTransaction}
            />
          </div>
          <NumberScrub
            label="Curve"
            value={Number((element.lineCurve || 0).toFixed(1))}
            onChange={(v) => change(lineGeometryPatch(element, { curve: v }))}
            onScrubStart={state.beginTransaction}
            onScrubEnd={state.commitTransaction}
            onScrubCancel={state.cancelTransaction}
            step={1}
          />
        </>
      ) : (
        <div className="field-row">
          {(
            [
              ['X', 'x'],
              ['Y', 'y'],
              ['W', 'w'],
              ['H', 'h'],
            ] as const
          ).map(([l, k]) => (
            <NumberScrub
              key={k}
              label={l}
              value={element[k]}
              onChange={(v) => change({ [k]: v })}
              onScrubStart={state.beginTransaction}
              onScrubEnd={state.commitTransaction}
              onScrubCancel={state.cancelTransaction}
            />
          ))}
        </div>
      )}
      <div className="field-row">
        <NumberScrub
          label="Rotation"
          value={element.rotation}
          onChange={(v) => change({ rotation: v })}
          onScrubStart={state.beginTransaction}
          onScrubEnd={state.commitTransaction}
          onScrubCancel={state.cancelTransaction}
          step={1}
        />
        <NumberScrub
          label="Opacity"
          value={element.opacity}
          onChange={(v) => change({ opacity: v })}
          onScrubStart={state.beginTransaction}
          onScrubEnd={state.commitTransaction}
          onScrubCancel={state.cancelTransaction}
          step={0.1}
          min={0}
          max={1}
        />
      </div>
    </div>
  );
}
