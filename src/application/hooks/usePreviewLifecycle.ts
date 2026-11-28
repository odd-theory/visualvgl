import { useEffect, useRef } from 'react';
import { useEditor } from '../state/store';
import { findPrototypeTarget, frameMembers } from '../features/prototype/targets';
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
    for (const element of frameMembers(project, target)) {
      if (
        resolveComponentElement(project, element).interactions?.some(
          (flow) => flow.trigger === 'screenLoaded',
        )
      )
        dispatchPreviewInteraction(project, screenId, element.id, 'screenLoaded');
    }
  }, [project, screenId, preview, previewFrameId]);
}
