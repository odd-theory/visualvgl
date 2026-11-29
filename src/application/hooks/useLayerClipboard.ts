import { useCallback, useRef } from 'react';
import { useEditor } from '../state/store';
import { deleteLayers, reparentToFrames } from '../project/layerTree';
import { findLayerDeletionReferences } from '../features/canvas/layerReferences';
import { captureLayers, cloneLayers, type LayerClipboard } from '../features/canvas/layerClipboard';

/** Editor clipboard and deletion commands; mutations remain one undoable transaction. */
export function useLayerClipboard(confirmDeletion: (references: string[]) => Promise<boolean>) {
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
      const clipboard = clipboardRef.current;
      state.mutate((project) => ({
        ...project,
        screens: project.screens.map((page) =>
          page.id === screenId
            ? (() => {
                const spatialRoots: string[] = [];
                const elements = copy.elements.map((item) => {
                  const rootIndex = copy.roots.indexOf(item.id);
                  if (rootIndex < 0 || item.frameShape) return item;
                  const source = clipboard.elements.find(
                    (layer) => layer.id === clipboard.roots[rootIndex],
                  );
                  if (
                    clipboard.sourceScreenId === screenId &&
                    source?.parentId &&
                    page.elements.some((layer) => layer.id === source.parentId)
                  )
                    return { ...item, parentId: source.parentId };
                  spatialRoots.push(item.id);
                  return item;
                });
                return {
                  ...page,
                  elements: reparentToFrames([...page.elements, ...elements], spatialRoots),
                };
              })()
            : page,
        ),
      }));
      state.selectMany(copy.roots);
    },
    [screen, screenId, state],
  );
  const deleteSelection = useCallback(async () => {
    if (!screen || !selectedIds.length) return;
    const ids = [...selectedIds];
    const snapshot = useEditor.getState().project;
    const references = findLayerDeletionReferences(snapshot, screenId, ids);
    if (references.length && !(await confirmDeletion(references))) return;
    if (useEditor.getState().project !== snapshot) return;
    state.mutate((current) => ({
      ...current,
      screens: current.screens.map((page) =>
        page.id === screenId ? { ...page, elements: deleteLayers(page.elements, ids) } : page,
      ),
    }));
    state.select(null);
  }, [screen, selectedIds, screenId, state, confirmDeletion]);
  return { clipboardRef, copySelection, pasteClipboard, deleteSelection };
}
