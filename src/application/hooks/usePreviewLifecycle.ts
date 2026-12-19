import { useEffect, useRef } from 'react';
import { useEditor } from '../state/store';
import { findPrototypeTarget, frameBehaviorMembers } from '../features/prototype/targets';
import { resolveComponentElement } from '../features/components/componentLibrary';
import { dispatchPreviewInteraction } from '../features/simulation/previewDispatch';

/** Run screen-loaded flows once per preview screen entry. */
export function usePreviewLifecycle() {
  const { project, screenId, preview, previewFrameId } = useEditor();
  const previous = useRef<string | null>(null);
  useEffect(() => {
    if (!preview) {
      previous.current = null;
      return;
    }
    const key = JSON.stringify([screenId, previewFrameId]);
    if (previous.current === key) return;
    previous.current = key;
    const target = findPrototypeTarget(project, screenId, previewFrameId || undefined);
    if (!target) return;
    for (const element of frameBehaviorMembers(project, target)) {
      if (
        resolveComponentElement(project, element).interactions?.some(
          (flow) => flow.trigger === 'screenLoaded',
        )
      )
        dispatchPreviewInteraction(project, screenId, element.id, 'screenLoaded');
    }
  }, [project, screenId, preview, previewFrameId]);
  useEffect(() => {
    if (!preview) return;
    const target = findPrototypeTarget(project, screenId, previewFrameId || undefined);
    if (!target) return;
    const timers: ReturnType<typeof setInterval>[] = [];
    for (const element of frameBehaviorMembers(project, target)) {
      const flows = resolveComponentElement(project, element).interactions || [];
      for (const flow of flows)
        if (flow.trigger === 'timer')
          timers.push(
            setInterval(() => {
              const current = useEditor.getState();
              if (
                current.preview &&
                current.screenId === screenId &&
                current.previewFrameId === previewFrameId
              )
                dispatchPreviewInteraction(current.project, screenId, element.id, 'timer', flow.id);
            }, flow.intervalMs ?? 1000),
          );
    }
    return () => timers.forEach(clearInterval);
  }, [project, screenId, preview, previewFrameId]);
}
