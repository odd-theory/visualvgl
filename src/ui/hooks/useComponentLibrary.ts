'use client';
import { useRef } from 'react';
import { reparentToFrames } from '@/application/project/layerTree';
import { useEditor } from '@/application/state/store';
import { ComponentSchema, type Element, type Project } from '@/application/project/schema';
import {
  addImportedComponent,
  createComponentFromSelection,
  instantiateComponent,
  resolveComponentElement,
  updateComponentFromInstance,
} from '@/application/features/components/componentLibrary';
import { useAppDialog } from '../components/dialogs/AppDialog';
import { downloadText } from '../utils/download';
const uid = () => crypto.randomUUID();

/** Coordinates component library actions with the editor and app dialogs. */
export function useComponentLibrary() {
  const state = useEditor(),
    dialog = useAppDialog();
  const { project, screenId, selected, selectedIds, zoom } = state;
  const screen = project.screens.find((page) => page.id === screenId) || project.screens[0];
  const rawElement = screen?.elements.find((item) => item.id === selected);
  const element = rawElement ? resolveComponentElement(project, rawElement) : undefined;
  const componentFileRef = useRef<HTMLInputElement>(null);
  const saveSelectedComponent = async () => {
    if (!element || !screen) return;
    const name = await dialog.prompt({
      title: 'Save component',
      message: 'The selected layers will be available in the Components library.',
      confirmLabel: 'Save component',
      initialValue: selectedIds.length > 1 ? 'Custom component' : element.name,
    });
    if (!name?.trim()) return;
    try {
      const component = createComponentFromSelection(
        screen.elements,
        selectedIds,
        name.trim(),
        uid,
        project.components,
      );
      state.mutate((p) => ({ ...p, components: [...p.components, component] }));
    } catch (error) {
      void dialog.notice({ title: 'Could not save component', message: String(error) });
    }
  };
  const updateComponentFromSelection = () => {
    if (!element?.componentId) return;
    try {
      state.mutate((p) => updateComponentFromInstance(p, screenId, element.id, uid));
    } catch (error) {
      void dialog.notice({
        title: 'Could not update component',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const addComponentInstance = (component: Project['components'][number]) => {
    const instanceNumber =
      (screen?.elements.filter((e) => e.componentId === component.id).length || 0) + 1;
    let anchor = screen?.elements.find((item) => item.id === selected);
    while (anchor && !anchor.frameShape && anchor.parentId)
      anchor = screen?.elements.find((item) => item.id === anchor?.parentId);
    const frame = anchor?.frameShape ? anchor : undefined;
    const x = Math.round(
        (frame?.x ?? 0) + ((frame?.w ?? project.display.width) - component.element.w) / 2,
      ),
      y = Math.round(
        (frame?.y ?? 0) + ((frame?.h ?? project.display.height) - component.element.h) / 2,
      ),
      elements = instantiateComponent(component, x, y, uid, `${component.name} ${instanceNumber}`);
    if (frame) elements[0] = { ...elements[0], parentId: frame.id };
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((s) =>
        s.id === screenId
          ? {
              ...s,
              elements: frame
                ? [...s.elements, ...elements]
                : reparentToFrames([...s.elements, ...elements], [elements[0].id]),
            }
          : s,
      ),
    }));
    state.select(elements[0].id);
  };
  const placeComponentSource = (component: Project['components'][number]) => {
    const existing = screen?.elements.find(
      (item) => item.designOnly && item.componentId === component.id,
    );
    if (existing) {
      state.select(existing.id);
      state.setPan({
        x: -(existing.x + existing.w / 2 - project.display.width / 2) * zoom,
        y: -(existing.y + existing.h / 2 - project.display.height / 2) * zoom,
      });
      return;
    }
    const x = project.display.width + 80,
      y = Math.max(0, (project.display.height - component.element.h) / 2),
      items = instantiateComponent(component, x, y, uid, `${component.name} · source`).map(
        (item) => ({ ...item, designOnly: true }),
      );
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId ? { ...page, elements: [...page.elements, ...items] } : page,
      ),
    }));
    state.select(items[0].id);
    state.setPan({ x: -(x + component.element.w / 2 - project.display.width / 2) * zoom, y: 0 });
  };
  const importComponent = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const component = ComponentSchema.parse(JSON.parse(String(reader.result)));
        state.mutate((p) => addImportedComponent(p, component, uid));
      } catch (error) {
        void dialog.notice({
          title: 'Invalid component file',
          message:
            error instanceof Error
              ? error.message
              : 'This file is not a valid VisuaLGVL component.',
        });
      }
    };
    reader.readAsText(file);
  };
  const exportComponent = (component: {
    id: string;
    name: string;
    element: Element;
    elements?: Element[];
    properties?: Record<string, unknown>;
  }) =>
    downloadText(
      `${component.name.toLowerCase().replaceAll(' ', '-')}.vglcomponent.json`,
      JSON.stringify(component, null, 2),
      'application/json',
    );

  return {
    state,
    dialog,
    project,
    screenId,
    selected,
    element,
    componentFileRef,
    saveSelectedComponent,
    updateComponentFromSelection,
    addComponentInstance,
    placeComponentSource,
    importComponent,
    exportComponent,
  };
}
