'use client';
import { useState } from 'react';
import {
  Circle,
  ChevronDown,
  ChevronRight,
  Square,
  Slash,
  PenTool,
  Hexagon,
  Text,
  MousePointer2,
  SlidersHorizontal,
  ToggleLeft,
  Move,
} from 'lucide-react';
import { useEditor } from '@/application/state/store';
import { widgetRegistry, widgetTypes } from '@/application/features/widgets/widgetRegistry';
import type { DrawTool } from '@/application/types/editor';
type Props = { tool: DrawTool; setTool: (tool: DrawTool) => void; addGaugeScale: () => void };
export function EditorElementLibrary({ tool, setTool, addGaugeScale }: Props) {
  const state = useEditor();
  const [libraryOpen, setLibraryOpen] = useState({ primitives: true, widgets: true });
  return (
    <>
      <button
        className="library-heading"
        aria-expanded={libraryOpen.primitives}
        onClick={() => setLibraryOpen((value) => ({ ...value, primitives: !value.primitives }))}
      >
        <span>
          {libraryOpen.primitives ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{' '}
          Primitives
        </span>
        <kbd>R O L P G T</kbd>
      </button>
      {libraryOpen.primitives && (
        <div className="widget-grid library-grid">
          {(
            [
              ['rect', 'Rectangle', Square, 'R'],
              ['ellipse', 'Ellipse', Circle, 'O'],
              ['line', 'Line', Slash, 'L'],
              ['path', 'Pen', PenTool, 'P'],
              ['polygon', 'Polygon', Hexagon, 'G'],
              ['text', 'Text', Text, 'T'],
            ] as const
          ).map(([type, label, Icon, shortcut]) => (
            <button
              className={`widget-btn ${tool === type ? 'active' : ''}`}
              title={`${label} (${shortcut})`}
              key={type}
              onClick={() => setTool(type as typeof tool)}
            >
              <Icon size={13} />
              {label}
              <kbd>{shortcut}</kbd>
            </button>
          ))}
        </div>
      )}
      <button
        className="library-heading"
        aria-expanded={libraryOpen.widgets}
        onClick={() => setLibraryOpen((value) => ({ ...value, widgets: !value.widgets }))}
      >
        <span>
          {libraryOpen.widgets ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Widgets
        </span>
        <kbd>LVGL + custom</kbd>
      </button>
      {libraryOpen.widgets && (
        <div className="widget-grid library-grid">
          {widgetTypes
            .filter((type) => ['arc', 'button', 'slider', 'switch', 'carousel'].includes(type))
            .map((type) => {
              const Icon =
                type === 'button'
                  ? MousePointer2
                  : type === 'arc'
                    ? Circle
                    : type === 'slider'
                      ? SlidersHorizontal
                      : type === 'switch'
                        ? ToggleLeft
                        : type === 'carousel'
                          ? Move
                          : Square;
              return (
                <button className="widget-btn" key={type} onClick={() => state.addElement(type)}>
                  <Icon size={13} />
                  {widgetRegistry[type].label}
                </button>
              );
            })}
          <button
            className="widget-btn"
            onClick={addGaugeScale}
            title="Add an editable scale made from line and text layers"
          >
            <Circle size={13} /> Gauge scale
          </button>
        </div>
      )}
    </>
  );
}
