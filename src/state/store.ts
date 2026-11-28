'use client';
import { create } from 'zustand';
import {
  Element,
  Project,
  starterProject,
  Variable,
  isDeviceScreen,
} from '../domain/document/model';
import { widgetDefaultSize } from '../features/widgets/widgetRegistry';
import { reorderLayer, reparentToFrames } from '../domain/document/documentTree';
import { normalizeRuntimeValue } from '../features/simulation/runtimeValues';

type EditorState = {
  project: Project;
  screenId: string;
  selected: string | null;
  selectedIds: string[];
  preview: boolean;
  previewFrameId: string | null;
  zoom: number;
  pan: { x: number; y: number };
  runtimeVariables: Record<string, Variable['value']>;
  runtimeVisibility: Record<string, boolean>;
  runtimeDiagnostics: string[];
  dirty: boolean;
  undoStack: Project[];
  redoStack: Project[];
  transactionBase: Project | null;
  setProject: (project: Project) => void;
  mutate: (fn: (project: Project) => Project) => void;
  select: (id: string | null) => void;
  selectMany: (ids: string[]) => void;
  toggleSelection: (id: string) => void;
  beginTransaction: () => void;
  commitTransaction: () => void;
  cancelTransaction: () => void;
  addElement: (type: Element['type']) => void;
  updateElement: (id: string, patch: Partial<Element>) => void;
  updateElements: (patches: { id: string; patch: Partial<Element> }[]) => void;
  addScreen: (kind?: 'screen' | 'workspace') => void;
  renameScreen: (id: string, name: string) => void;
  moveScreen: (id: string, index: number) => void;
  setScreen: (id: string) => void;
  setPreviewTarget: (pageId: string, frameId?: string) => void;
  reportRuntimeDiagnostics: (messages: string[]) => void;
  setPreview: (enabled: boolean) => void;
  setZoom: (zoom: number) => void;
  setPan: (pan: { x: number; y: number }) => void;
  setVariable: (name: string, value: Variable['value']) => void;
  setRuntimeVisibility: (screenId: string, id: string, visible: boolean) => void;
  resetRuntime: () => void;
  moveLayer: (id: string, placement: 'front' | 'back') => void;
  undo: () => void;
  redo: () => void;
};

const updateActiveScreen = (
  project: Project,
  screenId: string,
  fn: (elements: Element[]) => Element[],
) => ({
  ...project,
  screens: project.screens.map((screen) =>
    screen.id === screenId ? { ...screen, elements: fn(screen.elements) } : screen,
  ),
});
const refreshGroupBounds = (elements: Element[]) => {
  const leaves = (id: string): Element[] =>
    elements.flatMap((element) =>
      element.parentId === id ? (element.type === 'group' ? leaves(element.id) : [element]) : [],
    );
  return elements.map((element) => {
    if (element.type !== 'group' || element.frameShape) return element;
    const children = leaves(element.id);
    if (!children.length) return element;
    const x = Math.min(...children.map((child) => child.x)),
      y = Math.min(...children.map((child) => child.y)),
      right = Math.max(...children.map((child) => child.x + child.w)),
      bottom = Math.max(...children.map((child) => child.y + child.h));
    return { ...element, x, y, w: right - x, h: bottom - y };
  });
};

export const useEditor = create<EditorState>((set, get) => ({
  project: starterProject,
  screenId: 'screen-1',
  selected: null,
  selectedIds: [],
  preview: false,
  previewFrameId: null,
  zoom: 0.78,
  pan: { x: 0, y: 0 },
  runtimeVariables: Object.fromEntries(
    starterProject.variables.map((variable) => [variable.name, variable.value]),
  ),
  runtimeVisibility: {},
  runtimeDiagnostics: [],
  dirty: false,
  undoStack: [],
  redoStack: [],
  transactionBase: null,
  setProject: (project) =>
    set({
      project,
      screenId: project.screens[0]?.id || '',
      selected: null,
      selectedIds: [],
      runtimeVariables: Object.fromEntries(
        project.variables.map((variable) => [variable.name, variable.value]),
      ),
      runtimeVisibility: {},
      runtimeDiagnostics: [],
      dirty: false,
      undoStack: [],
      redoStack: [],
      transactionBase: null,
    }),
  mutate: (fn) =>
    set((state) => {
      const project = fn(state.project);
      return state.transactionBase
        ? { project, dirty: true }
        : {
            project,
            undoStack: [...state.undoStack.slice(-99), state.project],
            redoStack: [],
            dirty: true,
          };
    }),
  select: (id) => set({ selected: id, selectedIds: id ? [id] : [] }),
  selectMany: (ids) => set({ selected: ids.at(-1) || null, selectedIds: ids }),
  toggleSelection: (id) =>
    set((state) => {
      const ids = state.selectedIds.includes(id)
        ? state.selectedIds.filter((item) => item !== id)
        : [...state.selectedIds, id];
      return { selected: ids.at(-1) || null, selectedIds: ids };
    }),
  beginTransaction: () =>
    set((state) => (state.transactionBase ? {} : { transactionBase: state.project })),
  commitTransaction: () =>
    set((state) =>
      state.transactionBase
        ? {
            undoStack: [...state.undoStack.slice(-99), state.transactionBase],
            redoStack: [],
            transactionBase: null,
          }
        : {},
    ),
  cancelTransaction: () =>
    set((state) =>
      state.transactionBase
        ? { project: state.transactionBase, transactionBase: null, dirty: true }
        : {},
    ),
  addElement: (type) => {
    const state = get(),
      project = state.project,
      index = project.screens.findIndex((screen) => screen.id === state.screenId);
    if (index < 0) return;
    const [w, h] = widgetDefaultSize(type),
      layers = project.screens[index].elements,
      n = layers.length + 1;
    let selected = layers.find((item) => item.id === state.selected);
    while (selected && !selected.frameShape && selected.parentId)
      selected = layers.find((item) => item.id === selected!.parentId);
    const frame = selected?.frameShape ? selected : undefined;
    const element: Element = {
      id: crypto.randomUUID(),
      name: `${type[0].toUpperCase() + type.slice(1)} ${n}`,
      type,
      parentId: frame?.id,
      x: Math.round(frame ? frame.x + (frame.w - w) / 2 : (project.display.width - w) / 2),
      y: Math.round(frame ? frame.y + (frame.h - h) / 2 : (project.display.height - h) / 2),
      w,
      h,
      rotation: 0,
      locked: false,
      scaleX: 1,
      scaleY: 1,
      strokeWidth: type === 'line' ? 3 : 1,
      lineStartX: type === 'line' ? 0 : undefined,
      lineStartY: type === 'line' ? h / 2 : undefined,
      lineEndX: type === 'line' ? w : undefined,
      lineEndY: type === 'line' ? h / 2 : undefined,
      lineCurve: 0,
      lineCap: 'round',
      strokeStyle: 'solid',
      polygonPoints:
        type === 'polygon'
          ? [
              { x: w / 2, y: 0 },
              { x: w, y: h },
              { x: 0, y: h },
            ]
          : undefined,
      fill:
        type === 'text'
          ? '#eaf0ee'
          : type === 'switch'
            ? '#3b4248'
            : type === 'path'
              ? '#00000000'
              : '#354145',
      pressedFill: '#95ca4c',
      onFill: '#b5ec64',
      knobFill: '#dbe0e1',
      activeKnobFill: '#253314',
      switchVariant: 'pill',
      stroke: type === 'path' || type === 'line' ? '#eaf0ee' : '#b5ec64',
      pathData: undefined,
      opacity: 1,
      text: type === 'text' ? 'Label' : type === 'button' ? 'Button' : '',
      fontSize: 16,
      radius: type === 'arc' ? 65 : type === 'switch' ? 16 : 5,
      visible: true,
    };
    get().mutate((p) =>
      updateActiveScreen(p, state.screenId, (elements) =>
        frame ? [...elements, element] : reparentToFrames([...elements, element], [element.id]),
      ),
    );
    set({ selected: element.id, selectedIds: [element.id] });
  },
  updateElement: (id, patch) => {
    const screenId = get().screenId;
    get().mutate((project) =>
      updateActiveScreen(project, screenId, (elements) =>
        refreshGroupBounds(
          elements.map((element) => (element.id === id ? { ...element, ...patch } : element)),
        ),
      ),
    );
  },
  updateElements: (patches) => {
    if (!patches.length) return;
    const screenId = get().screenId;
    get().mutate((project) =>
      updateActiveScreen(project, screenId, (elements) =>
        refreshGroupBounds(
          elements.map((element) => {
            const patch = patches.find((candidate) => candidate.id === element.id)?.patch;
            if (
              !patch ||
              Object.entries(patch).every(([key, value]) => element[key as keyof Element] === value)
            )
              return element;
            return { ...element, ...patch };
          }),
        ),
      ),
    );
  },
  addScreen: (kind = 'workspace') => {
    const id = crypto.randomUUID();
    get().mutate((project) => ({
      ...project,
      screens: [
        ...project.screens,
        {
          id,
          name: `${kind === 'workspace' ? 'Page' : 'Screen'} ${project.screens.length + 1}`,
          kind,
          frameMode: 'none',
          elements: [],
        },
      ],
    }));
    set({ screenId: id, selected: null, selectedIds: [] });
  },
  renameScreen: (id, name) => {
    const normalized = name.trim();
    if (!normalized) return;
    get().mutate((project) =>
      project.screens.some(
        (screen) => screen.id !== id && screen.name.toLowerCase() === normalized.toLowerCase(),
      )
        ? project
        : {
            ...project,
            screens: project.screens
              .map((screen) => (screen.id === id ? { ...screen, name: normalized } : screen))
              .map((screen) => ({
                ...screen,
                elements: screen.elements.map((element) =>
                  element.action === project.screens.find((item) => item.id === id)?.name
                    ? { ...element, action: normalized }
                    : element,
                ),
              })),
          },
    );
  },
  moveScreen: (id, index) =>
    get().mutate((project) => {
      const from = project.screens.findIndex((screen) => screen.id === id);
      if (from < 0 || index < 0 || index >= project.screens.length || from === index)
        return project;
      const screens = [...project.screens],
        item = screens.splice(from, 1)[0];
      screens.splice(index, 0, item);
      return {
        ...project,
        startScreenId: project.startScreenId ?? project.screens.find(isDeviceScreen)?.id,
        screens,
      };
    }),
  setScreen: (id) => set({ screenId: id, selected: null, selectedIds: [] }),
  setPreviewTarget: (pageId, frameId) =>
    set({ screenId: pageId, previewFrameId: frameId || null, selected: null, selectedIds: [] }),
  reportRuntimeDiagnostics: (messages) =>
    set((state) => ({ runtimeDiagnostics: [...state.runtimeDiagnostics, ...messages].slice(-20) })),
  setPreview: (preview) =>
    set({
      preview,
      selected: null,
      selectedIds: [],
      runtimeDiagnostics: [],
      ...(preview
        ? {}
        : {
            runtimeVariables: Object.fromEntries(
              get().project.variables.map((variable) => [variable.name, variable.value]),
            ),
            runtimeVisibility: {},
          }),
    }),
  setZoom: (zoom) => set({ zoom }),
  setPan: (pan) => set({ pan }),
  setVariable: (name, value) =>
    set((state) => {
      const variable = state.project.variables.find(
        (item) => item.name === name && item.category !== 'token',
      );
      if (!variable)
        return {
          runtimeDiagnostics: [
            ...state.runtimeDiagnostics,
            `Variable ${name} does not exist.`,
          ].slice(-20),
        };
      const result = normalizeRuntimeValue(variable, value);
      return result.ok
        ? { runtimeVariables: { ...state.runtimeVariables, [name]: result.value } }
        : { runtimeDiagnostics: [...state.runtimeDiagnostics, result.message].slice(-20) };
    }),
  setRuntimeVisibility: (screenId, id, visible) =>
    set((state) => ({
      runtimeVisibility: { ...state.runtimeVisibility, [`${screenId}:${id}`]: visible },
    })),
  resetRuntime: () =>
    set((state) => ({
      runtimeVariables: Object.fromEntries(
        state.project.variables.map((variable) => [variable.name, variable.value]),
      ),
      runtimeVisibility: {},
    })),
  moveLayer: (id, placement) => {
    const screenId = get().screenId;
    get().mutate((project) =>
      updateActiveScreen(project, screenId, (elements) => reorderLayer(elements, id, placement)),
    );
  },
  undo: () =>
    set((state) => {
      if (state.transactionBase) return { project: state.transactionBase, transactionBase: null };
      const previous = state.undoStack.at(-1);
      return previous
        ? {
            project: previous,
            undoStack: state.undoStack.slice(0, -1),
            redoStack: [...state.redoStack, state.project],
            dirty: true,
            selected: null,
            selectedIds: [],
          }
        : state;
    }),
  redo: () =>
    set((state) => {
      const next = state.redoStack.at(-1);
      return next
        ? {
            project: next,
            redoStack: state.redoStack.slice(0, -1),
            undoStack: [...state.undoStack, state.project],
            dirty: true,
            selected: null,
            selectedIds: [],
          }
        : state;
    }),
}));
