import { InteractionSchema, type Element } from '../../project/schema';
import { selectionRoots, subtreeIds } from '../../project/layerTree';
import { remapLayerReferences } from '../components/componentLibrary';

export type LayerClipboard = { elements: Element[]; roots: string[]; sourceScreenId?: string };

/** Capture selected roots and all descendants without retaining live document references. */
export function captureLayers(
  elements: Element[],
  selectedIds: string[],
  sourceScreenId?: string,
): LayerClipboard | null {
  const roots = selectionRoots(elements, selectedIds).map((element) => element.id);
  if (!roots.length) return null;
  const ids = subtreeIds(elements, roots);
  return {
    elements: elements
      .filter((element) => ids.has(element.id))
      .map((element) => structuredClone(element)),
    roots,
    sourceScreenId,
  };
}

/** Clone a captured layer tree and remap its internal identity and behavior references. */
export function cloneLayers(
  clipboard: LayerClipboard,
  offset: number,
  makeId: () => string,
  destinationScreenId?: string,
) {
  const ids = new Map(clipboard.elements.map((item) => [item.id, makeId()]));
  const remapNavigation = (interactions: Element['interactions']) =>
    interactions?.map((flow) => ({
      ...flow,
      actions: flow.actions.map((action) =>
        action.type === 'navigate' &&
        action.frameId &&
        clipboard.sourceScreenId &&
        action.screenId === clipboard.sourceScreenId &&
        ids.has(action.frameId)
          ? {
              ...action,
              screenId: destinationScreenId ?? action.screenId,
              frameId: ids.get(action.frameId)!,
            }
          : action,
      ),
    }));
  const elements = clipboard.elements.map((item) => {
    const mapped = remapLayerReferences(item, ids);
    const overrideInteractions = InteractionSchema.array().safeParse(item.overrides?.interactions);
    const overrides = overrideInteractions.success
      ? {
          ...item.overrides,
          interactions: remapNavigation(
            remapLayerReferences({ ...item, interactions: overrideInteractions.data }, ids)
              .interactions,
          ),
        }
      : item.overrides;
    return {
      ...mapped,
      interactions: remapNavigation(mapped.interactions),
      overrides,
      id: ids.get(item.id)!,
      name: `${item.name} copy`,
      x: item.x + offset,
      y: item.y + offset,
      parentId: item.parentId ? ids.get(item.parentId) : undefined,
      componentInstanceId: item.componentInstanceId ? ids.get(item.componentInstanceId) : undefined,
      componentSourceId:
        item.componentInstanceId && !ids.has(item.componentInstanceId)
          ? undefined
          : item.componentSourceId,
    };
  });
  return { elements, roots: clipboard.roots.map((id) => ids.get(id)!).filter(Boolean) };
}
