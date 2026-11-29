import type { ComponentDefinition, Element, Project } from '../../project/schema';
import { resolveComponentElement } from './componentLibrary';
import {
  componentFieldValue,
  validComponentNumber,
  type ComponentField,
} from '../../project/componentProperty';

export type ExposedField = ComponentField;
const propertyTypes = {
  text: 'string',
  fill: 'color',
  stroke: 'color',
  opacity: 'number',
  visible: 'boolean',
  fontSize: 'number',
  strokeWidth: 'number',
  arcStartAngle: 'number',
  arcEndAngle: 'number',
  arcLineWidth: 'number',
  pressedFill: 'color',
  onFill: 'color',
  knobFill: 'color',
  activeKnobFill: 'color',
  carouselItemSpacing: 'number',
  carouselScaleFalloff: 'number',
  carouselOpacityFalloff: 'number',
  carouselSelectedColor: 'color',
  carouselTextColor: 'color',
} as const;
function effectiveFill(project: Project, element: Element): string {
  const token = element.fillVariable
    ? project.variables.find(
        (variable) =>
          variable.name === element.fillVariable &&
          variable.category === 'token' &&
          variable.tokenType === 'color',
      )
    : undefined;
  return typeof token?.value === 'string' ? token.value : element.fill;
}

export function componentPropertyTargets(component: ComponentDefinition): Element[] {
  return [component.element, ...(component.elements || [])];
}

export function exposeComponentProperty(
  project: Project,
  componentId: string,
  name: string,
  targetId: string,
  field: ExposedField,
): Project {
  const component = project.components.find((item) => item.id === componentId);
  const source =
    component && componentPropertyTargets(component).find((item) => item.id === targetId);
  const trimmed = name.trim();
  if (!component || !source || !trimmed)
    throw new Error('Choose a layer, field and property name.');
  const target = source.componentId ? resolveComponentElement(project, source) : source;
  if (Object.keys(component.properties).some((key) => key.toLowerCase() === trimmed.toLowerCase()))
    throw new Error('A property with that name already exists.');
  if (
    Object.values(component.properties).some(
      (property) => property.target?.elementId === targetId && property.target.field === field,
    )
  )
    throw new Error('This layer property is already exposed.');
  if (field === 'text' && target.type !== 'text' && target.type !== 'button')
    throw new Error('Text can only be exposed on a label or button.');
  if (field === 'fontSize' && target.type !== 'text' && target.type !== 'button')
    throw new Error('Font size can only be exposed on a label or button.');
  if (
    field === 'strokeWidth' &&
    !['rect', 'circle', 'line', 'path', 'polygon'].includes(target.type)
  )
    throw new Error('Stroke width is not supported for this layer.');
  if (['arcStartAngle', 'arcEndAngle', 'arcLineWidth'].includes(field) && target.type !== 'arc')
    throw new Error('Arc geometry can only be exposed on an arc.');
  if (field === 'pressedFill' && target.type !== 'button')
    throw new Error('Pressed fill can only be exposed on a button.');
  if (['onFill', 'knobFill', 'activeKnobFill'].includes(field) && target.type !== 'switch')
    throw new Error('Switch colors can only be exposed on a switch.');
  if (field.startsWith('carousel') && target.type !== 'carousel')
    throw new Error('Wheel properties can only be exposed on a wheel selector.');
  if (field === 'fill' && target.fillGradient)
    throw new Error('Remove the gradient before exposing a solid fill color.');
  if (
    propertyTypes[field] === 'number' &&
    !validComponentNumber(field, componentFieldValue(target, field))
  )
    throw new Error('Set a valid numeric value before exposing it.');
  return {
    ...project,
    components: project.components.map((item) =>
      item.id !== componentId
        ? item
        : {
            ...item,
            properties: {
              ...item.properties,
              [trimmed]: {
                type: propertyTypes[field],
                default:
                  field === 'fill'
                    ? effectiveFill(project, target)
                    : componentFieldValue(target, field),
                target: { elementId: targetId, field },
              },
            },
          },
    ),
  };
}

export function readComponentProperty(
  project: Project,
  screenId: string,
  rootId: string,
  name: string,
): string | number | boolean | undefined {
  const screen = project.screens.find((item) => item.id === screenId);
  const root = screen?.elements.find((item) => item.id === rootId);
  const component = project.components.find((item) => item.id === root?.componentId);
  const target = component?.properties[name]?.target;
  if (!screen || !root || !component || !target) return undefined;
  const element =
    target.elementId === component.element.id
      ? resolveComponentElement(project, root)
      : screen.elements.find(
          (item) =>
            item.componentInstanceId === root.id && item.componentSourceId === target.elementId,
        );
  if (!element) return undefined;
  const resolved = resolveComponentElement(project, element);
  return target.field === 'fill'
    ? effectiveFill(project, resolved)
    : componentFieldValue(resolved, target.field);
}

export function setComponentProperty(
  project: Project,
  screenId: string,
  rootId: string,
  name: string,
  value: string | number | boolean,
): Project {
  const screen = project.screens.find((item) => item.id === screenId);
  const root = screen?.elements.find((item) => item.id === rootId);
  const component = project.components.find((item) => item.id === root?.componentId);
  const property = component?.properties[name];
  const target = property?.target;
  if (!screen || !root || !component || !target)
    throw new Error('The component property or its target is missing.');
  if (
    (property.type === 'number' && !validComponentNumber(target.field, value)) ||
    (property.type === 'boolean' && typeof value !== 'boolean') ||
    ((property.type === 'string' || property.type === 'color') && typeof value !== 'string')
  )
    throw new Error('The property value is invalid.');
  const isRoot = target.elementId === component.element.id;
  const item = isRoot
    ? root
    : screen.elements.find(
        (element) =>
          element.componentInstanceId === root.id && element.componentSourceId === target.elementId,
      );
  if (!item) throw new Error('The component property target layer is missing from this instance.');
  if (target.field === 'fill' && resolveComponentElement(project, item).fillGradient)
    throw new Error('Remove the instance gradient before setting its exposed solid fill.');
  const patch: Partial<Element> =
    (isRoot || item.componentId) && target.field !== 'visible'
      ? {
          overrides: {
            ...item.overrides,
            [target.field]: value,
            ...(target.field === 'fill' ? { fillVariable: '' } : {}),
          },
        }
      : { [target.field]: value, ...(target.field === 'fill' ? { fillVariable: undefined } : {}) };
  return {
    ...project,
    screens: project.screens.map((page) =>
      page.id !== screenId
        ? page
        : {
            ...page,
            elements: page.elements.map((element) =>
              element.id === item.id ? { ...element, ...patch } : element,
            ),
          },
    ),
  };
}

/** Restore one exposed field to the current definition, so future updates can propagate. */
export function resetComponentProperty(
  project: Project,
  screenId: string,
  rootId: string,
  name: string,
): Project {
  const screen = project.screens.find((item) => item.id === screenId);
  const root = screen?.elements.find((item) => item.id === rootId);
  const component = project.components.find((item) => item.id === root?.componentId);
  const target = component?.properties[name]?.target;
  if (!screen || !root || !component || !target)
    throw new Error('The component property or its target is missing.');
  const definition = componentPropertyTargets(component).find(
    (item) => item.id === target.elementId,
  );
  const isRoot = target.elementId === component.element.id;
  const instance = isRoot
    ? root
    : screen.elements.find(
        (item) =>
          item.componentInstanceId === root.id && item.componentSourceId === target.elementId,
      );
  if (!definition || !instance)
    throw new Error('The component property target layer is missing from this instance.');
  let patch: Partial<Element>;
  if ((isRoot || instance.componentId) && target.field !== 'visible') {
    const overrides = { ...instance.overrides };
    if (!isRoot && Object.hasOwn(definition.overrides || {}, target.field))
      overrides[target.field] = definition.overrides![target.field];
    else delete overrides[target.field];
    if (target.field === 'fill') {
      if (!isRoot && Object.hasOwn(definition.overrides || {}, 'fillVariable'))
        overrides.fillVariable = definition.overrides!.fillVariable;
      else delete overrides.fillVariable;
    }
    patch = { overrides };
  } else {
    patch = {
      [target.field]: definition[target.field],
      ...(target.field === 'fill' ? { fillVariable: definition.fillVariable } : {}),
    };
  }
  return {
    ...project,
    screens: project.screens.map((page) =>
      page.id !== screenId
        ? page
        : {
            ...page,
            elements: page.elements.map((item) =>
              item.id === instance.id ? { ...item, ...patch } : item,
            ),
          },
    ),
  };
}
