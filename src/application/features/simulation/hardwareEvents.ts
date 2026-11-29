import type { Project } from '../../project/schema';
import { findPrototypeTarget, frameBehaviorMembers } from '../prototype/targets';
import { resolveComponentElement } from '../components/componentLibrary';
import { dispatchPreviewInteraction } from './previewDispatch';

/** Deliver an external input to matching flows on the currently simulated screen. */
export function dispatchPreviewHardwareEvent(
  project: Project,
  screenId: string,
  frameId: string | null,
  name: string,
): number {
  const target = findPrototypeTarget(project, screenId, frameId || undefined);
  if (!target) return 0;
  let count = 0;
  for (const element of frameBehaviorMembers(project, target)) {
    for (const flow of resolveComponentElement(project, element).interactions || []) {
      if (flow.trigger !== 'hardwareEvent' || (flow.eventName ?? 'button_a') !== name) continue;
      dispatchPreviewInteraction(project, screenId, element.id, 'hardwareEvent', flow.id);
      count++;
    }
  }
  return count;
}
