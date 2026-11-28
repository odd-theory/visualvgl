import { useCallback, useRef } from 'react';
import { useEditor } from '../state/store';
import { deleteLayers } from '../project/layerTree';
import { captureLayers, cloneLayers, type LayerClipboard } from '../features/canvas/layerClipboard';

/** Editor clipboard and deletion commands; mutations remain one undoable transaction. */
export function useLayerClipboard() {
  const state = useEditor();
  const { project, screenId, selectedIds } = state;
  const screen = project.screens.find((page) => page.id === screenId);
  const clipboardRef = useRef<LayerClipboard | null>(null);
  const copySelection = useCallback(() => {
    if (!screen) return false;
    const captured = captureLayers(screen.elements, selectedIds, screenId);
    if (!captured) return false;
    clipboardRef.current = captured;
    return true;
  }, [screen, selectedIds, screenId]);
  const pasteClipboard = useCallback(
    (offset = 16) => {
      if (!clipboardRef.current || !screen) return;
      const copy = cloneLayers(clipboardRef.current, offset, () => crypto.randomUUID(), screenId);
      state.mutate((project) => ({
        ...project,
        screens: project.screens.map((page) =>
          page.id === screenId ? { ...page, elements: [...page.elements, ...copy.elements] } : page,
        ),
      }));
      state.selectMany(copy.roots);
    },
    [screen, screenId, state],
  );
  const deleteSelection = useCallback(() => {
    if (!screen || !selectedIds.length) return;
    state.mutate((project) => ({
      ...project,
      screens: project.screens.map((page) =>
        page.id === screenId
          ? { ...page, elements: deleteLayers(page.elements, selectedIds) }
          : page,
      ),
    }));
    state.select(null);
  }, [screen, selectedIds, screenId, state]);
  return { clipboardRef, copySelection, pasteClipboard, deleteSelection };
}
