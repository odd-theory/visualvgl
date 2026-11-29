import type { Element } from './schema';

/** Flatten the layer hierarchy in back-to-front sibling order. */
export function layersInRenderOrder(elements: Element[]): Element[] {
  const children = new Map<string | undefined, Element[]>();
  for (const element of elements) {
    const siblings = children.get(element.parentId) || [];
    siblings.push(element);
    children.set(element.parentId, siblings);
  }
  const ordered: Element[] = [];
  const visit = (parentId: string | undefined) => {
    for (const element of children.get(parentId) || []) {
      ordered.push(element);
      visit(element.id);
    }
  };
  visit(undefined);
  return ordered;
}

/** Align selected roots and translate their document-coordinate descendants with them. */
export function alignLayers(
  elements: Element[],
  ids: readonly string[],
  axis: 'x' | 'y',
  edge: 'start' | 'center' | 'end',
): Element[] {
  const roots = selectionRoots(elements, ids);
  if (roots.length < 2) return elements;
  const size = (item: Element) => (axis === 'x' ? item.w : item.h);
  const start = Math.min(...roots.map((item) => item[axis]));
  const end = Math.max(...roots.map((item) => item[axis] + size(item)));
  const changes = new Map<string, number>();
  for (const root of roots) {
    const target =
      edge === 'start'
        ? start
        : edge === 'end'
          ? end - size(root)
          : Math.round((start + end - size(root)) / 2);
    for (const id of subtreeIds(elements, [root.id])) changes.set(id, target - root[axis]);
  }
  return elements.map((item) =>
    changes.has(item.id) ? { ...item, [axis]: item[axis] + changes.get(item.id)! } : item,
  );
}

/** Return selected roots in document order, excluding children of selected groups. */
export function selectionRoots(elements: Element[], ids: readonly string[]): Element[] {
  const selected = new Set(ids),
    byId = new Map(elements.map((item) => [item.id, item]));
  return elements.filter((item) => {
    if (!selected.has(item.id)) return false;
    let parent = item.parentId;
    while (parent) {
      if (selected.has(parent)) return false;
      parent = byId.get(parent)?.parentId;
    }
    return true;
  });
}
export function subtreeIds(elements: Element[], roots: readonly string[]): Set<string> {
  const ids = new Set(roots);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of elements)
      if (item.parentId && ids.has(item.parentId) && !ids.has(item.id)) {
        ids.add(item.id);
        changed = true;
      }
  }
  return ids;
}
export function deleteLayers(elements: Element[], ids: readonly string[]): Element[] {
  const removed = subtreeIds(elements, ids);
  return elements.filter((item) => !removed.has(item.id));
}
export function groupLayers(
  elements: Element[],
  ids: readonly string[],
  id: string,
): { elements: Element[]; group: Element } {
  const roots = selectionRoots(elements, ids);
  if (roots.length < 2) throw new Error('Select at least two separate layers.');
  if (roots.some((item) => item.parentId !== roots[0].parentId))
    throw new Error('Select layers in the same group before grouping them.');
  if (roots.some((item) => !!item.designOnly !== !!roots[0].designOnly))
    throw new Error('Select either design sources or display layers, not both.');
  const all = subtreeIds(
      elements,
      roots.map((item) => item.id),
    ),
    members = elements.filter((item) => all.has(item.id)),
    x = Math.min(...members.map((item) => item.x)),
    y = Math.min(...members.map((item) => item.y)),
    right = Math.max(...members.map((item) => item.x + item.w)),
    bottom = Math.max(...members.map((item) => item.y + item.h));
  const group: Element = {
    id,
    name: `Group ${roots.length}`,
    type: 'group',
    parentId: roots[0].parentId,
    x,
    y,
    w: right - x,
    h: bottom - y,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    fill: '#00000000',
    stroke: '#00000000',
    strokeWidth: 0,
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
    designOnly: roots[0].designOnly,
  };
  const rootIds = new Set(roots.map((item) => item.id)),
    at = elements.findIndex((item) => rootIds.has(item.id)),
    next = elements.map((item) => (rootIds.has(item.id) ? { ...item, parentId: id } : item));
  next.splice(at, 0, group);
  return { elements: next, group };
}
export function ungroupLayer(
  elements: Element[],
  id: string,
  resolve: (element: Element) => Element = (element) => element,
): { elements: Element[]; selectedIds: string[] } {
  const group = elements.find((item) => item.id === id);
  if (!group || group.type !== 'group') throw new Error('Select a group to ungroup.');
  if (group.frameShape)
    throw new Error('A frame cannot be ungrouped. Move its layers out instead.');
  if (group.componentId || group.componentInstanceId || group.componentSourceId)
    throw new Error('Detach the component instance before ungrouping this layer.');
  if (group.interactions?.length)
    throw new Error('Remove or move the group interactions before ungrouping this layer.');
  if (
    elements.some((item) =>
      resolve(item).interactions?.some((flow) =>
        flow.actions.some((action) => action.type === 'setVisibility' && action.elementId === id),
      ),
    )
  )
    throw new Error(
      'This group is a visibility target. Update its interactions before ungrouping.',
    );
  const children = elements.filter((item) => item.parentId === id);
  if (group.opacity !== 1 && children.some((item) => item.componentId))
    throw new Error('Detach component children before ungrouping a partially opaque group.');
  return {
    elements: elements
      .filter((item) => item.id !== id)
      .map((item) =>
        item.parentId === id
          ? {
              ...item,
              parentId: group.parentId,
              opacity: item.opacity * group.opacity,
              visible: item.visible && group.visible,
              locked: item.locked || group.locked,
            }
          : item,
      ),
    selectedIds: children.map((item) => item.id),
  };
}

/** Reparent moved root layers to the topmost containing frame without changing canvas coordinates. */
export function reparentToFrames(elements: Element[], ids: readonly string[]): Element[] {
  const roots = selectionRoots(elements, ids),
    byId = new Map(elements.map((item) => [item.id, item])),
    changes = new Map<string, string | undefined>();
  for (const item of roots) {
    const parent = item.parentId ? byId.get(item.parentId) : undefined;
    if (parent && !parent.frameShape) continue;
    const descendants = subtreeIds(elements, [item.id]);
    const cx = item.x + item.w / 2,
      cy = item.y + item.h / 2;
    const frame = [...elements].reverse().find((candidate) => {
      if (
        !candidate.frameShape ||
        !candidate.visible ||
        candidate.locked ||
        descendants.has(candidate.id)
      )
        return false;
      const angle = (-candidate.rotation * Math.PI) / 180,
        dx = cx - (candidate.x + candidate.w / 2),
        dy = cy - (candidate.y + candidate.h / 2),
        x = dx * Math.cos(angle) - dy * Math.sin(angle),
        y = dx * Math.sin(angle) + dy * Math.cos(angle);
      if (candidate.frameShape === 'circular' && candidate.w === candidate.h)
        return x * x + y * y <= (candidate.w / 2) ** 2;
      return Math.abs(x) <= candidate.w / 2 && Math.abs(y) <= candidate.h / 2;
    });
    const next = frame?.id;
    if (next !== item.parentId) changes.set(item.id, next);
  }
  return changes.size
    ? elements.map((item) =>
        changes.has(item.id) ? { ...item, parentId: changes.get(item.id) } : item,
      )
    : elements;
}

/** Move a layer and its descendants within its own sibling stack. */
export function reorderLayer(
  elements: Element[],
  id: string,
  placement: 'front' | 'back',
): Element[] {
  const layer = elements.find((item) => item.id === id);
  if (!layer) return elements;
  const siblings = elements.filter((item) => item.parentId === layer.parentId && item.id !== id);
  if (!siblings.length) return elements;
  const moving = subtreeIds(elements, [id]),
    block = elements.filter((item) => moving.has(item.id)),
    rest = elements.filter((item) => !moving.has(item.id));
  const anchor = placement === 'back' ? siblings[0] : siblings[siblings.length - 1],
    anchorIds = subtreeIds(rest, [anchor.id]);
  const indices = rest
    .map((item, index) => (anchorIds.has(item.id) ? index : -1))
    .filter((index) => index >= 0);
  const position = placement === 'back' ? Math.min(...indices) : Math.max(...indices) + 1;
  return [...rest.slice(0, position), ...block, ...rest.slice(position)];
}
