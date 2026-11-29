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
import {
  applyComponentVariant,
  removeComponentProperty,
  saveComponentVariant,
} from '@/application/features/components/componentVariants';
import { useEditor } from '@/application/state/store';
import { ColorField } from '../controls/ColorField';
import { NumberScrub } from '../controls/NumberScrub';
import { useAppDialog } from '../dialogs/AppDialog';

const numericLabels: Partial<Record<ExposedField, string>> = {
  opacity: 'Opacity',
  fontSize: 'Font size',
  strokeWidth: 'Stroke width',
  arcStartAngle: 'Start angle',
  arcEndAngle: 'End angle',
  arcLineWidth: 'Arc width',
  carouselItemSpacing: 'Item spacing',
  carouselScaleFalloff: 'Scale falloff',
  carouselOpacityFalloff: 'Opacity falloff',
};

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
  const [variantName, setVariantName] = useState('');
  const [variantId, setVariantId] = useState('');
  useEffect(() => {
    setAdding(false);
    setName('');
    setTargetId('');
    setField('fill');
    setVariantName('');
    setVariantId('');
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
                  onClick={async () => {
                    const snapshot = useEditor.getState().project;
                    const used = component.variants?.some((variant) =>
                      Object.hasOwn(variant.values, propertyName),
                    );
                    if (
                      used &&
                      !(await dialog.confirm({
                        title: `Remove ${propertyName}?`,
                        message:
                          'This also removes its value from saved variants. Existing instance values are retained.',
                        confirmLabel: 'Remove property',
                        danger: true,
                      }))
                    )
                      return;
                    if (useEditor.getState().project !== snapshot) return;
                    state.mutate((current) =>
                      removeComponentProperty(current, component.id, propertyName),
                    );
                  }}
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
                label={numericLabels[property.target!.field] ?? propertyName}
                value={value}
                min={
                  property.target?.field === 'fontSize' ||
                  property.target?.field === 'arcLineWidth' ||
                  property.target?.field === 'carouselItemSpacing'
                    ? 0.01
                    : 0
                }
                max={
                  ['opacity', 'carouselScaleFalloff', 'carouselOpacityFalloff'].includes(
                    property.target!.field,
                  )
                    ? 1
                    : property.target?.field === 'arcStartAngle' ||
                        property.target?.field === 'arcEndAngle'
                      ? 360
                      : property.target?.field === 'carouselItemSpacing'
                        ? 32767
                        : 8192
                }
                step={
                  ['opacity', 'carouselScaleFalloff', 'carouselOpacityFalloff'].includes(
                    property.target!.field,
                  )
                    ? 0.01
                    : 1
                }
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
            {['rect', 'circle', 'line', 'path', 'polygon'].includes(target.type) && (
              <option value="strokeWidth">Stroke width</option>
            )}
            {(target.type === 'text' || target.type === 'button') && (
              <>
                <option value="text">Text</option>
                <option value="fontSize">Font size</option>
              </>
            )}
            {target.type === 'arc' && (
              <>
                <option value="arcStartAngle">Arc start angle</option>
                <option value="arcEndAngle">Arc end angle</option>
                <option value="arcLineWidth">Arc width</option>
              </>
            )}
            {target.type === 'button' && <option value="pressedFill">Pressed fill</option>}
            {target.type === 'switch' && (
              <>
                <option value="onFill">On fill</option>
                <option value="knobFill">Knob fill</option>
                <option value="activeKnobFill">Active knob fill</option>
              </>
            )}
            {target.type === 'carousel' && (
              <>
                <option value="carouselItemSpacing">Item spacing</option>
                <option value="carouselScaleFalloff">Scale falloff</option>
                <option value="carouselOpacityFalloff">Opacity falloff</option>
                <option value="carouselSelectedColor">Selected item color</option>
                <option value="carouselTextColor">Other item color</option>
              </>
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
      {properties.length > 0 && (
        <div style={{ marginTop: 12 }}>
          <div className="inspector-heading">Design variants</div>
          <p className="field-label">Save and apply exposed values to this instance.</p>
          <input
            className="field"
            aria-label="Variant name"
            placeholder="Variant name"
            value={variantName}
            onChange={(event) => setVariantName(event.target.value)}
          />
          <button
            className="pill-btn"
            style={{ marginTop: 6 }}
            onClick={() => {
              try {
                state.mutate((current) =>
                  saveComponentVariant(
                    current,
                    screenId,
                    root.id,
                    variantName,
                    crypto.randomUUID(),
                  ),
                );
                setVariantName('');
              } catch (error) {
                void dialog.notice({
                  title: 'Cannot save variant',
                  message: error instanceof Error ? error.message : String(error),
                });
              }
            }}
          >
            Save current as variant
          </button>
          {!!component.variants?.length && (
            <>
              <select
                className="field"
                aria-label="Design variant"
                style={{ marginTop: 8 }}
                value={variantId}
                onChange={(event) => setVariantId(event.target.value)}
              >
                <option value="">Choose a variant</option>
                {component.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.name}
                  </option>
                ))}
              </select>
              <div className="field-row" style={{ marginTop: 6 }}>
                <button
                  className="pill-btn"
                  disabled={!variantId}
                  onClick={() => {
                    try {
                      state.mutate((current) =>
                        applyComponentVariant(current, screenId, root.id, variantId),
                      );
                    } catch (error) {
                      void dialog.notice({
                        title: 'Cannot apply variant',
                        message: error instanceof Error ? error.message : String(error),
                      });
                    }
                  }}
                >
                  Apply variant
                </button>
                <button
                  className="pill-btn"
                  disabled={!variantId}
                  onClick={() => {
                    state.mutate((current) => ({
                      ...current,
                      components: current.components.map((item) =>
                        item.id === component.id
                          ? {
                              ...item,
                              variants: item.variants?.filter(
                                (variant) => variant.id !== variantId,
                              ),
                            }
                          : item,
                      ),
                    }));
                    setVariantId('');
                  }}
                >
                  Delete variant
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
