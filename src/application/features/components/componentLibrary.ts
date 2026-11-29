import { InteractionSchema, type Element, type Project } from '../../project/schema';
import { subtreeIds } from '../../project/layerTree';
import { componentFieldValue } from '../../project/componentProperty';

/** Store per-instance appearance edits as overrides while keeping placement on the instance. */
export function componentEditPatch(element: Element, patch: Partial<Element>): Partial<Element> {
  if (!element.componentId) return patch;
  const geometry: Partial<Element> = {},
    overrides = { ...element.overrides };
  for (const [key, value] of Object.entries(patch)) {
    if (['x', 'y', 'w', 'h', 'rotation', 'visible', 'name', 'frameRole'].includes(key))
      (geometry as Record<string, unknown>)[key] = value;
    else overrides[key] = value;
  }
  return { ...geometry, overrides };
}

/** Resolve instance appearance while preserving its document identity and placement. */
export function resolveComponentElement(project: Project, element: Element): Element {
  const definition = element.componentId
    ? project.components.find((item) => item.id === element.componentId)
    : undefined;
  if (!definition) return element;
  const ids = new Map<string, string>([[definition.element.id, element.id]]);
  for (const screen of project.screens)
    for (const child of screen.elements)
      if (child.componentInstanceId === element.id && child.componentSourceId)
        ids.set(child.componentSourceId, child.id);
  return {
    ...remapLayerReferences(
      { ...definition.element, ...(element.overrides as Partial<Element> | undefined) },
      ids,
    ),
    id: element.id,
    name: element.name,
    parentId: element.parentId,
    componentId: element.componentId,
    componentInstanceId: element.componentInstanceId,
    componentSourceId: element.componentSourceId,
    overrides: element.overrides,
    x: element.x,
    y: element.y,
    w: element.w,
    h: element.h,
    scaleX: element.scaleX,
    scaleY: element.scaleY,
    rotation: element.rotation,
    locked: element.locked,
    visible: element.visible,
  };
}

/** Bake the resolved appearance into the instance without changing its placement or children. */
export function detachComponent(project: Project, element: Element): Element {
  const resolved = resolveComponentElement(project, element);
  return { ...resolved, componentId: undefined, overrides: undefined };
}

/** Detach one instance, preserving its resolved appearance and removing its child links. */
export function detachComponentInstance(
  project: Project,
  screenId: string,
  rootId: string,
): Project {
  return {
    ...project,
    screens: project.screens.map((screen) =>
      screen.id !== screenId
        ? screen
        : {
            ...screen,
            elements: screen.elements.map((item) =>
              item.id === rootId && item.componentId
                ? detachComponent(project, item)
                : item.componentInstanceId === rootId
                  ? { ...item, componentInstanceId: undefined, componentSourceId: undefined }
                  : item,
            ),
          },
    ),
  };
}

/** Remove a definition while retaining independent instances and their linked child layers. */
export function removeComponent(project: Project, componentId: string): Project {
  const dependent = project.components.find(
    (component) =>
      component.id !== componentId &&
      (component.elements || []).some((element) => element.componentId === componentId),
  );
  if (dependent)
    throw new Error(
      `Remove the nested instance from ${dependent.name} before deleting this component.`,
    );
  let result = project;
  for (const screen of project.screens)
    for (const root of screen.elements.filter(
      (item) => item.componentId === componentId && !item.designOnly,
    ))
      result = detachComponentInstance(result, screen.id, root.id);
  return {
    ...result,
    components: result.components.filter((item) => item.id !== componentId),
    screens: result.screens.map((screen) => {
      const sourceRoots = new Set(
        screen.elements
          .filter((item) => item.designOnly && item.componentId === componentId)
          .map((item) => item.id),
      );
      const removed = subtreeIds(screen.elements, [...sourceRoots]);
      return {
        ...screen,
        elements: screen.elements.filter(
          (item) => !removed.has(item.id) && !sourceRoots.has(item.componentInstanceId || ''),
        ),
      };
    }),
  };
}

/** Rewrite references to layers copied as part of a component tree. */
export function remapLayerReferences(element: Element, ids: Map<string, string>): Element {
  const remap = (flows: NonNullable<Element['interactions']>) =>
    flows.map((flow) => ({
      ...flow,
      actions: flow.actions.map((action) =>
        action.type === 'setVisibility' && ids.has(action.elementId)
          ? { ...action, elementId: ids.get(action.elementId)! }
          : action,
      ),
    }));
  const parsed = InteractionSchema.array().safeParse(element.overrides?.interactions);
  return {
    ...element,
    interactions: element.interactions && remap(element.interactions),
    overrides: parsed.success
      ? { ...element.overrides, interactions: remap(parsed.data) }
      : element.overrides,
  };
}

function assertNestableLeaf(
  components: Project['components'],
  nested: Element,
  elements: Element[],
  forbidden?: string,
) {
  const definition = components.find((item) => item.id === nested.componentId);
  if (!definition) throw new Error(`Component definition for ${nested.name} is missing.`);
  if (definition.id === forbidden) throw new Error('A component cannot contain itself.');
  if (definition.elements?.length || elements.some((item) => item.parentId === nested.id))
    throw new Error(
      `Nested component ${nested.name} has child layers. Detach it first; nested multi-layer components are not supported yet.`,
    );
}

/** A reusable definition cannot safely retain document-local visibility targets. */
function validateComponentInteractionTargets(elements: Element[], allowed: Set<string>) {
  for (const element of elements)
    for (const flow of [
      ...(element.interactions || []),
      ...(() => {
        const parsed = InteractionSchema.array().safeParse(element.overrides?.interactions);
        return parsed.success ? parsed.data : [];
      })(),
    ])
      for (const action of flow.actions)
        if (action.type === 'setVisibility' && !allowed.has(action.elementId))
          throw new Error(
            `Interaction on ${element.name} targets a layer outside the component. Include that layer or move the interaction to the instance.`,
          );
}

/** Reconcile linked layer trees while retaining per-instance property edits. */
export function propagateComponentChildren(
  project: Project,
  componentId: string,
  sourceInstanceId: string,
  updatedChildren: Element[],
  makeId: () => string = () => crypto.randomUUID(),
): Project {
  const component = project.components.find((item) => item.id === componentId);
  if (!component) return project;
  const before = new Map((component.elements || []).map((item) => [item.id, item])),
    after = new Map(updatedChildren.map((item) => [item.id, item]));
  const protectedKeys = new Set([
    'id',
    'parentId',
    'componentId',
    'componentSourceId',
    'componentInstanceId',
    'designOnly',
    'overrides',
    'x',
    'y',
  ]);
  const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const mergeOverrides = (
    current: Element['overrides'],
    old: Element['overrides'],
    next: Element['overrides'],
  ) => {
    const result = { ...current };
    for (const key of new Set([...Object.keys(old || {}), ...Object.keys(next || {})])) {
      if (!equal(current?.[key], old?.[key])) continue;
      if (next && Object.hasOwn(next, key)) result[key] = next[key];
      else delete result[key];
    }
    return Object.keys(result).length ? result : undefined;
  };
  return {
    ...project,
    components: project.components.map((item) =>
      item.id === componentId ? { ...item, elements: updatedChildren } : item,
    ),
    screens: project.screens.map((screen) => {
      let elements = [...screen.elements];
      for (const root of screen.elements.filter(
        (item) => item.componentId === componentId && item.id !== sourceInstanceId,
      )) {
        const linked = elements.filter(
            (item) => item.componentInstanceId === root.id && item.componentSourceId,
          ),
          ids = new Map<string, string>([[component.element.id, root.id]]);
        for (const item of linked) ids.set(item.componentSourceId!, item.id);
        for (const source of updatedChildren) if (!ids.has(source.id)) ids.set(source.id, makeId());
        const referenced = new Set(
          elements.flatMap((item) =>
            (resolveComponentElement(project, item).interactions || []).flatMap((flow) =>
              flow.actions.flatMap((action) =>
                action.type === 'setVisibility' ? [action.elementId] : [],
              ),
            ),
          ),
        );
        const removed = new Set<string>(),
          detached = new Set<string>();
        for (const item of linked) {
          if (after.has(item.componentSourceId!)) continue;
          const old = before.get(item.componentSourceId!);
          const oldResolved = old ? remapLayerReferences(old, ids) : undefined;
          const modified =
            !oldResolved ||
            item.x !== root.x + oldResolved.x ||
            item.y !== root.y + oldResolved.y ||
            Object.keys(oldResolved).some(
              (key) =>
                !protectedKeys.has(key) &&
                !equal(
                  (item as unknown as Record<string, unknown>)[key],
                  (oldResolved as unknown as Record<string, unknown>)[key],
                ),
            );
          if (
            modified ||
            referenced.has(item.id) ||
            elements.some((child) => child.parentId === item.id && !child.componentSourceId)
          )
            detached.add(item.id);
          else removed.add(item.id);
        }
        elements = elements
          .filter((item) => !removed.has(item.id))
          .map((item) => {
            if (detached.has(item.id))
              return {
                ...item,
                componentSourceId: undefined,
                componentInstanceId: undefined,
                parentId: item.parentId && removed.has(item.parentId) ? root.id : item.parentId,
              };
            if (item.componentInstanceId !== root.id || !item.componentSourceId)
              return item.parentId && removed.has(item.parentId)
                ? { ...item, parentId: root.id }
                : item;
            const old = before.get(item.componentSourceId),
              next = after.get(item.componentSourceId);
            if (!old || !next)
              return item.parentId && removed.has(item.parentId)
                ? { ...item, parentId: root.id }
                : item;
            const oldResolved = remapLayerReferences(old, ids),
              nextResolved = remapLayerReferences(next, ids),
              patch: Record<string, unknown> = {};
            for (const key of new Set([...Object.keys(oldResolved), ...Object.keys(nextResolved)]))
              if (
                !protectedKeys.has(key) &&
                equal(
                  (item as unknown as Record<string, unknown>)[key],
                  (oldResolved as unknown as Record<string, unknown>)[key],
                )
              )
                patch[key] = (nextResolved as unknown as Record<string, unknown>)[key];
            if (item.componentId === oldResolved.componentId)
              patch.componentId = nextResolved.componentId;
            patch.overrides = mergeOverrides(
              item.overrides,
              oldResolved.overrides,
              nextResolved.overrides,
            );
            if (item.x === root.x + old.x) patch.x = root.x + next.x;
            if (item.y === root.y + old.y) patch.y = root.y + next.y;
            const oldParent =
              old.parentId === component.element.id ? root.id : ids.get(old.parentId || '');
            const nextParent =
              next.parentId === component.element.id ? root.id : ids.get(next.parentId || '');
            if (item.parentId === oldParent && nextParent) patch.parentId = nextParent;
            else if (item.parentId && removed.has(item.parentId)) patch.parentId = root.id;
            return { ...item, ...patch };
          });
        const additions = updatedChildren
          .filter((item) => !linked.some((existing) => existing.componentSourceId === item.id))
          .map((source) => ({
            ...remapLayerReferences(source, ids),
            id: ids.get(source.id)!,
            x: root.x + source.x,
            y: root.y + source.y,
            parentId:
              source.parentId === component.element.id
                ? root.id
                : ids.get(source.parentId || '') || root.id,
            componentId: source.componentId,
            componentSourceId: source.id,
            componentInstanceId: root.id,
            designOnly: root.designOnly,
            overrides: remapLayerReferences(source, ids).overrides,
          }));
        if (additions.length) {
          const index = elements.reduce(
            (last, item, i) =>
              item.id === root.id || item.componentInstanceId === root.id ? i : last,
            -1,
          );
          elements.splice(index + 1, 0, ...additions);
        }
      }
      return { ...screen, elements };
    }),
  };
}

/** Add an imported definition without changing components already used by a document. */
export function addImportedComponent(
  project: Project,
  component: Project['components'][number],
  makeId: () => string,
): Project {
  for (const child of component.elements || [])
    if (child.componentId)
      assertNestableLeaf(project.components, child, component.elements || [], component.id);
  if (!project.components.some((item) => item.id === component.id))
    return { ...project, components: [...project.components, component] };
  const id = makeId();
  if (project.components.some((item) => item.id === id))
    throw new Error('Could not create a unique component ID. Try importing again.');
  const usedNames = new Set(project.components.map((item) => item.name.toLowerCase()));
  let name = `${component.name} (imported)`,
    index = 2;
  while (usedNames.has(name.toLowerCase())) name = `${component.name} (imported ${index++})`;
  return {
    ...project,
    components: [
      ...project.components,
      { ...component, id, name, element: { ...component.element, name } },
    ],
  };
}

/** Update a component definition from an editable instance and reconcile its peers. */
export function updateComponentFromInstance(
  project: Project,
  screenId: string,
  elementId: string,
  makeId: () => string,
): Project {
  const screen = project.screens.find((page) => page.id === screenId),
    instance = screen?.elements.find((item) => item.id === elementId);
  if (!screen || !instance?.componentId) throw new Error('Select a component instance.');
  const base = project.components.find((item) => item.id === instance.componentId);
  if (!base) throw new Error('The component definition is missing.');
  const element = resolveComponentElement(project, instance),
    descendantIds = subtreeIds(screen.elements, [element.id]);
  descendantIds.delete(element.id);
  const children = screen.elements.filter((item) => descendantIds.has(item.id));
  const screenIds = new Set(screen.elements.map((item) => item.id));
  for (const item of [element, ...children])
    for (const flow of item.interactions || [])
      for (const action of flow.actions)
        if (action.type === 'setVisibility' && !screenIds.has(action.elementId))
          throw new Error(
            `Interaction on ${item.name} targets a missing layer. Repair it before updating the component.`,
          );
  validateComponentInteractionTargets(
    [element, ...children],
    new Set([element.id, ...descendantIds]),
  );
  const dependent = project.components.find(
    (item) =>
      item.id !== base.id && (item.elements || []).some((child) => child.componentId === base.id),
  );
  if (dependent && children.length)
    throw new Error(
      `Remove the nested instance from ${dependent.name} before adding child layers to this component.`,
    );
  for (const child of children)
    if (child.componentId) assertNestableLeaf(project.components, child, children, base.id);
  const ids = new Map<string, string>([[element.id, base.element.id]]);
  for (const child of children) ids.set(child.id, child.componentSourceId || makeId());
  const source = {
    ...remapLayerReferences(
      { ...base.element, ...(element.overrides as Partial<Element> | undefined) },
      ids,
    ),
    id: base.element.id,
    name: base.name,
    x: 0,
    y: 0,
    componentId: undefined,
    overrides: undefined,
  };
  const updated = children.map((item) => ({
    ...remapLayerReferences(item, ids),
    id: ids.get(item.id)!,
    x: item.x - element.x,
    y: item.y - element.y,
    parentId: ids.get(item.parentId || '') || source.id,
    componentId: item.componentId,
    componentSourceId: undefined,
    componentInstanceId: undefined,
    designOnly: undefined,
    overrides: item.componentId ? remapLayerReferences(item, ids).overrides : undefined,
  }));
  const properties = Object.fromEntries(
    Object.entries(base.properties).map(([name, property]) => {
      if (!property.target) return [name, property];
      const target = [source, ...updated].find((item) => item.id === property.target!.elementId);
      if (!target)
        throw new Error(`Remove the exposed property ${name} before deleting its target layer.`);
      const effective = target.componentId ? resolveComponentElement(project, target) : target;
      if (
        ['text', 'fontSize'].includes(property.target.field) &&
        effective.type !== 'text' &&
        effective.type !== 'button'
      )
        throw new Error(`The exposed property ${name} no longer targets a text layer.`);
      if (
        property.target.field === 'strokeWidth' &&
        !['rect', 'circle', 'line', 'path', 'polygon'].includes(effective.type)
      )
        throw new Error(`The exposed property ${name} no longer targets a supported stroke.`);
      if (
        ['arcStartAngle', 'arcEndAngle', 'arcLineWidth'].includes(property.target.field) &&
        effective.type !== 'arc'
      )
        throw new Error(`The exposed property ${name} no longer targets an arc.`);
      if (property.target.field === 'pressedFill' && effective.type !== 'button')
        throw new Error(`The exposed property ${name} no longer targets a button.`);
      if (
        ['onFill', 'knobFill', 'activeKnobFill'].includes(property.target.field) &&
        effective.type !== 'switch'
      )
        throw new Error(`The exposed property ${name} no longer targets a switch.`);
      if (property.target.field.startsWith('carousel') && effective.type !== 'carousel')
        throw new Error(`The exposed property ${name} no longer targets a wheel selector.`);
      if (property.target.field === 'fill' && effective.fillGradient)
        throw new Error(
          `Remove the exposed property ${name} before adding a gradient to its target.`,
        );
      const token = effective.fillVariable
        ? project.variables.find(
            (variable) =>
              variable.name === effective.fillVariable &&
              variable.category === 'token' &&
              variable.tokenType === 'color',
          )
        : undefined;
      const value =
        property.target.field === 'fill' && typeof token?.value === 'string'
          ? token.value
          : componentFieldValue(effective, property.target.field);
      return [name, { ...property, default: value }];
    }),
  );
  const withDefinition = {
    ...project,
    screens: project.screens.map((page) =>
      page.id !== screen.id
        ? page
        : {
            ...page,
            elements: page.elements.map((item) =>
              descendantIds.has(item.id)
                ? { ...item, componentSourceId: ids.get(item.id), componentInstanceId: element.id }
                : item,
            ),
          },
    ),
    components: project.components.map((component) =>
      component.id === base.id ? { ...component, element: source, properties } : component,
    ),
  };
  return propagateComponentChildren(withDefinition, base.id, element.id, updated, makeId);
}

/** Build an editable definition from selected layers, retaining the selected groups' hierarchy. */
export function createComponentFromSelection(
  elements: Element[],
  selectedIds: string[],
  name: string,
  makeId: () => string,
  components: Project['components'] = [],
): Project['components'][number] {
  const selected = new Set(selectedIds);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of elements)
      if (item.parentId && selected.has(item.parentId) && !selected.has(item.id)) {
        selected.add(item.id);
        changed = true;
      }
  }
  const members = elements.filter((item) => selected.has(item.id));
  if (!members.length) throw new Error('Select at least one layer.');
  validateComponentInteractionTargets(members, new Set(members.map((item) => item.id)));
  for (const member of members)
    if (member.componentId) assertNestableLeaf(components, member, members);
  const x = Math.min(...members.map((item) => item.x)),
    y = Math.min(...members.map((item) => item.y)),
    right = Math.max(...members.map((item) => item.x + item.w)),
    bottom = Math.max(...members.map((item) => item.y + item.h));
  const id = makeId();
  if (members.length === 1 && !members[0].componentId) {
    const item = members[0],
      rootId = makeId();
    return {
      id,
      name,
      element: {
        ...remapLayerReferences(item, new Map([[item.id, rootId]])),
        id: rootId,
        name,
        x: 0,
        y: 0,
        parentId: undefined,
        componentId: undefined,
        componentSourceId: undefined,
        componentInstanceId: undefined,
        designOnly: undefined,
        overrides: undefined,
      },
      properties: {},
    };
  }
  const root: Element = {
    id: makeId(),
    name,
    type: 'group',
    x: 0,
    y: 0,
    w: right - x,
    h: bottom - y,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    strokeWidth: 0,
    fill: '#00000000',
    stroke: '#00000000',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
  };
  const ids = new Map(members.map((item) => [item.id, makeId()]));
  const children = members.map((item) => ({
    ...remapLayerReferences(item, ids),
    id: ids.get(item.id)!,
    x: item.x - x,
    y: item.y - y,
    parentId: item.parentId && ids.has(item.parentId) ? ids.get(item.parentId) : root.id,
    componentId: item.componentId,
    componentSourceId: undefined,
    componentInstanceId: undefined,
    designOnly: undefined,
    overrides: item.componentId ? remapLayerReferences(item, ids).overrides : undefined,
  }));
  return { id, name, element: root, elements: children, properties: {} };
}

export function instantiateComponent(
  component: Project['components'][number],
  x: number,
  y: number,
  makeId: () => string,
  name: string,
): Element[] {
  const rootId = makeId();
  const ids = new Map((component.elements || []).map((item) => [item.id, makeId()]));
  ids.set(component.element.id, rootId);
  const root: Element = {
    ...remapLayerReferences(component.element, ids),
    id: rootId,
    name,
    x,
    y,
    parentId: undefined,
    componentId: component.id,
    designOnly: undefined,
    overrides: {},
  };
  const children = (component.elements || []).map((item) => ({
    ...remapLayerReferences(item, ids),
    id: ids.get(item.id)!,
    x: x + item.x,
    y: y + item.y,
    parentId:
      item.parentId === component.element.id ? root.id : ids.get(item.parentId || '') || root.id,
    componentId: item.componentId,
    componentSourceId: item.id,
    componentInstanceId: root.id,
    designOnly: undefined,
    overrides: remapLayerReferences(item, ids).overrides,
  }));
  return [root, ...children];
}
