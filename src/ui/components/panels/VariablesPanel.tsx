'use client';
import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { useEditor } from '@/application/state/store';
import { useAppDialog } from '../dialogs/AppDialog';
import { ColorField } from '../controls/ColorField';
import { Project, Variable } from '@/application/project/schema';
import { rewriteProjectVariable } from '@/application/features/variables/variableReferences';

export function VariablesPanel({ project }: { project: Project }) {
  const state = useEditor();
  const dialog = useAppDialog();
  const [section, setSection] = useState<'runtime' | 'design'>('runtime');
  const add = () =>
    state.mutate((current) => {
      let index = 1,
        name = section === 'design' ? 'color1' : 'value1';
      while (current.variables.some((variable) => variable.name === name)) {
        index++;
        name = `${section === 'design' ? 'color' : 'value'}${index}`;
      }
      const variable: Variable =
        section === 'design'
          ? { name, type: 'string', value: '#b5ec64', category: 'token', tokenType: 'color' }
          : { name, type: 'integer', value: 0, category: 'data', min: 0, max: 100 };
      return { ...current, variables: [...current.variables, variable] };
    });
  const rename = (from: string, to: string) => {
    state.mutate((current) => rewriteProjectVariable(current, from, to));
    state.resetRuntime();
  };
  const remove = async (name: string) => {
    if (
      !(await dialog.confirm({
        title: `Delete ${name}?`,
        message:
          'Bindings will be cleared throughout the project. Interactions with a condition using this variable will be removed; actions that update it will also be removed.',
        confirmLabel: 'Delete variable',
        danger: true,
      }))
    )
      return;
    state.mutate((current) => rewriteProjectVariable(current, name));
    state.resetRuntime();
  };
  return (
    <section className="variables-panel">
      <div className="variables-heading">
        <span>Variables</span>
        <button
          className="icon-btn"
          title={section === 'design' ? 'Add color token' : 'Add runtime variable'}
          aria-label={section === 'design' ? 'Add color token' : 'Add runtime variable'}
          onClick={add}
        >
          <Plus size={12} />
        </button>
      </div>
      <div className="variable-tabs" role="tablist" aria-label="Variable category">
        <button
          role="tab"
          aria-selected={section === 'runtime'}
          className={section === 'runtime' ? 'active' : ''}
          onClick={() => setSection('runtime')}
        >
          Data & state
        </button>
        <button
          role="tab"
          aria-selected={section === 'design'}
          className={section === 'design' ? 'active' : ''}
          onClick={() => setSection('design')}
        >
          Design tokens
        </button>
      </div>
      <p className="variable-explainer">
        {section === 'design'
          ? 'Shared design values used by element properties.'
          : 'Values read or changed while your interface runs.'}
      </p>
      {(section === 'design' ? (['token'] as const) : (['data', 'state'] as const)).map(
        (category) => {
          const variables = project.variables.filter(
            (variable) => (variable.category || 'data') === category,
          );
          return (
            <div className="variable-category" key={category}>
              <div className="variable-category-title">
                {category === 'data'
                  ? 'Runtime data'
                  : category === 'state'
                    ? 'UI state'
                    : 'Design tokens'}{' '}
                · {variables.length}
              </div>
              {variables.length ? (
                variables.map((variable) => (
                  <VariableRow
                    key={variable.name}
                    variable={variable}
                    variables={project.variables}
                    onRename={rename}
                    onDelete={() => remove(variable.name)}
                  />
                ))
              ) : (
                <div className="variable-empty">
                  {category === 'token'
                    ? 'No design tokens yet. Use + to create a color token.'
                    : category === 'state'
                      ? 'No UI state variables.'
                      : 'No runtime data variables. Use + to add one.'}
                </div>
              )}
            </div>
          );
        },
      )}
    </section>
  );
}

function VariableRow({
  variable,
  variables,
  onRename,
  onDelete,
}: {
  variable: Variable;
  variables: Variable[];
  onRename: (from: string, to: string) => void;
  onDelete: () => void;
}) {
  const [name, setName] = useState(variable.name);
  const [optionsDraft, setOptionsDraft] = useState((variable.options || []).join(', '));
  useEffect(() => setName(variable.name), [variable.name]);
  useEffect(
    () => setOptionsDraft((variable.options || []).join(', ')),
    [variable.name, variable.options],
  );
  const state = useEditor();
  const update = (patch: Partial<Variable>) =>
    state.mutate((project) => ({
      ...project,
      variables: project.variables.map((item) =>
        item.name === variable.name ? { ...item, ...patch } : item,
      ),
    }));
  const dialog = useAppDialog();
  const commitName = () => {
    const next = name.trim();
    if (!next || next === variable.name) {
      setName(variable.name);
      return;
    }
    if (variables.some((item) => item.name === next)) {
      void dialog.notice({
        title: 'Name already in use',
        message: 'Choose a different variable name.',
      });
      setName(variable.name);
      return;
    }
    onRename(variable.name, next);
  };
  const changeType = (type: Variable['type']) => {
    const value =
      type === 'boolean'
        ? typeof variable.value === 'boolean'
          ? variable.value
          : Boolean(variable.value)
        : type === 'integer' || type === 'float'
          ? typeof variable.value === 'number'
            ? variable.value
            : Number(variable.value) || 0
          : String(variable.value);
    update({
      type,
      value,
      ...(type === 'integer' || type === 'float' ? {} : { min: undefined, max: undefined }),
      ...(type === 'enum' ? { options: variable.options || [] } : { options: undefined }),
    });
    state.resetRuntime();
  };
  return (
    <details className="variable-row">
      <summary>
        <span className="variable-name">{variable.name}</span>
        <span className="variable-type">{variable.type}</span>
        <span className="variable-value">{String(variable.value)}</span>
      </summary>
      <div className="variable-fields">
        <label className="field-label">Category</label>
        <select
          className="field"
          value={variable.category || 'data'}
          onChange={(event) => {
            const category = event.target.value as Variable['category'];
            update({
              category,
              ...(category === 'token'
                ? {
                    tokenType: 'color' as const,
                    type: 'string' as const,
                    value:
                      typeof variable.value === 'string' && variable.value.startsWith('#')
                        ? variable.value
                        : '#95ca4c',
                  }
                : {}),
            });
          }}
        >
          <option value="data">Runtime data</option>
          <option value="state">UI state</option>
          <option value="token">Design token</option>
        </select>
        {variable.category === 'token' && (
          <>
            <label className="field-label" style={{ marginTop: 7 }}>
              Token type
            </label>
            <select
              className="field"
              value={variable.tokenType || 'color'}
              onChange={(event) => {
                const tokenType = event.target.value as Variable['tokenType'];
                update({
                  tokenType,
                  type: tokenType === 'number' ? 'float' : 'string',
                  value:
                    tokenType === 'color'
                      ? '#95ca4c'
                      : tokenType === 'font'
                        ? 'Montserrat'
                        : tokenType === 'number'
                          ? 0
                          : '',
                });
              }}
            >
              <option value="color">Color</option>
              <option value="font">Font family</option>
              <option value="number">Number</option>
              <option value="string">String</option>
            </select>
          </>
        )}
        <label className="field-label" style={{ marginTop: 7 }}>
          Name
        </label>
        <input
          className="field"
          value={name}
          onChange={(event) => setName(event.target.value)}
          onBlur={commitName}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
        />
        <div className="field-row">
          <div className="field-wrap">
            <label className="field-label">Type</label>
            <select
              className="field"
              disabled={variable.category === 'token'}
              value={variable.type}
              onChange={(event) => changeType(event.target.value as Variable['type'])}
            >
              <option value="boolean">Boolean</option>
              <option value="integer">Integer</option>
              <option value="float">Float</option>
              <option value="string">String</option>
              <option value="enum">Enum</option>
            </select>
          </div>
          <div className="field-wrap">
            <label className="field-label">Default value</label>
            {variable.type === 'boolean' ? (
              <label className="variable-check">
                <input
                  type="checkbox"
                  checked={Boolean(variable.value)}
                  onChange={(event) => update({ value: event.target.checked })}
                />{' '}
                {variable.value ? 'True' : 'False'}
              </label>
            ) : variable.type === 'enum' && (variable.options || []).length > 0 ? (
              <select
                className="field"
                value={String(variable.value)}
                onChange={(event) => update({ value: event.target.value })}
              >
                {variable.options!.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
            ) : variable.category === 'token' && variable.tokenType === 'color' ? (
              <ColorField value={String(variable.value)} onChange={(value) => update({ value })} />
            ) : (
              <input
                className="field"
                type={variable.type === 'integer' || variable.type === 'float' ? 'number' : 'text'}
                step={variable.type === 'integer' ? 1 : 'any'}
                value={String(variable.value)}
                onChange={(event) =>
                  update({
                    value:
                      variable.type === 'integer'
                        ? Math.round(Number(event.target.value))
                        : variable.type === 'float'
                          ? Number(event.target.value)
                          : event.target.value,
                  })
                }
              />
            )}
          </div>
        </div>
        {variable.type === 'enum' && (
          <>
            <label className="field-label">Enum options (comma-separated)</label>
            <input
              className="field"
              value={optionsDraft}
              onChange={(event) => setOptionsDraft(event.target.value)}
              onBlur={() => {
                const options = optionsDraft
                  .split(',')
                  .map((option) => option.trim())
                  .filter(Boolean);
                setOptionsDraft(options.join(', '));
                update({
                  options,
                  value: options.includes(String(variable.value))
                    ? variable.value
                    : options[0] || '',
                });
              }}
            />
          </>
        )}
        {(variable.type === 'integer' || variable.type === 'float') && (
          <div className="field-row">
            <div className="field-wrap">
              <label className="field-label">Minimum</label>
              <input
                className="field"
                type="number"
                value={variable.min ?? ''}
                onChange={(event) =>
                  update({
                    min: event.target.value === '' ? undefined : Number(event.target.value),
                  })
                }
              />
            </div>
            <div className="field-wrap">
              <label className="field-label">Maximum</label>
              <input
                className="field"
                type="number"
                value={variable.max ?? ''}
                onChange={(event) =>
                  update({
                    max: event.target.value === '' ? undefined : Number(event.target.value),
                  })
                }
              />
            </div>
          </div>
        )}
        <button className="variable-delete" onClick={onDelete}>
          <Trash2 size={12} /> Delete variable
        </button>
      </div>
    </details>
  );
}
