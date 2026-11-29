'use client';
import {
  Element,
  Interaction,
  InteractionAction,
  InteractionTrigger,
  Project,
} from '@/application/project/schema';
import { prototypeTargets } from '@/application/features/prototype/targets';
import { Plus, Trash2, Zap } from 'lucide-react';

type Props = {
  element: Element;
  project: Project;
  screenId: string;
  onChange: (flows: Interaction[]) => void;
};
const triggers: InteractionTrigger[] = [
  'tap',
  'press',
  'release',
  'longPress',
  'swipe',
  'valueChanged',
  'focus',
  'screenLoaded',
  'timer',
  'variableChanged',
  'hardwareEvent',
];
const operators = [
  ['eq', '='],
  ['neq', '≠'],
  ['gt', '>'],
  ['gte', '≥'],
  ['lt', '<'],
  ['lte', '≤'],
] as const;
function makeAction(type: string, project: Project, screenId: string): InteractionAction {
  if (type === 'navigate') {
    const target =
      prototypeTargets(project).find((item) => item.pageId !== screenId) ||
      prototypeTargets(project)[0];
    return { type, screenId: target?.pageId || '', frameId: target?.frameId };
  }
  if (type === 'setVariable')
    return {
      type,
      variable: project.variables.find((variable) => variable.category !== 'token')?.name || '',
      value: 0,
    };
  if (type === 'toggleVariable')
    return {
      type,
      variable:
        project.variables.find(
          (variable) => variable.category !== 'token' && variable.type === 'boolean',
        )?.name ||
        project.variables.find((variable) => variable.category !== 'token')?.name ||
        '',
    };
  if (type === 'setVisibility')
    return {
      type,
      elementId: project.screens.find((screen) => screen.id === screenId)?.elements[0]?.id || '',
      visible: false,
    };
  if (type === 'callback') return { type, name: 'on_action' };
  if (type === 'playSound') return { type, assetId: 'confirm' };
  if (type === 'gpio') return { type, pin: 0, value: true };
  return { type: 'hardwareEvent', name: 'button_a' };
}
function ValueInput({
  value,
  onChange,
  type,
}: {
  value: string | number | boolean;
  onChange: (value: string | number | boolean) => void;
  type?: string;
}) {
  if (type === 'boolean')
    return (
      <select
        className="field small-field"
        value={String(value)}
        onChange={(e) => onChange(e.target.value === 'true')}
      >
        <option value="true">True</option>
        <option value="false">False</option>
      </select>
    );
  return (
    <input
      className="field small-field"
      value={String(value)}
      type={type === 'integer' || type === 'float' ? 'number' : 'text'}
      step={type === 'integer' ? '1' : 'any'}
      onChange={(e) =>
        onChange(
          type === 'integer'
            ? Math.round(Number(e.target.value))
            : type === 'float'
              ? Number(e.target.value)
              : e.target.value,
        )
      }
    />
  );
}
export function InteractionEditor({ element, project, screenId, onChange }: Props) {
  const flows = element.interactions || [];
  const update = (index: number, flow: Interaction) =>
    onChange(flows.map((item, i) => (i === index ? flow : item)));
  const addFlow = () =>
    onChange([...flows, { id: crypto.randomUUID(), trigger: 'tap', conditions: [], actions: [] }]);
  return (
    <div className="inspector-section">
      <div className="inspector-heading">
        <span>
          <Zap size={12} /> Behavior
        </span>
        <button className="icon-btn" title="Add interaction" onClick={addFlow}>
          <Plus size={14} />
        </button>
      </div>
      {flows.length === 0 && (
        <div className="flow-empty">No interactions. Add a trigger and one or more actions.</div>
      )}
      {flows.map((flow, index) => (
        <div className="flow-card" key={flow.id}>
          <div className="flow-heading">
            <select
              className="field small-field"
              aria-label="Interaction trigger"
              value={flow.trigger}
              onChange={(e) =>
                update(index, { ...flow, trigger: e.target.value as InteractionTrigger })
              }
            >
              {triggers.map((trigger) => (
                <option key={trigger} value={trigger}>
                  {trigger}
                </option>
              ))}
            </select>
            <button
              className="icon-btn"
              title="Delete interaction"
              onClick={() => onChange(flows.filter((_, i) => i !== index))}
            >
              <Trash2 size={12} />
            </button>
          </div>
          {flow.trigger === 'hardwareEvent' && (
            <label className="field-label">
              Hardware event name
              <input
                className="field small-field"
                aria-label="Hardware event name"
                maxLength={128}
                value={flow.eventName ?? 'button_a'}
                onChange={(event) =>
                  update(index, { ...flow, eventName: event.target.value || undefined })
                }
              />
            </label>
          )}
          {flow.trigger === 'timer' && (
            <label className="field-label">
              Interval (ms)
              <input
                className="field small-field"
                aria-label="Timer interval in milliseconds"
                type="number"
                min={10}
                max={86400000}
                step={10}
                value={flow.intervalMs ?? 1000}
                onChange={(event) =>
                  update(index, {
                    ...flow,
                    intervalMs: Math.max(
                      10,
                      Math.min(86400000, Math.round(Number(event.target.value) || 10)),
                    ),
                  })
                }
              />
            </label>
          )}
          {flow.trigger === 'swipe' && (
            <label className="field-label">
              Swipe direction
              <select
                className="field small-field"
                value={flow.swipeDirection ?? ''}
                onChange={(event) =>
                  update(index, {
                    ...flow,
                    swipeDirection: (event.target.value ||
                      undefined) as Interaction['swipeDirection'],
                  })
                }
              >
                <option value="">Any direction</option>
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="up">Up</option>
                <option value="down">Down</option>
              </select>
            </label>
          )}
          {flow.conditions.map((condition, ci) => (
            <div className="flow-row" key={`condition-${ci}`}>
              <select
                className="field small-field"
                value={condition.variable}
                onChange={(e) =>
                  update(index, {
                    ...flow,
                    conditions: flow.conditions.map((item, i) =>
                      i === ci ? { ...item, variable: e.target.value } : item,
                    ),
                  })
                }
              >
                {project.variables
                  .filter((variable) => variable.category !== 'token')
                  .map((variable) => (
                    <option key={variable.name}>{variable.name}</option>
                  ))}
              </select>
              <select
                className="field small-field operator-field"
                value={condition.operator}
                onChange={(e) =>
                  update(index, {
                    ...flow,
                    conditions: flow.conditions.map((item, i) =>
                      i === ci
                        ? { ...item, operator: e.target.value as typeof condition.operator }
                        : item,
                    ),
                  })
                }
              >
                {operators.map(([op, label]) => (
                  <option key={op} value={op}>
                    {label}
                  </option>
                ))}
              </select>
              <ValueInput
                type={project.variables.find((v) => v.name === condition.variable)?.type}
                value={condition.value}
                onChange={(value) =>
                  update(index, {
                    ...flow,
                    conditions: flow.conditions.map((item, i) =>
                      i === ci ? { ...item, value } : item,
                    ),
                  })
                }
              />
              <button
                className="icon-btn"
                title="Remove condition"
                onClick={() =>
                  update(index, { ...flow, conditions: flow.conditions.filter((_, i) => i !== ci) })
                }
              >
                <Trash2 size={11} />
              </button>
            </div>
          ))}
          {flow.actions.map((action, ai) => (
            <div className="flow-action" key={`action-${ai}`}>
              <div className="flow-row">
                <select
                  className="field small-field"
                  aria-label="Action type"
                  value={action.type}
                  onChange={(e) =>
                    update(index, {
                      ...flow,
                      actions: flow.actions.map((item, i) =>
                        i === ai ? makeAction(e.target.value, project, screenId) : item,
                      ),
                    })
                  }
                >
                  <option value="navigate">Navigate</option>
                  <option value="setVariable">Set variable</option>
                  <option value="toggleVariable">Toggle variable</option>
                  <option value="setVisibility">Set visibility</option>
                  <option value="callback">Invoke callback</option>
                  <option value="playSound">Play sound</option>
                  <option value="gpio">GPIO output</option>
                  <option value="hardwareEvent">Hardware event</option>
                </select>
                <button
                  className="icon-btn"
                  title="Remove action"
                  onClick={() =>
                    update(index, { ...flow, actions: flow.actions.filter((_, i) => i !== ai) })
                  }
                >
                  <Trash2 size={11} />
                </button>
              </div>
              {action.type === 'navigate' && (
                <select
                  className="field small-field"
                  aria-label="Navigation destination"
                  value={JSON.stringify([action.screenId, action.frameId || null])}
                  onChange={(e) => {
                    const [pageId, frameId] = JSON.parse(e.target.value) as [string, string | null];
                    update(index, {
                      ...flow,
                      actions: flow.actions.map((item, i) =>
                        i === ai
                          ? { ...action, screenId: pageId, frameId: frameId || undefined }
                          : item,
                      ),
                    });
                  }}
                >
                  <option value="">Choose a frame</option>
                  {prototypeTargets(project).map((target) => (
                    <option
                      key={JSON.stringify([target.pageId, target.frameId || null])}
                      value={JSON.stringify([target.pageId, target.frameId || null])}
                    >
                      {target.name}
                    </option>
                  ))}
                </select>
              )}
              {(action.type === 'setVariable' || action.type === 'toggleVariable') && (
                <div className="flow-row">
                  <select
                    className="field small-field"
                    value={action.variable}
                    onChange={(e) =>
                      update(index, {
                        ...flow,
                        actions: flow.actions.map((item, i) =>
                          i === ai ? { ...action, variable: e.target.value } : item,
                        ),
                      })
                    }
                  >
                    {project.variables
                      .filter((variable) => variable.category !== 'token')
                      .map((variable) => (
                        <option key={variable.name}>{variable.name}</option>
                      ))}
                  </select>
                  {action.type === 'setVariable' && (
                    <ValueInput
                      type={project.variables.find((v) => v.name === action.variable)?.type}
                      value={action.value}
                      onChange={(value) =>
                        update(index, {
                          ...flow,
                          actions: flow.actions.map((item, i) =>
                            i === ai ? { ...action, value } : item,
                          ),
                        })
                      }
                    />
                  )}
                </div>
              )}
              {action.type === 'setVisibility' && (
                <div className="flow-row">
                  <select
                    className="field small-field"
                    value={action.elementId}
                    onChange={(e) =>
                      update(index, {
                        ...flow,
                        actions: flow.actions.map((item, i) =>
                          i === ai ? { ...action, elementId: e.target.value } : item,
                        ),
                      })
                    }
                  >
                    {project.screens
                      .find((screen) => screen.id === screenId)
                      ?.elements.map((target) => (
                        <option key={target.id} value={target.id}>
                          {target.name}
                        </option>
                      ))}
                  </select>
                  <select
                    className="field small-field"
                    value={String(action.visible)}
                    onChange={(e) =>
                      update(index, {
                        ...flow,
                        actions: flow.actions.map((item, i) =>
                          i === ai ? { ...action, visible: e.target.value === 'true' } : item,
                        ),
                      })
                    }
                  >
                    <option value="true">Show</option>
                    <option value="false">Hide</option>
                  </select>
                </div>
              )}
              {action.type === 'callback' && (
                <input
                  className="field small-field"
                  value={action.name}
                  aria-label="Callback name"
                  onChange={(e) =>
                    update(index, {
                      ...flow,
                      actions: flow.actions.map((item, i) =>
                        i === ai ? { ...action, name: e.target.value } : item,
                      ),
                    })
                  }
                />
              )}
              {action.type === 'playSound' && (
                <input
                  className="field small-field"
                  value={action.assetId}
                  aria-label="Sound asset id"
                  onChange={(e) =>
                    update(index, {
                      ...flow,
                      actions: flow.actions.map((item, i) =>
                        i === ai ? { ...action, assetId: e.target.value } : item,
                      ),
                    })
                  }
                />
              )}
              {action.type === 'gpio' && (
                <div className="flow-row">
                  <input
                    className="field small-field"
                    type="number"
                    min={0}
                    value={action.pin}
                    aria-label="GPIO pin"
                    onChange={(e) =>
                      update(index, {
                        ...flow,
                        actions: flow.actions.map((item, i) =>
                          i === ai ? { ...action, pin: Number(e.target.value) } : item,
                        ),
                      })
                    }
                  />
                  <select
                    className="field small-field"
                    value={String(action.value)}
                    onChange={(e) =>
                      update(index, {
                        ...flow,
                        actions: flow.actions.map((item, i) =>
                          i === ai ? { ...action, value: e.target.value === 'true' } : item,
                        ),
                      })
                    }
                  >
                    <option value="true">High</option>
                    <option value="false">Low</option>
                  </select>
                </div>
              )}
              {action.type === 'hardwareEvent' && (
                <input
                  className="field small-field"
                  value={action.name}
                  aria-label="Hardware event"
                  onChange={(e) =>
                    update(index, {
                      ...flow,
                      actions: flow.actions.map((item, i) =>
                        i === ai ? { ...action, name: e.target.value } : item,
                      ),
                    })
                  }
                />
              )}
            </div>
          ))}
          <div className="flow-buttons">
            <button
              className="pill-btn"
              onClick={() =>
                update(index, {
                  ...flow,
                  conditions: [
                    ...flow.conditions,
                    {
                      variable:
                        project.variables.find((variable) => variable.category !== 'token')?.name ||
                        '',
                      operator: 'gt',
                      value: 0,
                    },
                  ],
                })
              }
            >
              <Plus size={11} /> Condition
            </button>
            <button
              className="pill-btn"
              onClick={() =>
                update(index, {
                  ...flow,
                  actions: [...flow.actions, makeAction('navigate', project, screenId)],
                })
              }
            >
              <Plus size={11} /> Action
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}
