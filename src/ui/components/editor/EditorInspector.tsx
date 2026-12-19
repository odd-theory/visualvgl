'use client';
import { Trash2 } from 'lucide-react';
import { InspectorGeometry } from './InspectorGeometry';
import { InspectorArc } from './InspectorArc';
import { ComponentProperties } from './ComponentProperties';
import { useEditor } from '@/application/state/store';
import type { Element, Project } from '@/application/project/schema';
import type { DrawTool } from '@/application/types/editor';
import { resolveComponentElement } from '@/application/features/components/componentLibrary';
import { findPrototypeTarget } from '@/application/features/prototype/targets';
import { pathFromNodes, reversePathNodes } from '@/application/features/canvas/geometry';
import { useAppDialog } from '../dialogs/AppDialog';
import { NumberScrub } from '../controls/NumberScrub';
import { ColorField } from '../controls/ColorField';
import { ColorTokenField } from '../controls/ColorTokenField';
import { NumericBindingEditor } from '../controls/NumericBindingEditor';
import { ThresholdEditor } from '../controls/ThresholdEditor';
import { FillEditor } from '../controls/FillEditor';
import { InteractionEditor } from '../panels/InteractionEditor';
import { PrototypePanel } from '../panels/PrototypePanel';

type Props = {
  tool: DrawTool;
  uiHidden: boolean;
  rightOpen: boolean;
  inspectorTab: 'design' | 'prototype';
  setInspectorTab: (value: 'design' | 'prototype') => void;
  setTool: (tool: DrawTool) => void;
  change: (patch: Partial<Element>) => void;
  alignSelection: (axis: 'x' | 'y', edge: 'start' | 'center' | 'end') => void;
  createColorToken: () => void;
  detachWheel: () => void;
  deleteSelection: () => void;
};
export function EditorInspector({
  tool,
  uiHidden,
  rightOpen,
  inspectorTab,
  setInspectorTab,
  setTool,
  change,
  alignSelection,
  createColorToken,
  detachWheel,
  deleteSelection,
}: Props) {
  const state = useEditor();
  const { project, screenId, selected, selectedIds } = state;
  const screen = project.screens.find((item) => item.id === screenId) || project.screens[0];
  const rawElement = screen?.elements.find((item) => item.id === selected);
  const element = rawElement ? resolveComponentElement(project, rawElement) : undefined;
  const dialog = useAppDialog();
  return (
    <aside className="inspector" style={{ display: uiHidden || !rightOpen ? 'none' : undefined }}>
      <div className="inspector-tabs">
        <button
          className={inspectorTab === 'design' ? 'on' : ''}
          onClick={() => setInspectorTab('design')}
        >
          Design
        </button>
        <button
          className={inspectorTab === 'prototype' ? 'on' : ''}
          onClick={() => setInspectorTab('prototype')}
        >
          Prototype
        </button>
      </div>
      <div className="inspector-content">
        {inspectorTab === 'prototype' ? (
          <PrototypePanel
            project={project}
            screenId={screenId}
            element={element}
            onChange={(interactions) => element && change({ interactions })}
            onActionChange={(action) => change({ action: action || undefined })}
          />
        ) : element ? (
          <>
            <InspectorGeometry
              element={element}
              selectedCount={selectedIds.length}
              change={change}
              alignSelection={alignSelection}
            />
            {element.componentId && (
              <ComponentProperties project={project} screenId={screenId} root={element} />
            )}
            {element.type === 'path' && (
              <div className="inspector-section">
                <div className="inspector-heading">
                  Vector geometry{' '}
                  <button
                    className="pill-btn"
                    onClick={() => setTool(tool === 'nodes' ? 'select' : 'nodes')}
                  >
                    {tool === 'nodes' ? 'Done' : 'Edit nodes'}
                  </button>
                </div>
                <div className="field-row">
                  <span className="field-label">
                    {element.pathNodes?.length || 0} Bézier anchors
                  </span>
                  <label className="field-label">
                    <input
                      type="checkbox"
                      checked={!!element.closed}
                      onChange={(e) =>
                        change({
                          closed: e.target.checked,
                          pathData: element.pathNodes
                            ? pathFromNodes(element.pathNodes, e.target.checked)
                            : element.pathData,
                        })
                      }
                    />{' '}
                    Close path
                  </label>
                </div>
                {element.pathNodes && element.pathNodes.length > 1 && (
                  <button
                    className="pill-btn"
                    onClick={() => {
                      const nodes = reversePathNodes(element.pathNodes!);
                      change({ pathNodes: nodes, pathData: pathFromNodes(nodes, element.closed) });
                      setTool('select');
                    }}
                  >
                    Reverse path direction
                  </button>
                )}
                <label className="field-label">SVG path data</label>
                <textarea
                  className="field"
                  rows={4}
                  style={{
                    height: 78,
                    padding: 7,
                    fontFamily: 'ui-monospace,monospace',
                    resize: 'vertical',
                  }}
                  value={element.pathData || ''}
                  onChange={(e) => change({ pathData: e.target.value, pathNodes: undefined })}
                />
                <span className="field-label">
                  Local SVG path coordinates. Use M, L, Q, C and Z commands.
                </span>
              </div>
            )}
            {element.frameShape && (
              <div className="inspector-section">
                <div className="inspector-heading">Frame</div>
                <label className="field-label">Use as</label>
                <select
                  className="field"
                  value={element.frameRole || 'design'}
                  onChange={(event) =>
                    change({ frameRole: event.target.value as 'design' | 'screen' })
                  }
                >
                  <option value="design">Design frame</option>
                  <option value="screen">Device screen</option>
                </select>
                <label className="field-label" style={{ marginTop: 8 }}>
                  Shape
                </label>
                <select
                  className="field"
                  value={element.frameShape}
                  onChange={(event) =>
                    change({
                      frameShape: event.target.value as 'rectangular' | 'rounded' | 'circular',
                    })
                  }
                >
                  <option value="rectangular">Rectangle</option>
                  <option value="rounded">Rounded rectangle</option>
                  <option value="circular">Circular</option>
                </select>
                <p className="component-empty">
                  {element.frameRole === 'screen'
                    ? 'This frame is available as a prototype destination.'
                    : 'Design-only frame; excluded from device output.'}
                </p>
                {element.frameRole === 'screen' && (
                  <button
                    className="pill-btn"
                    style={{ marginTop: 8 }}
                    onClick={() =>
                      state.mutate((p) => ({
                        ...p,
                        startScreenId: screenId,
                        startFrameId: element.id,
                      }))
                    }
                  >
                    {project.startScreenId === screenId && project.startFrameId === element.id
                      ? 'Starting frame'
                      : 'Set as starting frame'}
                  </button>
                )}
              </div>
            )}
            {element.type === 'arc' && <InspectorArc element={element} change={change} />}
            <div className="inspector-section">
              <div className="inspector-heading">Appearance</div>
              {element.type === 'line' ? (
                <>
                  <label className="field-label">Stroke color</label>
                  <ColorField
                    value={element.stroke === '#00000000' ? element.fill : element.stroke}
                    onChange={(value) => change({ stroke: value, fill: '#00000000' })}
                  />
                </>
              ) : element.type === 'arc' ? (
                <>
                  <label className="field-label">Indicator color</label>
                  <ColorTokenField
                    value={element.fill}
                    binding={element.fillVariable}
                    variables={project.variables}
                    onColor={(value) => change({ fill: value, fillGradient: undefined })}
                    onBind={(name) => change({ fillVariable: name, fillGradient: undefined })}
                    onCreate={createColorToken}
                    onDetach={(value) =>
                      change({ fill: value, fillVariable: undefined, fillGradient: undefined })
                    }
                  />
                  <div className="field-label" style={{ marginTop: 6 }}>
                    LVGL 9.6 arcs use solid track and indicator colors. Gradient fill is not
                    supported.
                  </div>
                  {element.fillGradient && (
                    <div className="diagnostics" style={{ marginTop: 7 }}>
                      This imported arc has unsupported gradient data. The preview and LVGL export
                      use its solid color.
                      <button
                        className="pill-btn"
                        style={{ marginTop: 7 }}
                        onClick={() => change({ fillGradient: undefined })}
                      >
                        Remove unsupported gradient
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <>
                  {!element.fillVariable && (
                    <FillEditor
                      fill={element.fill}
                      gradient={element.fillGradient}
                      onChange={(fill, fillGradient) => change({ fill, fillGradient })}
                    />
                  )}
                  <ColorTokenField
                    value={element.fill}
                    binding={element.fillVariable}
                    variables={project.variables}
                    onColor={(value) => change({ fill: value, fillGradient: undefined })}
                    onBind={(name) => change({ fillVariable: name, fillGradient: undefined })}
                    onCreate={createColorToken}
                    onDetach={(value) =>
                      change({ fill: value, fillVariable: undefined, fillGradient: undefined })
                    }
                    showCustomPicker={false}
                  />
                </>
              )}
              {element.type === 'switch' ? (
                <>
                  <div className="field-row" style={{ marginTop: 8 }}>
                    <div className="field-wrap">
                      <label className="field-label">On track fill</label>
                      <ColorField
                        compact
                        value={element.onFill || '#b5ec64'}
                        onChange={(value) => change({ onFill: value })}
                      />
                    </div>
                    <div className="field-wrap">
                      <label className="field-label">Off knob fill</label>
                      <ColorField
                        compact
                        value={element.knobFill || '#dbe0e1'}
                        onChange={(value) => change({ knobFill: value })}
                      />
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field-wrap">
                      <label className="field-label">On knob fill</label>
                      <ColorField
                        compact
                        value={element.activeKnobFill || '#253314'}
                        onChange={(value) => change({ activeKnobFill: value })}
                      />
                    </div>
                    <div className="field-wrap">
                      <label className="field-label">Style</label>
                      <select
                        className="field small-field"
                        value={element.switchVariant || 'pill'}
                        onChange={(e) =>
                          change({
                            switchVariant: e.target.value as 'pill' | 'square' | 'outline',
                          })
                        }
                      >
                        <option value="pill">Pill</option>
                        <option value="square">Square</option>
                        <option value="outline">Outline</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : element.type === 'button' ? (
                <div style={{ marginTop: 8 }}>
                  <label className="field-label">Pressed fill</label>
                  <ColorField
                    value={element.pressedFill || '#95ca4c'}
                    onChange={(value) => change({ pressedFill: value })}
                  />
                </div>
              ) : null}
              {element.type === 'line' ? (
                <>
                  <div className="field-row" style={{ marginTop: 8 }}>
                    <NumberScrub
                      label="Stroke width"
                      value={element.strokeWidth}
                      onChange={(v) => change({ strokeWidth: Math.max(0.25, v) })}
                      onScrubStart={state.beginTransaction}
                      onScrubEnd={state.commitTransaction}
                      onScrubCancel={state.cancelTransaction}
                      step={0.5}
                      min={0.25}
                    />
                    <div className="field-wrap">
                      <label className="field-label">Stroke style</label>
                      <select
                        className="field small-field"
                        value={element.strokeStyle || 'solid'}
                        onChange={(e) =>
                          change({
                            strokeStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                          })
                        }
                      >
                        <option value="solid">Solid</option>
                        <option value="dashed">Dashed</option>
                        <option value="dotted">Dotted</option>
                      </select>
                    </div>
                  </div>
                  <div className="field-row">
                    <div className="field-wrap">
                      <label className="field-label">End cap</label>
                      <select
                        className="field"
                        value={element.lineCap || 'round'}
                        onChange={(e) =>
                          change({ lineCap: e.target.value as 'butt' | 'round' | 'square' })
                        }
                      >
                        <option value="butt">Butt</option>
                        <option value="round">Round</option>
                        <option value="square">Square</option>
                      </select>
                    </div>
                  </div>
                </>
              ) : (
                <div className="field-row" style={{ marginTop: 8 }}>
                  <NumberScrub
                    label={element.type === 'switch' ? 'Track radius' : 'Corner radius'}
                    value={element.radius}
                    onChange={(v) => change({ radius: v })}
                    onScrubStart={state.beginTransaction}
                    onScrubEnd={state.commitTransaction}
                    onScrubCancel={state.cancelTransaction}
                  />
                  <div className="field-wrap">
                    <label className="field-label">Stroke</label>
                    <ColorField
                      compact
                      value={element.stroke}
                      onChange={(value) => change({ stroke: value })}
                    />
                  </div>
                </div>
              )}
            </div>
            {element.type === 'text' || element.type === 'button' ? (
              <div className="inspector-section">
                <div className="inspector-heading">Typography</div>
                <label className="field-label">Text</label>
                <input
                  className="field"
                  value={element.text}
                  onChange={(e) => change({ text: e.target.value })}
                />
                <div className="field-row" style={{ marginTop: 8 }}>
                  <NumberScrub
                    label="Size"
                    value={element.fontSize}
                    onChange={(v) => change({ fontSize: v })}
                    onScrubStart={state.beginTransaction}
                    onScrubEnd={state.commitTransaction}
                    onScrubCancel={state.cancelTransaction}
                  />
                  <div className="field-wrap">
                    <label className="field-label">Font</label>
                    <select className="field">
                      <option>Montserrat</option>
                    </select>
                  </div>
                </div>
              </div>
            ) : null}
            {['arc', 'slider', 'switch', 'text', 'line', 'carousel'].includes(element.type) ? (
              <div className="inspector-section">
                <div className="inspector-heading">Data binding</div>
                <label className="field-label">Variable</label>
                <select
                  className="field"
                  value={element.variable || ''}
                  onChange={(e) => {
                    const variable = project.variables.find((item) => item.name === e.target.value);
                    change({
                      variable: e.target.value || undefined,
                      ...(!variable || !['integer', 'float'].includes(variable.type)
                        ? {
                            bindingMap: undefined,
                            numberFormat: undefined,
                            valueThreshold: undefined,
                          }
                        : {}),
                    });
                  }}
                >
                  <option value="">None</option>
                  {project.variables
                    .filter((v) => v.category !== 'token')
                    .filter((v) =>
                      element.type === 'carousel'
                        ? v.type === 'integer'
                        : element.type === 'switch'
                          ? v.type === 'boolean'
                          : element.type === 'arc' ||
                              element.type === 'slider' ||
                              element.type === 'line'
                            ? v.type === 'integer' || v.type === 'float'
                            : true,
                    )
                    .map((v) => (
                      <option key={v.name}>{v.name}</option>
                    ))}
                </select>
                {element.type === 'line' && (
                  <p className="field-label">
                    A numeric variable rotates this line around its start point, in degrees. Set the
                    line rotation to 0° for LVGL export.
                  </p>
                )}
                {element.variable &&
                  ['text', 'arc', 'line'].includes(element.type) &&
                  (() => {
                    const variable = project.variables.find((v) => v.name === element.variable);
                    return variable &&
                      (variable.type === 'integer' || variable.type === 'float') ? (
                      <>
                        <NumericBindingEditor
                          element={element}
                          variable={variable}
                          onChange={change}
                          onStart={state.beginTransaction}
                          onEnd={state.commitTransaction}
                          onCancel={state.cancelTransaction}
                        />
                        <ThresholdEditor
                          element={element}
                          variable={variable}
                          onChange={change}
                          onStart={state.beginTransaction}
                          onEnd={state.commitTransaction}
                          onCancel={state.cancelTransaction}
                        />
                      </>
                    ) : null;
                  })()}
              </div>
            ) : null}
            {element.type === 'button' ? (
              <div className="inspector-section">
                <div className="inspector-heading">Interaction</div>
                <label className="field-label">Legacy page navigation</label>
                <select
                  className="field"
                  value={element.action || ''}
                  onChange={(e) => change({ action: e.target.value })}
                >
                  <option value="">No action</option>
                  {project.screens
                    .filter((s) => s.id !== screenId && !!findPrototypeTarget(project, s.id))
                    .map((s) => (
                      <option key={s.id}>{s.name}</option>
                    ))}
                </select>
              </div>
            ) : null}
            {element.type === 'carousel' && (
              <div className="inspector-section">
                <div className="inspector-heading">Wheel selector</div>
                <button
                  className="pill-btn"
                  style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
                  disabled={
                    !!(
                      element.componentId ||
                      element.componentInstanceId ||
                      element.componentSourceId
                    )
                  }
                  onClick={async () => {
                    if (
                      await dialog.confirm({
                        title: 'Convert wheel to layers?',
                        message:
                          'Scrolling, binding, and value-changed interactions will be removed. Other interactions remain on the group. Undo restores the wheel.',
                        confirmLabel: 'Convert to layers',
                      })
                    )
                      detachWheel();
                  }}
                >
                  Convert to editable layers
                </button>
                {(element.componentId ||
                  element.componentInstanceId ||
                  element.componentSourceId) && (
                  <span className="field-label">
                    Detach the component instance before converting this wheel.
                  </span>
                )}
                <label className="field-label">Items · one per line</label>
                <textarea
                  className="field"
                  rows={5}
                  value={(
                    element.carouselItems || ['Drive', 'Comfort', 'Display', 'Sound', 'System']
                  ).join('\n')}
                  onChange={(event) =>
                    change({ carouselItems: event.target.value.split('\n').filter(Boolean) })
                  }
                />
                <p className="field-label">
                  Bind an integer variable, then add tap interactions with conditions on its
                  zero-based selection value to give items different actions.
                </p>
                <div className="field-row" style={{ marginTop: 8 }}>
                  <div>
                    <span className="field-label">Selected text</span>
                    <ColorField
                      compact
                      value={element.carouselSelectedColor ?? '#b5ec64'}
                      onChange={(value) => change({ carouselSelectedColor: value })}
                    />
                  </div>
                  <div>
                    <span className="field-label">Other text</span>
                    <ColorField
                      compact
                      value={element.carouselTextColor ?? '#e8ece7'}
                      onChange={(value) => change({ carouselTextColor: value })}
                    />
                  </div>
                </div>
                <div className="field-row" style={{ marginTop: 8 }}>
                  <NumberScrub
                    label="Item spacing"
                    value={element.carouselItemSpacing ?? 38}
                    onChange={(value) => change({ carouselItemSpacing: Math.max(12, value) })}
                    onScrubStart={state.beginTransaction}
                    onScrubEnd={state.commitTransaction}
                    onScrubCancel={state.cancelTransaction}
                  />
                  <NumberScrub
                    label="Scale falloff"
                    value={element.carouselScaleFalloff ?? 0.16}
                    onChange={(value) =>
                      change({ carouselScaleFalloff: Math.max(0, Math.min(0.4, value)) })
                    }
                    onScrubStart={state.beginTransaction}
                    onScrubEnd={state.commitTransaction}
                    onScrubCancel={state.cancelTransaction}
                    step={0.02}
                    min={0}
                    max={0.4}
                  />
                </div>
                <NumberScrub
                  label="Opacity falloff"
                  value={element.carouselOpacityFalloff ?? 0.28}
                  onChange={(value) =>
                    change({ carouselOpacityFalloff: Math.max(0, Math.min(0.6, value)) })
                  }
                  onScrubStart={state.beginTransaction}
                  onScrubEnd={state.commitTransaction}
                  onScrubCancel={state.cancelTransaction}
                  step={0.02}
                  min={0}
                  max={0.6}
                />
                <div className="field-label">
                  In Preview, drag vertically to snap between centered items. Bind an integer
                  variable to expose selection state.
                </div>
              </div>
            )}
            <InteractionEditor
              element={element}
              project={project}
              screenId={screenId}
              onChange={(interactions) => change({ interactions })}
            />
            <div className="inspector-section">
              <button
                className="pill-btn"
                style={{ width: '100%', justifyContent: 'center', color: '#db8585' }}
                onClick={deleteSelection}
              >
                <Trash2 size={13} /> Delete layer
              </button>
            </div>
          </>
        ) : screen?.kind === 'workspace' ? (
          <div style={{ paddingTop: 18 }}>
            <div className="inspector-heading">Design workspace</div>
            <p className="component-empty">
              Create and organize layers here. This page is not exported as a device screen.
            </p>
          </div>
        ) : (
          <div style={{ paddingTop: 18 }}>
            <div className="inspector-heading">Display</div>
            <div className="field-row">
              <div className="field-wrap">
                <label className="field-label">Width</label>
                <input
                  className="field"
                  type="number"
                  value={project.display.width}
                  onChange={(e) =>
                    state.mutate((p) => ({
                      ...p,
                      display: { ...p.display, width: +e.target.value },
                    }))
                  }
                />
              </div>
              <div className="field-wrap">
                <label className="field-label">Height</label>
                <input
                  className="field"
                  type="number"
                  value={project.display.height}
                  onChange={(e) =>
                    state.mutate((p) => ({
                      ...p,
                      display: { ...p.display, height: +e.target.value },
                    }))
                  }
                />
              </div>
            </div>
            <label className="field-label">Shape</label>
            <select
              className="field"
              value={project.display.shape}
              onChange={(e) =>
                state.mutate((p) => ({
                  ...p,
                  display: {
                    ...p.display,
                    shape: e.target.value as Project['display']['shape'],
                  },
                }))
              }
            >
              <option value="rectangular">Rectangular</option>
              <option value="rounded">Rounded</option>
              <option value="circular">Circular</option>
            </select>
          </div>
        )}
      </div>
    </aside>
  );
}
