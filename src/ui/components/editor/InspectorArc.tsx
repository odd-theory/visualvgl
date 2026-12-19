'use client';
import { useEditor } from '@/application/state/store';
import type { Element } from '@/application/project/schema';
import { NumberScrub } from '../controls/NumberScrub';
type Props = { element: Element; change: (patch: Partial<Element>) => void };
export function InspectorArc({ element, change }: Props) {
  const state = useEditor();
  return (
    <div className="inspector-section">
      <div className="inspector-heading">Arc geometry</div>
      <div className="field-row">
        <div className="field-wrap">
          <label className="field-label">Start angle °</label>
          <NumberScrub
            label="Start angle"
            value={element.arcStartAngle ?? 135}
            onChange={(value) => change({ arcStartAngle: ((value % 360) + 360) % 360 })}
            onScrubStart={state.beginTransaction}
            onScrubEnd={state.commitTransaction}
            onScrubCancel={state.cancelTransaction}
            step={5}
          />
        </div>
        <div className="field-wrap">
          <label className="field-label">End angle °</label>
          <NumberScrub
            label="End angle"
            value={element.arcEndAngle ?? 45}
            onChange={(value) => change({ arcEndAngle: ((value % 360) + 360) % 360 })}
            onScrubStart={state.beginTransaction}
            onScrubEnd={state.commitTransaction}
            onScrubCancel={state.cancelTransaction}
            step={5}
          />
        </div>
      </div>
      <div className="field-row">
        <NumberScrub
          label="Range min"
          value={element.arcRangeMin ?? 0}
          onChange={(value) => change({ arcRangeMin: value })}
          onScrubStart={state.beginTransaction}
          onScrubEnd={state.commitTransaction}
          onScrubCancel={state.cancelTransaction}
        />
        <NumberScrub
          label="Range max"
          value={element.arcRangeMax ?? 100}
          onChange={(value) =>
            change({ arcRangeMax: Math.max((element.arcRangeMin ?? 0) + 1, value) })
          }
          onScrubStart={state.beginTransaction}
          onScrubEnd={state.commitTransaction}
          onScrubCancel={state.cancelTransaction}
        />
      </div>
      <div className="field-row">
        <NumberScrub
          label="Track width"
          value={element.arcLineWidth ?? 12}
          onChange={(value) => change({ arcLineWidth: Math.max(1, value) })}
          onScrubStart={state.beginTransaction}
          onScrubEnd={state.commitTransaction}
          onScrubCancel={state.cancelTransaction}
        />
        <label className="field-label">
          <input
            type="checkbox"
            checked={!!element.arcShowValue}
            onChange={(event) => change({ arcShowValue: event.target.checked })}
          />{' '}
          Show bound value
        </label>
      </div>
      <label className="field-label">Stroke caps</label>
      <select
        className="field"
        value={element.arcCap ?? 'round'}
        onChange={(event) => change({ arcCap: event.target.value as 'butt' | 'round' })}
      >
        <option value="round">Round</option>
        <option value="butt">Butt</option>
      </select>
    </div>
  );
}
