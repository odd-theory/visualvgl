'use client';
import { useEffect, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { Element, Project } from '@/application/project/schema';
import {
  componentPropertyTargets,
  exposeComponentProperty,
  readComponentProperty,
  resetComponentProperty,
  setComponentProperty,
  type ExposedField,
} from '@/application/features/components/componentProperties';
import { useEditor } from '@/application/state/store';
import { ColorField } from '../controls/ColorField';
import { NumberScrub } from '../controls/NumberScrub';
import { useAppDialog } from '../dialogs/AppDialog';

export function ComponentProperties({
  project,
  screenId,
  root,
}: {
  project: Project;
  screenId: string;
  root: Element;
}) {
  const state = useEditor();
  const dialog = useAppDialog();
  const component = project.components.find((item) => item.id === root.componentId);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [targetId, setTargetId] = useState('');
  const [field, setField] = useState<ExposedField>('fill');
  useEffect(() => {
    setAdding(false);
    setName('');
    setTargetId('');
    setField('fill');
  }, [root.id]);
  if (!component) return null;
  const targets = componentPropertyTargets(component);
  const target = targets.find((item) => item.id === targetId) || targets[0];
  const properties = Object.entries(component.properties).filter(([, property]) => property.target);
  const setValue = (propertyName: string, value: string | number | boolean) => {
    try {
      state.mutate((current) =>
        setComponentProperty(current, screenId, root.id, propertyName, value),
      );
    } catch (error) {
      void dialog.notice({
        title: 'Cannot update property',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };
  return (
    <div className="inspector-section">
      <div className="inspector-heading">
        Component properties{' '}
        <button
          className="icon-btn"
          aria-label="Expose component property"
          onClick={() => setAdding(!adding)}
        >
          +
        </button>
      </div>
      {properties.length === 0 && (
        <p className="field-label">Expose a layer property for each instance to edit.</p>
      )}
      {properties.map(([propertyName, property]) => {
        const value = readComponentProperty(project, screenId, root.id, propertyName);
        return (
          <div key={propertyName} style={{ marginBottom: 8 }}>
            <div className="inspector-heading">
              <span>{propertyName}</span>
              <div>
                <button
                  className="icon-btn"
                  aria-label={`Reset property ${propertyName}`}
                  onClick={() => {
                    try {
                      state.mutate((current) =>
                        resetComponentProperty(current, screenId, root.id, propertyName),
                      );
                    } catch (error) {
                      void dialog.notice({
                        title: 'Cannot reset property',
                        message: error instanceof Error ? error.message : String(error),
                      });
                    }
                  }}
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  className="icon-btn"
                  aria-label={`Remove property ${propertyName}`}
                  onClick={() =>
                    state.mutate((current) => ({
                      ...current,
                      components: current.components.map((item) => {
                        if (item.id !== component.id) return item;
                        const properties = { ...item.properties };
                        delete properties[propertyName];
                        return { ...item, properties };
                      }),
                    }))
                  }
                >
                  ×
                </button>
              </div>
            </div>
            {value === undefined ? (
              <span className="field-label">Target layer is missing.</span>
            ) : property.type === 'boolean' ? (
              <label className="variable-check">
                <input
                  type="checkbox"
                  checked={value === true}
                  onChange={(event) => setValue(propertyName, event.target.checked)}
                />{' '}
                Visible
              </label>
            ) : property.type === 'number' && typeof value === 'number' ? (
              <NumberScrub
                label="Opacity"
                value={value}
                min={0}
                max={1}
                step={0.01}
                onChange={(next) => setValue(propertyName, next)}
                onScrubStart={state.beginTransaction}
                onScrubEnd={state.commitTransaction}
                onScrubCancel={state.cancelTransaction}
              />
            ) : property.type === 'color' && typeof value === 'string' ? (
              <ColorField value={value} onChange={(next) => setValue(propertyName, next)} />
            ) : (
              <input
                className="field"
                aria-label={propertyName}
                value={String(value)}
                onChange={(event) => setValue(propertyName, event.target.value)}
              />
            )}
          </div>
        );
      })}
      {adding && (
        <div>
          <label className="field-label">Property name</label>
          <input
            className="field"
            aria-label="Property name"
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
          <label className="field-label">Layer</label>
          <select
            className="field"
            aria-label="Property layer"
            value={target.id}
            onChange={(event) => {
              setTargetId(event.target.value);
              setField('fill');
            }}
          >
            {targets.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
          <label className="field-label">Property</label>
          <select
            className="field"
            aria-label="Property field"
            value={field}
            onChange={(event) => setField(event.target.value as ExposedField)}
          >
            <option value="fill">Fill</option>
            <option value="stroke">Stroke</option>
            <option value="opacity">Opacity</option>
            <option value="visible">Visibility</option>
            {(target.type === 'text' || target.type === 'button') && (
              <option value="text">Text</option>
            )}
          </select>
          <button
            className="pill-btn"
            style={{ marginTop: 8 }}
            onClick={() => {
              try {
                state.mutate((current) =>
                  exposeComponentProperty(current, component.id, name, target.id, field),
                );
                setName('');
                setAdding(false);
              } catch (error) {
                void dialog.notice({
                  title: 'Cannot expose property',
                  message: error instanceof Error ? error.message : String(error),
                });
              }
            }}
          >
            Expose property
          </button>
        </div>
      )}
    </div>
  );
}
