import type { Element, Project } from '../../project/schema';
import { resolveComponentElement } from '../components/componentLibrary';

/** Match flattened SVG layer opacity to resolved component ancestors. */
export function createOpacityResolver(
  project: Project,
  screenId: string,
): (element: Element) => number {
  const screen = project.screens.find((item) => item.id === screenId);
  const byId = new Map(screen?.elements.map((item) => [item.id, item]) || []);
  const resolved = new Map<string, Element>();
  const resolve = (element: Element) => {
    const cached = resolved.get(element.id);
    if (cached) return cached;
    const result = resolveComponentElement(project, element);
    resolved.set(element.id, result);
    return result;
  };
  return (element) => {
    let opacity = resolve(element).opacity;
    let parentId = element.parentId;
    const seen = new Set([element.id]);
    while (parentId && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = byId.get(parentId);
      if (!parent) break;
      opacity *= resolve(parent).opacity;
      parentId = parent.parentId;
    }
    return opacity;
  };
}
