import type { Project } from '../../project/schema';
import { readComponentProperty, setComponentProperty } from './componentProperties';

/** Capture a design-time variant from an instance's exposed property values. */
export function saveComponentVariant(
  project: Project,
  screenId: string,
  rootId: string,
  name: string,
  id: string,
): Project {
  const root = project.screens
    .find((screen) => screen.id === screenId)
    ?.elements.find((item) => item.id === rootId);
  const component = project.components.find((item) => item.id === root?.componentId);
  const trimmed = name.trim();
  if (!component || !trimmed || !id)
    throw new Error('Select a component instance and enter a variant name.');
  if (
    (component.variants || []).some(
      (variant) => variant.id === id || variant.name.toLowerCase() === trimmed.toLowerCase(),
    )
  )
    throw new Error('A variant with that name already exists.');
  const names = Object.entries(component.properties)
    .filter(([, property]) => property.target)
    .map(([key]) => key);
  if (!names.length) throw new Error('Expose at least one property before saving a variant.');
  const values: Record<string, string | number | boolean> = Object.create(null);
  for (const propertyName of names) {
    const value = readComponentProperty(project, screenId, rootId, propertyName);
    if (value === undefined) throw new Error(`The target for ${propertyName} is missing.`);
    values[propertyName] = value;
  }
  Object.entries(values).reduce(
    (candidate, [propertyName, value]) =>
      setComponentProperty(candidate, screenId, rootId, propertyName, value),
    project,
  );
  return {
    ...project,
    components: project.components.map((item) =>
      item.id === component.id
        ? { ...item, variants: [...(item.variants || []), { id, name: trimmed, values }] }
        : item,
    ),
  };
}

/** Apply a snapshot atomically; values remain ordinary instance overrides. */
export function applyComponentVariant(
  project: Project,
  screenId: string,
  rootId: string,
  variantId: string,
): Project {
  const root = project.screens
    .find((screen) => screen.id === screenId)
    ?.elements.find((item) => item.id === rootId);
  const component = project.components.find((item) => item.id === root?.componentId);
  const variant = component?.variants?.find((item) => item.id === variantId);
  if (!variant) throw new Error('The component variant is missing.');
  return Object.entries(variant.values).reduce(
    (next, [name, value]) => setComponentProperty(next, screenId, rootId, name, value),
    project,
  );
}

/** Removing an exposed property removes only that value from saved variants. */
export function removeComponentProperty(
  project: Project,
  componentId: string,
  name: string,
): Project {
  return {
    ...project,
    components: project.components.map((component) => {
      if (component.id !== componentId) return component;
      const properties = { ...component.properties };
      delete properties[name];
      return {
        ...component,
        properties,
        variants: component.variants?.map((variant) => {
          const values = { ...variant.values };
          delete values[name];
          return { ...variant, values };
        }),
      };
    }),
  };
}
