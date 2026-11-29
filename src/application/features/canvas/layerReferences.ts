import type { Element, Project } from '../../project/schema';
import { subtreeIds } from '../../project/layerTree';
import { resolveComponentElement } from '../components/componentLibrary';

/** Find external references that will become invalid if a layer subtree is deleted. */
export function findLayerDeletionReferences(
  project: Project,
  screenId: string,
  selectedIds: string[],
): string[] {
  const target = project.screens.find((screen) => screen.id === screenId);
  if (!target) return [];
  const removed = subtreeIds(target.elements, selectedIds);
  const references: string[] = [];
  if (
    project.startScreenId === screenId &&
    project.startFrameId &&
    removed.has(project.startFrameId)
  )
    references.push('Project starting frame');
  const scan = (element: Element, location: string, sameScreen: boolean) => {
    for (const flow of element.interactions || []) {
      for (const action of flow.actions) {
        if (
          (sameScreen && action.type === 'setVisibility' && removed.has(action.elementId)) ||
          (action.type === 'navigate' &&
            action.screenId === screenId &&
            !!action.frameId &&
            removed.has(action.frameId))
        )
          references.push(`${location} / ${element.name}`);
      }
    }
  };
  for (const screen of project.screens)
    for (const element of screen.elements) {
      if (screen.id === screenId && removed.has(element.id)) continue;
      scan(resolveComponentElement(project, element), screen.name, screen.id === screenId);
    }
  for (const component of project.components)
    for (const element of [component.element, ...(component.elements || [])])
      scan(element, `Component ${component.name}`, false);
  return [...new Set(references)];
}
