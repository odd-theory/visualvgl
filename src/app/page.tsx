'use client';
import { createGaugeScale } from '@/lib/gaugePreset';
import { createPortal } from 'react-dom';
import { NumberScrub } from './NumberScrub';
import { ColorField } from './ColorField';
import { ColorTokenField } from './ColorTokenField';
import { NumericBindingEditor } from './NumericBindingEditor';
import { FillEditor } from './FillEditor';
import { InteractionEditor } from './InteractionEditor';
import { PrototypePanel } from './PrototypePanel';
import { ToolButton } from './ToolButton';
import { VariablesPanel } from './VariablesPanel';
import { PrototypeCanvas } from './PrototypeCanvas';
import { ScreensPanel } from './ScreensPanel';
import { OverflowText } from './OverflowText';
import { PanelResizeHandle } from './PanelResizeHandle';
import {
  deleteLayers,
  groupLayers,
  reparentToFrames,
  subtreeIds,
  ungroupLayer,
} from '@/lib/documentTree';
import { ExportDialog } from './ExportDialog';
import { ProjectLibrary } from './ProjectLibrary';
import {
  prototypeTargets,
  findPrototypeTarget,
  lowerPrototypeProject,
} from '@/lib/prototypeTargets';
import { AppDialogProvider, useAppDialog } from './AppDialog';
import {
  createComponentFromSelection,
  detachComponentInstance,
  instantiateComponent,
  propagateComponentChildren,
  remapLayerReferences,
  removeComponent,
  resolveComponentElement,
} from '@/lib/components';
import { SvgArtboard } from './SvgArtboard';
import {
  clearProjectStorage,
  initializeLocalProject,
  createLocalProject,
  readLocalProject,
  openLocalProject,
  deleteLocalProject,
  listLocalProjects,
  readSavedProject,
  saveProject,
} from '@/lib/persistence';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor } from '@/lib/store';
import {
  ComponentSchema,
  Element,
  Project,
  ProjectSchema,
  isDeviceScreen,
  parseProject,
  starterProject,
} from '@/lib/model';
import { widgetRegistry, widgetTypes } from '@/lib/widgetRegistry';
import { lineGeometryPatch, lineMetrics, pathFromNodes } from '@/lib/geometry';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  ChevronDown,
  ChevronRight,
  Circle,
  Copy,
  Eye,
  EyeOff,
  FilePlus2,
  FolderOpen,
  Hand,
  Layers,
  Library,
  LockKeyhole,
  UnlockKeyhole,
  Minus,
  MousePointer2,
  Move,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  RotateCcw,
  Save,
  Settings2,
  Shapes,
  Square,
  Text,
  Undo2,
  ZoomIn,
  ZoomOut,
  Play,
  Pause,
  Download,
  Trash2,
  AudioLines,
  SlidersHorizontal,
  Slash,
  Hexagon,
  PenTool,
  ToggleLeft,
} from 'lucide-react';
const uid = () => crypto.randomUUID();
const flattenLayers = (elements: Element[], collapsed: Set<string>) => {
  const rows: { el: Element; depth: number }[] = [];
  const visit = (parentId: string | undefined, depth: number) =>
    elements
      .filter((el) => el.parentId === parentId)
      .reverse()
      .forEach((el) => {
        rows.push({ el, depth });
        if (el.type === 'group' && !collapsed.has(el.id)) visit(el.id, depth + 1);
      });
  visit(undefined, 0);
  return rows;
};
export default function Home() {
  return (
    <AppDialogProvider>
      <Editor />
    </AppDialogProvider>
  );
}
function Editor() {
  const dialog = useAppDialog();
  const state = useEditor(),
    { project, screenId, selected, selectedIds, preview, zoom, dirty } = state;
  const screen = project.screens.find((s) => s.id === screenId) || project.screens[0];
  const rawElement = screen?.elements.find((e) => e.id === selected);
  const element = rawElement ? resolveComponentElement(project, rawElement) : undefined;
  const [showNew, setShowNew] = useState(false),
    [showExport, setShowExport] = useState(false),
    [showReset, setShowReset] = useState(false),
    [saveStatus, setSaveStatus] = useState('Saved'),
    [newName, setNewName] = useState('New Interface'),
    [shape, setShape] = useState<'circular' | 'rectangular' | 'rounded'>('circular'),
    [dim, setDim] = useState({ width: 480, height: 480 }),
    [simPanel, setSimPanel] = useState(true),
    [profileOpen, setProfileOpen] = useState(false),
    [inspectorTab, setInspectorTab] = useState<'design' | 'prototype'>('design'),
    [tool, setTool] = useState<
      'select' | 'pan' | 'rect' | 'ellipse' | 'line' | 'path' | 'polygon' | 'nodes' | 'text'
    >('select');
  const [leftOpen, setLeftOpen] = useState(true),
    [rightOpen, setRightOpen] = useState(true),
    [uiHidden, setUiHidden] = useState(false),
    [leftWidth, setLeftWidth] = useState(228),
    [rightWidth, setRightWidth] = useState(264);
  const [libraryOpen, setLibraryOpen] = useState({ primitives: true, widgets: true });
  const [collapsedLayers, setCollapsedLayers] = useState<Set<string>>(new Set());
  const [showLibrary, setShowLibrary] = useState(false),
    [activeLocalId, setActiveLocalId] = useState<string | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [storageReady, setStorageReady] = useState(false),
    [recoveryRequired, setRecoveryRequired] = useState(false),
    [canvasSettings, setCanvasSettings] = useState(false),
    [canvasColor, setCanvasColor] = useState('#101214'),
    [showDots, setShowDots] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null),
    canvasSettingsRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const componentFileRef = useRef<HTMLInputElement>(null);
  const spacePanRef = useRef(false);
  const canvasPanRef = useRef<{ x: number; y: number; pan: { x: number; y: number } } | null>(null);
  const skipAutoSaveRef = useRef(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const clipboardRef = useRef<{ elements: Element[]; roots: string[] } | null>(null);
  const copySelection = () => {
    const requested = new Set(selectedIds);
    if (!screen || !requested.size) return false;
    let expanded = true;
    while (expanded) {
      expanded = false;
      for (const item of screen.elements)
        if (item.parentId && requested.has(item.parentId) && !requested.has(item.id)) {
          requested.add(item.id);
          expanded = true;
        }
    }
    const elements = screen.elements
        .filter((item) => requested.has(item.id))
        .map((item) => structuredClone(item)),
      roots = selectedIds.filter((id) => {
        let parent = screen.elements.find((item) => item.id === id)?.parentId;
        while (parent) {
          if (selectedIds.includes(parent)) return false;
          parent = screen.elements.find((item) => item.id === parent)?.parentId;
        }
        return true;
      });
    clipboardRef.current = { elements, roots };
    return true;
  };
  const pasteClipboard = (offset = 16) => {
    const clipboard = clipboardRef.current;
    if (!clipboard || !screen) return;
    const ids = new Map(clipboard.elements.map((item) => [item.id, uid()])),
      elements = clipboard.elements.map((item) => ({
        ...item,
        id: ids.get(item.id)!,
        name: `${item.name} copy`,
        x: item.x + offset,
        y: item.y + offset,
        parentId: item.parentId ? ids.get(item.parentId) : undefined,
      }));
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId ? { ...page, elements: [...page.elements, ...elements] } : page,
      ),
    }));
    state.selectMany(clipboard.roots.map((id) => ids.get(id)!).filter(Boolean));
  };
  const deleteSelection = () => {
    if (!screen || !selectedIds.length) return;
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId
          ? { ...page, elements: deleteLayers(page.elements, selectedIds) }
          : page,
      ),
    }));
    state.select(null);
  };
  const onCanvasContextMenu = (event: React.MouseEvent, id: string | null) => {
    event.preventDefault();
    if (id && !selectedIds.includes(id)) state.select(id);
    setContextMenu({ x: event.clientX, y: event.clientY });
  };
  useEffect(() => {
    try {
      const data = JSON.parse(localStorage.getItem('visualvgl.canvasPreferences') || '{}');
      if (typeof data.color === 'string' && /^#[0-9a-f]{6}$/i.test(data.color))
        setCanvasColor(data.color);
      if (typeof data.dots === 'boolean') setShowDots(data.dots);
    } catch {
      // Ignore invalid canvas preferences and use defaults.
    }
  }, []);
  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (
        event.code === 'Space' &&
        !(event.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]')
      )
        spacePanRef.current = true;
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') spacePanRef.current = false;
    };
    const blur = () => {
      spacePanRef.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
    };
  }, []);
  useEffect(() => {
    if (!storageReady || !activeLocalId) return;
    if (skipAutoSaveRef.current) {
      skipAutoSaveRef.current = false;
      return;
    }
    const id = activeLocalId;
    autosaveTimer.current = setTimeout(() => {
      autosaveTimer.current = null;
      if (skipAutoSaveRef.current) return;
      saveProject(project, id)
        .then(() => setSaveStatus('Saved'))
        .catch(() => setSaveStatus('Save failed'));
    }, 400);
    return () => {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    };
  }, [project, storageReady, activeLocalId]);
  useEffect(() => {
    if (dirty) setSaveStatus('Saving…');
  }, [dirty]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (contextMenu && e.key !== 'Escape') return;
      if (
        e.key === 'Tab' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !(
          e.target instanceof HTMLElement &&
          e.target.matches('input,textarea,select,button,[contenteditable="true"]')
        ) &&
        !document.querySelector('[role=dialog],[role=alertdialog],.modal-backdrop')
      ) {
        e.preventDefault();
        setUiHidden((value) => !value);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }
      if (
        !(e.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]') &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey
      ) {
        const tools: Record<string, typeof tool> = {
          v: 'select',
          r: 'rect',
          o: 'ellipse',
          l: 'line',
          p: 'path',
          g: 'polygon',
          n: 'nodes',
          t: 'text',
        };
        const next = tools[e.key.toLowerCase()];
        if (next) {
          setTool(next);
          return;
        }
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) state.redo();
        else state.undo();
        return;
      }
      if (
        (e.metaKey || e.ctrlKey) &&
        !(e.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]')
      ) {
        const key = e.key.toLowerCase();
        if (key === 'c' && copySelection()) {
          e.preventDefault();
          return;
        }
        if (key === 'x' && copySelection()) {
          e.preventDefault();
          deleteSelection();
          return;
        }
        if (key === 'v' && clipboardRef.current) {
          e.preventDefault();
          pasteClipboard();
          return;
        }
        if (key === 'a' && screen) {
          e.preventDefault();
          state.selectMany(screen.elements.filter((item) => item.visible).map((item) => item.id));
          return;
        }
        if (key === 'd' && selectedIds.length) {
          e.preventDefault();
          copySelection();
          pasteClipboard(12);
          return;
        }
      }
      if (
        (e.key === 'Delete' || e.key === 'Backspace') &&
        selectedIds.length &&
        !(e.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]')
      ) {
        e.preventDefault();
        deleteSelection();
      }
      if (e.key === 'Escape' && contextMenu) {
        e.preventDefault();
        setContextMenu(null);
        e.stopImmediatePropagation();
      } else if (e.key === 'Escape' && preview) {
        e.preventDefault();
        state.setPreview(false);
      }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [
    element,
    preview,
    screenId,
    state,
    selectedIds,
    screen,
    contextMenu,
    copySelection,
    pasteClipboard,
    deleteSelection,
  ]);
  useEffect(() => {
    let cancelled = false;
    initializeLocalProject(parseProject(structuredClone(starterProject)))
      .then(({ project, id }) => {
        if (cancelled) return;
        state.setProject(project);
        setActiveLocalId(id);
        setStorageReady(true);
      })
      .catch(() => {
        if (!cancelled) {
          setSaveStatus('Recovery required');
          setRecoveryRequired(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);
  useEffect(() => {
    if (!profileOpen && !canvasSettings) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as Node;
      if (profileOpen && !profileRef.current?.contains(target)) setProfileOpen(false);
      if (
        canvasSettings &&
        !canvasSettingsRef.current?.contains(target) &&
        !(target instanceof HTMLElement && target.closest('.color-popover'))
      )
        setCanvasSettings(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        if (profileOpen) setProfileOpen(false);
        if (canvasSettings) setCanvasSettings(false);
      }
    };
    document.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', escape);
    };
  }, [profileOpen, canvasSettings]);
  useEffect(() => {
    if (!contextMenu) return;
    const close = (event: PointerEvent) => {
      if (!(event.target instanceof HTMLElement) || !event.target.closest('.canvas-context-menu'))
        setContextMenu(null);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [contextMenu]);
  const download = (filename: string, text: string, mime = 'text/plain') => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: mime }));
    a.download = filename;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const pauseAndSave = async () => {
    if (autosaveTimer.current) {
      clearTimeout(autosaveTimer.current);
      autosaveTimer.current = null;
    }
    setStorageReady(false);
    if (activeLocalId) await saveProject(useEditor.getState().project, activeLocalId);
  };
  const openProject = async (id: string) => {
    try {
      await pauseAndSave();
      const project = await openLocalProject(id);
      state.setProject(project);
      setActiveLocalId(id);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const duplicateProject = async (id: string) => {
    try {
      await pauseAndSave();
      const original = await readLocalProject(id),
        project = { ...original, name: `${original.name} copy` };
      const nextId = await createLocalProject(project);
      state.setProject(project);
      setActiveLocalId(nextId);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const deleteProject = async (id: string) => {
    if (id !== activeLocalId) {
      await deleteLocalProject(id);
      return;
    }
    try {
      await pauseAndSave();
      const others = (await listLocalProjects()).filter((item) => item.id !== id);
      let project: Project, nextId: string;
      if (others.length) {
        nextId = others[0].id;
        project = await openLocalProject(nextId);
      } else {
        project = parseProject(structuredClone(starterProject));
        nextId = await createLocalProject(project);
      }
      state.setProject(project);
      setActiveLocalId(nextId);
      setSaveStatus('Saved');
      await deleteLocalProject(id);
    } finally {
      setStorageReady(true);
    }
  };
  const renameProject = async (id: string, name: string) => {
    try {
      await pauseAndSave();
      if (id === activeLocalId) {
        state.mutate((p) => ({ ...p, name }));
        await saveProject(useEditor.getState().project, id);
      } else {
        const project = await readLocalProject(id);
        await saveProject({ ...project, name }, id);
      }
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const createProject = async (project: Project) => {
    try {
      await pauseAndSave();
      const id = await createLocalProject(project);
      state.setProject(project);
      setActiveLocalId(id);
      setSaveStatus('Saved');
    } finally {
      setStorageReady(true);
    }
  };
  const saveJson = () =>
    download(
      `${project.name.toLowerCase().replaceAll(' ', '-')}.visualvgl.json`,
      JSON.stringify(project, null, 2),
      'application/json',
    );
  const resetLocalData = async () => {
    try {
      skipAutoSaveRef.current = true;
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      setStorageReady(false);
      await clearProjectStorage();
      const fresh = parseProject(structuredClone(starterProject)),
        id = await createLocalProject(fresh);
      setActiveLocalId(id);
      setRecoveryRequired(false);
      state.setProject(fresh);
      setStorageReady(true);
      setSaveStatus('Local data cleared');
      setShowReset(false);
    } catch (error) {
      skipAutoSaveRef.current = false;
      void dialog.notice({ title: 'Could not clear local data', message: String(error) });
    }
  };
  const importFile = (f: File) => {
    const r = new FileReader();
    r.onload = async () => {
      try {
        await createProject(parseProject(JSON.parse(String(r.result))));
      } catch (error) {
        void dialog.notice({
          title: 'Could not import project',
          message: error instanceof Error ? error.message : String(error),
        });
      }
    };
    r.readAsText(f);
  };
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
      );
      state.mutate((p) => ({ ...p, components: [...p.components, component] }));
    } catch (error) {
      void dialog.notice({ title: 'Could not save component', message: String(error) });
    }
  };
  const updateComponentFromSelection = () => {
    if (!element?.componentId || !screen) return;
    const base = project.components.find((c) => c.id === element.componentId);
    if (!base) return;
    const descendantIds = subtreeIds(screen.elements, [element.id]);
    descendantIds.delete(element.id);
    const children = screen.elements.filter((item) => descendantIds.has(item.id));
    if (children.some((item) => item.componentId)) {
      void dialog.notice({
        title: 'Nested component instances',
        message:
          'Updating a component containing another component instance is not supported yet. Detach the nested instance first; the component has not been changed.',
      });
      return;
    }
    const ids = new Map<string, string>([[element.id, base.element.id]]);
    for (const child of children) ids.set(child.id, child.componentSourceId || uid());
    const source = {
      ...remapLayerReferences(
        { ...base.element, ...(element.overrides as Partial<Element> | undefined) },
        ids,
      ),
      id: base.element.id,
      name: base.name,
      x: 0,
      y: 0,
      componentId: undefined,
      overrides: undefined,
    };
    const updated = children.map((item) => ({
      ...remapLayerReferences(item, ids),
      id: ids.get(item.id)!,
      x: item.x - element.x,
      y: item.y - element.y,
      parentId: ids.get(item.parentId || '') || source.id,
      componentId: undefined,
      componentSourceId: undefined,
      componentInstanceId: undefined,
      designOnly: undefined,
      overrides: undefined,
    }));
    state.mutate((p) => {
      const withDefinition = {
        ...p,
        screens: p.screens.map((page) =>
          page.id !== screen.id
            ? page
            : {
                ...page,
                elements: page.elements.map((item) =>
                  descendantIds.has(item.id)
                    ? {
                        ...item,
                        componentSourceId: ids.get(item.id),
                        componentInstanceId: element.id,
                      }
                    : item,
                ),
              },
        ),
        components: p.components.map((c) => (c.id === base.id ? { ...c, element: source } : c)),
      };
      return propagateComponentChildren(withDefinition, base.id, element.id, updated);
    });
  };
  const addComponentInstance = (component: Project['components'][number]) => {
    const instanceNumber =
      (screen?.elements.filter((e) => e.componentId === component.id).length || 0) + 1;
    const x = Math.round((project.display.width - component.element.w) / 2),
      y = Math.round((project.display.height - component.element.h) / 2),
      elements = instantiateComponent(component, x, y, uid, `${component.name} ${instanceNumber}`);
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((s) =>
        s.id === screenId ? { ...s, elements: [...s.elements, ...elements] } : s,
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
        state.mutate((p) => ({
          ...p,
          components: [...p.components.filter((c) => c.id !== component.id), component],
        }));
      } catch {
        void dialog.notice({
          title: 'Invalid component file',
          message: 'This file is not a valid VisuaLGVL component.',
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
    download(
      `${component.name.toLowerCase().replaceAll(' ', '-')}.vglcomponent.json`,
      JSON.stringify(component, null, 2),
      'application/json',
    );

  const detachWheel = () => {
    if (!element || element.type !== 'carousel' || !screen) return;
    const items = element.carouselItems?.length
        ? element.carouselItems
        : ['Drive', 'Comfort', 'Display', 'Sound', 'System'],
      value = element.variable
        ? Number(project.variables.find((v) => v.name === element.variable)?.value ?? 0)
        : 0,
      selectedIndex = Math.max(0, Math.min(items.length - 1, Math.round(value))),
      spacing = element.carouselItemSpacing ?? 38,
      scaleFalloff = element.carouselScaleFalloff ?? 0.16,
      opacityFalloff = element.carouselOpacityFalloff ?? 0.28;
    const group: Element = {
      ...element,
      type: 'group',
      fill: '#00000000',
      stroke: '#00000000',
      variable: undefined,
      interactions: undefined,
    };
    const background: Element = {
      ...element,
      id: uid(),
      name: 'Background',
      type: 'rect',
      parentId: group.id,
      variable: undefined,
      interactions: undefined,
    };
    const labels: Element[] = items.map((text, index) => {
      const distance = index - selectedIndex,
        scale = Math.max(0.55, 1 - Math.abs(distance) * scaleFalloff);
      return {
        ...element,
        id: uid(),
        name: `Item ${index + 1} · ${text}`,
        type: 'text',
        parentId: group.id,
        x: element.x,
        y: Math.round(element.y + element.h / 2 + distance * spacing - 16),
        w: element.w,
        h: 32,
        text,
        fontSize: Math.round(element.fontSize * scale),
        opacity: element.opacity * Math.max(0.16, 1 - Math.abs(distance) * opacityFalloff),
        fill: index === selectedIndex ? element.fill : '#e8ece7',
        stroke: '#00000000',
        variable: undefined,
        interactions: undefined,
      };
    });
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId
          ? {
              ...page,
              elements: page.elements.flatMap((item) =>
                item.id === element.id ? [group, background, ...labels] : [item],
              ),
            }
          : page,
      ),
    }));
    state.select(group.id);
  };
  const addGaugeScale = () => {
    if (!screen) return;
    let anchor = screen.elements.find((item) => item.id === selected);
    while (anchor && !anchor.frameShape && anchor.parentId)
      anchor = screen.elements.find((item) => item.id === anchor?.parentId);
    const frame = anchor?.frameShape ? anchor : undefined,
      size = Math.max(
        48,
        Math.min(240, frame?.w ?? project.display.width, frame?.h ?? project.display.height),
      );
    const x = Math.round((frame?.x ?? 0) + ((frame?.w ?? project.display.width) - size) / 2),
      y = Math.round((frame?.y ?? 0) + ((frame?.h ?? project.display.height) - size) / 2);
    const layers = createGaugeScale(
      {
        x,
        y,
        size,
        min: 0,
        max: 100,
        divisions: 10,
        startAngle: 135,
        endAngle: 405,
        tickColor: '#eaf0ee',
        labelColor: '#eaf0ee',
      },
      uid,
      frame?.id,
    );
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId
          ? {
              ...page,
              elements: frame
                ? [...page.elements, ...layers]
                : reparentToFrames([...page.elements, ...layers], [layers[0].id]),
            }
          : page,
      ),
    }));
    state.select(layers[0].id);
  };
  const addDisplayFrame = () => {
    const { width, height, shape } = project.display,
      frames = (screen?.elements || []).filter((item) => item.frameShape),
      x = frames.length ? Math.max(...frames.map((item) => item.x + item.w)) + 80 : 0;
    const frame: Element = {
      id: uid(),
      name: 'Display frame',
      type: 'group',
      frameShape: shape,
      x,
      y: 0,
      w: width,
      h: height,
      rotation: 0,
      locked: false,
      scaleX: 1,
      scaleY: 1,
      strokeWidth: 1,
      fill: '#11161a',
      stroke: '#50595c',
      opacity: 1,
      text: '',
      fontSize: 16,
      radius: 0,
      visible: true,
      designOnly: true,
    };
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === screenId
          ? {
              ...page,
              elements: reparentToFrames(
                [frame, ...page.elements],
                page.elements.filter((item) => !item.parentId).map((item) => item.id),
              ),
            }
          : page,
      ),
    }));
    state.select(frame.id);
    if (x) state.setPan({ x: -(x + width / 2 - project.display.width / 2) * zoom, y: 0 });
  };
  const createColorToken = async () => {
    if (!element) return;
    const source = project.variables.find((v) => v.name === element.fillVariable);
    const value = typeof source?.value === 'string' ? source.value : element.fill;
    const name = await dialog.prompt({
      title: 'Create color token',
      message: 'Save this color as a reusable design token.',
      initialValue: 'accent',
      confirmLabel: 'Create token',
    });
    if (!name) return;
    if (project.variables.some((item) => item.name === name)) {
      void dialog.notice({
        title: 'Name already in use',
        message: 'Choose a different variable name.',
      });
      return;
    }
    state.mutate((p) => ({
      ...p,
      variables: [
        ...p.variables,
        { name, type: 'string', value, category: 'token', tokenType: 'color' },
      ],
      screens: p.screens.map((page) =>
        page.id === screenId
          ? {
              ...page,
              elements: page.elements.map((item) =>
                item.id === element.id
                  ? item.componentId
                    ? {
                        ...item,
                        overrides: {
                          ...item.overrides,
                          fillVariable: name,
                          fillGradient: undefined,
                        },
                      }
                    : { ...item, fillVariable: name, fillGradient: undefined }
                  : item,
              ),
            }
          : page,
      ),
    }));
  };
  const addPrototypeFrame = () => {
    state.addScreen('workspace');
    const pageId = useEditor.getState().screenId,
      { width, height, shape } = project.display;
    const frame: Element = {
      id: uid(),
      name: 'Screen frame',
      type: 'group',
      frameShape: shape,
      frameRole: 'screen',
      x: 0,
      y: 0,
      w: width,
      h: height,
      rotation: 0,
      locked: false,
      scaleX: 1,
      scaleY: 1,
      strokeWidth: 1,
      fill: '#11161a',
      stroke: '#50595c',
      opacity: 1,
      text: '',
      fontSize: 16,
      radius: 0,
      visible: true,
      designOnly: true,
    };
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === pageId ? { ...page, elements: [frame] } : page,
      ),
    }));
    state.select(frame.id);
    setInspectorTab('design');
  };
  const addScreen = () => state.addScreen('workspace');
  const change = (patch: Partial<Element>) => {
    if (!element) return;
    if (!element.componentId) {
      state.updateElement(element.id, patch);
      return;
    }
    const geometry: Partial<Element> = {},
      overrides = { ...(element.overrides || {}) };
    for (const [key, value] of Object.entries(patch)) {
      if (['x', 'y', 'w', 'h', 'rotation', 'visible', 'name', 'frameRole'].includes(key))
        (geometry as Record<string, unknown>)[key] = value;
      else overrides[key] = value;
    }
    state.updateElement(element.id, { ...geometry, overrides });
  };

  const groupSelection = () => {
    if (!screen) return;
    try {
      const result = groupLayers(screen.elements, selectedIds, uid());
      state.mutate((p) => ({
        ...p,
        screens: p.screens.map((page) =>
          page.id === screenId ? { ...page, elements: result.elements } : page,
        ),
      }));
      state.select(result.group.id);
    } catch (error) {
      void dialog.notice({
        title: 'Cannot group layers',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const ungroupSelection = () => {
    if (!screen || !element) return;
    try {
      const result = ungroupLayer(screen.elements, element.id);
      state.mutate((p) => ({
        ...p,
        screens: p.screens.map((page) =>
          page.id === screenId ? { ...page, elements: result.elements } : page,
        ),
      }));
      state.selectMany(result.selectedIds);
    } catch (error) {
      void dialog.notice({
        title: 'Cannot ungroup layer',
        message: error instanceof Error ? error.message : String(error),
      });
    }
  };
  const alignSelection = (axis: 'x' | 'y', edge: 'start' | 'center' | 'end') => {
    const items = (screen?.elements || []).filter((item) => selectedIds.includes(item.id));
    if (items.length < 2) return;
    const start = Math.min(...items.map((item) => item[axis]));
    const end = Math.max(...items.map((item) => item[axis] + (axis === 'x' ? item.w : item.h)));
    const center = (start + end) / 2;
    state.mutate((project) => ({
      ...project,
      screens: project.screens.map((page) => {
        if (page.id !== screenId) return page;
        return {
          ...page,
          elements: page.elements.map((item) => {
            if (!selectedIds.includes(item.id)) return item;
            const size = axis === 'x' ? item.w : item.h;
            const value =
              edge === 'start'
                ? start
                : edge === 'center'
                  ? Math.round(center - size / 2)
                  : end - size;
            return axis === 'x' ? { ...item, x: value } : { ...item, y: value };
          }),
        };
      }),
    }));
  };

  const contextItem = (
    label: string,
    shortcut: string,
    action: string,
    disabled = false,
    danger = false,
  ) => (
    <button
      role="menuitem"
      disabled={disabled}
      className={danger ? 'context-danger' : ''}
      onClick={() => runContextAction(action)}
    >
      <span>{label}</span>
      <kbd>{shortcut}</kbd>
    </button>
  );
  const graphTargets = prototypeTargets(project);
  let graphProject: Project | undefined;
  try {
    graphProject = lowerPrototypeProject(project, false);
  } catch {
    // The graph remains empty while the document has no valid prototype targets.
  }
  const graphTarget = (id: string) => {
    const index = graphProject?.screens.findIndex((page) => page.id === id) ?? -1;
    return graphTargets[index];
  };
  const connectPrototype = (sourceScreenId: string, elementId: string, targetScreenId: string) => {
    const source = graphTarget(sourceScreenId),
      target = graphTarget(targetScreenId);
    if (!source || !target) return;
    state.mutate((p) => ({
      ...p,
      screens: p.screens.map((page) =>
        page.id === source.pageId
          ? {
              ...page,
              elements: page.elements.map((layer) =>
                layer.id === elementId
                  ? {
                      ...layer,
                      interactions: [
                        ...(layer.interactions || []),
                        {
                          id: uid(),
                          trigger: 'tap',
                          conditions: [],
                          actions: [
                            { type: 'navigate', screenId: target.pageId, frameId: target.frameId },
                          ],
                        },
                      ],
                    }
                  : layer,
              ),
            }
          : page,
      ),
    }));
  };
  const runContextAction = (action: string) => {
    if (action === 'toggleUi') setUiHidden((value) => !value);
    else if (action === 'copy') copySelection();
    else if (action === 'cut') {
      copySelection();
      deleteSelection();
    } else if (action === 'paste') pasteClipboard();
    else if (action === 'duplicate') {
      copySelection();
      pasteClipboard(12);
    } else if (action === 'delete') deleteSelection();
    else if (action === 'group') groupSelection();
    else if (action === 'ungroup') ungroupSelection();
    else if (action === 'front') for (const id of selectedIds) state.moveLayer(id, 'front');
    else if (action === 'back')
      for (const id of [...selectedIds].reverse()) state.moveLayer(id, 'back');
    else if (action === 'selectAll' && screen)
      state.selectMany(screen.elements.filter((item) => item.visible).map((item) => item.id));
    else if (action === 'visibility' || action === 'lock') {
      const selected = new Set(selectedIds),
        elements = screen?.elements.filter((item) => selected.has(item.id)) || [];
      if (elements.length)
        state.mutate((p) => ({
          ...p,
          screens: p.screens.map((page) =>
            page.id === screenId
              ? {
                  ...page,
                  elements: page.elements.map((item) =>
                    selected.has(item.id)
                      ? {
                          ...item,
                          ...(action === 'visibility'
                            ? { visible: elements.some((layer) => !layer.visible) }
                            : { locked: elements.some((layer) => !layer.locked) }),
                        }
                      : item,
                  ),
                }
              : page,
          ),
        }));
    }
    setContextMenu(null);
  };

  return (
    <main className={`app${uiHidden ? ' ui-hidden' : ''}`}>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">◧</span>VisuaLGVL
        </div>
        <input
          className="project-title"
          value={project.name}
          onChange={(e) => state.mutate((p) => ({ ...p, name: e.target.value }))}
          aria-label="Project name"
        />
        <button className="icon-btn" title="New project" onClick={() => setShowNew(true)}>
          <FilePlus2 size={15} />
        </button>
        <button
          className="icon-btn"
          title="Local projects"
          aria-label="Local projects"
          onClick={() => setShowLibrary(true)}
        >
          <Library size={15} />
        </button>
        <button
          className="icon-btn"
          title="Import project"
          onClick={() => fileRef.current?.click()}
        >
          <FolderOpen size={15} />
        </button>
        <button className="icon-btn" title="Export project JSON" onClick={saveJson}>
          <Save size={15} />
        </button>
        <button
          className="icon-btn"
          title="Clear local data and reset project"
          onClick={() => setShowReset(true)}
        >
          <RotateCcw size={15} />
        </button>
        <input
          ref={fileRef}
          hidden
          type="file"
          accept=".json,.visualvgl.json"
          onChange={(e) => e.target.files?.[0] && importFile(e.target.files[0])}
        />
        <div className="toolbar">
          <ToolButton
            label="Select"
            shortcut="V"
            active={tool === 'select'}
            icon={MousePointer2}
            onClick={() => setTool('select')}
          />
          <ToolButton
            label="Pan"
            shortcut="Space"
            active={tool === 'pan'}
            icon={Hand}
            onClick={() => setTool('pan')}
          />
          <span style={{ height: 20, borderLeft: '1px solid #343a3e', margin: '0 4px' }} />
          <ToolButton label="Undo" shortcut="⌘Z" active={false} icon={Undo2} onClick={state.undo} />
          <ToolButton
            label="Redo"
            shortcut="⇧⌘Z"
            active={false}
            icon={Redo2}
            onClick={state.redo}
          />
          {selectedIds.length > 1 && (
            <button
              className="tool tool-text-shortcut"
              title="Group selection (⌘G)"
              onClick={groupSelection}
            >
              <span>Group</span>
              <kbd>⌘G</kbd>
            </button>
          )}
          {element?.type === 'group' && (
            <button
              className="tool tool-text-shortcut"
              title="Ungroup selection (⇧⌘G)"
              onClick={ungroupSelection}
            >
              <span>Ungroup</span>
              <kbd>⇧⌘G</kbd>
            </button>
          )}
          {selectedIds.length === 1 && (
            <>
              <button
                className="tool"
                title="Send to back"
                onClick={() => state.moveLayer(selectedIds[0], 'back')}
              >
                <ArrowDownToLine size={14} />
              </button>
              <button
                className="tool"
                title="Bring to front"
                onClick={() => state.moveLayer(selectedIds[0], 'front')}
              >
                <ArrowUpFromLine size={14} />
              </button>
            </>
          )}
        </div>
        <div className="top-actions">
          <button
            className="icon-btn"
            title={leftOpen ? 'Hide left sidebar' : 'Show left sidebar'}
            aria-label={leftOpen ? 'Hide left sidebar' : 'Show left sidebar'}
            aria-pressed={leftOpen}
            onClick={() => setLeftOpen((value) => !value)}
          >
            <PanelLeft size={15} />
          </button>
          <button
            className="icon-btn"
            title={rightOpen ? 'Hide right sidebar' : 'Show right sidebar'}
            aria-label={rightOpen ? 'Hide right sidebar' : 'Show right sidebar'}
            aria-pressed={rightOpen}
            onClick={() => setRightOpen((value) => !value)}
          >
            <PanelRight size={15} />
          </button>
          <span className="save-status">{saveStatus}</span>
          <div ref={profileRef} style={{ position: 'relative' }}>
            <button className="pill-btn" onClick={() => setProfileOpen(!profileOpen)}>
              <Circle size={13} /> {project.display.width} × {project.display.height}
              <ChevronDown size={12} />
            </button>
            {profileOpen && (
              <div className="sim-panel" style={{ top: 38, right: 0, width: 230 }}>
                <h4>Display profile</h4>
                <div className="field-row">
                  <input
                    className="field"
                    type="number"
                    value={project.display.width}
                    onChange={(e) =>
                      state.mutate((p) => ({
                        ...p,
                        display: { ...p.display, width: +e.target.value },
                      }))
                    }
                  />
                  <input
                    className="field"
                    type="number"
                    value={project.display.height}
                    onChange={(e) =>
                      state.mutate((p) => ({
                        ...p,
                        display: { ...p.display, height: +e.target.value },
                      }))
                    }
                  />
                </div>
                <select
                  className="field"
                  value={project.display.shape}
                  onChange={(e) =>
                    state.mutate((p) => ({
                      ...p,
                      display: { ...p.display, shape: e.target.value as any },
                    }))
                  }
                >
                  <option value="circular">Circular</option>
                  <option value="rectangular">Rectangular</option>
                  <option value="rounded">Rounded</option>
                </select>
                {!preview && (
                  <button
                    className="pill-btn"
                    style={{ width: '100%', justifyContent: 'center', marginTop: 10 }}
                    onClick={() => {
                      addDisplayFrame();
                      setProfileOpen(false);
                    }}
                  >
                    <Plus size={13} /> Add display frame
                  </button>
                )}
              </div>
            )}
          </div>
          <button
            className={`pill-btn ${preview ? 'primary' : ''}`}
            onClick={() => {
              if (!preview) {
                const targets = prototypeTargets(project),
                  target =
                    (element?.frameRole === 'screen'
                      ? findPrototypeTarget(project, screenId, element.id)
                      : undefined) ||
                    (project.startScreenId
                      ? findPrototypeTarget(project, project.startScreenId, project.startFrameId)
                      : undefined) ||
                    targets.find((item) => item.pageId === screenId) ||
                    targets[0];
                if (!target) {
                  void dialog.notice({
                    title: 'No device screen',
                    message: 'Select a frame and set Use as to Device screen before previewing.',
                  });
                  return;
                }
                state.setPreviewTarget(target.pageId, target.frameId);
              }
              state.setPreview(!preview);
            }}
          >
            {preview ? <Pause size={14} /> : <Play size={14} />}{' '}
            {preview ? 'Exit Preview' : 'Preview'}
          </button>
          <button className="pill-btn primary" onClick={() => setShowExport(true)}>
            <ArrowDownToLine size={14} /> Export
          </button>
        </div>
      </header>
      <div
        className="workspace"
        style={{
          gridTemplateColumns: `${!uiHidden && leftOpen ? leftWidth : 0}px minmax(0,1fr) ${!uiHidden && rightOpen ? rightWidth : 0}px`,
        }}
      >
        <aside className="sidebar" style={{ display: uiHidden || !leftOpen ? 'none' : undefined }}>
          <div className="side-head">
            Pages{' '}
            <button className="icon-btn" title="Add screen" onClick={addScreen}>
              <Plus size={14} />
            </button>
          </div>
          <ScreensPanel
            screens={project.screens}
            activeId={screenId}
            onSelect={state.setScreen}
            onRename={state.renameScreen}
            onMove={state.moveScreen}
          />
          <div className="side-head" style={{ height: 38 }}>
            Layers{' '}
            <button
              className="icon-btn"
              title="Add element"
              onClick={() => state.addElement('rect')}
            >
              <Plus size={14} />
            </button>
          </div>
          <div className="layers">
            {flattenLayers(screen?.elements || [], collapsedLayers).map(({ el, depth }) => (
              <div
                className={`layer-row ${selectedIds.includes(el.id) ? 'selected' : ''}`}
                key={el.id}
                style={{ paddingLeft: 8 + depth * 14 }}
                onClick={(e) => (e.shiftKey ? state.toggleSelection(el.id) : state.select(el.id))}
              >
                {el.type === 'group' && (
                  <button
                    className="layer-expand"
                    aria-label={`${collapsedLayers.has(el.id) ? 'Expand' : 'Collapse'} ${el.name}`}
                    onClick={(event) => {
                      event.stopPropagation();
                      setCollapsedLayers((current) => {
                        const next = new Set(current);
                        if (next.has(el.id)) next.delete(el.id);
                        else next.add(el.id);
                        return next;
                      });
                    }}
                  >
                    {collapsedLayers.has(el.id) ? (
                      <ChevronRight size={12} />
                    ) : (
                      <ChevronDown size={12} />
                    )}
                  </button>
                )}
                <span style={{ color: el.type === 'text' ? '#91a5aa' : '#9da7a7' }}>
                  {el.type === 'group' ? (
                    <Layers size={13} />
                  ) : el.type === 'text' ? (
                    <Text size={13} />
                  ) : el.type === 'button' ? (
                    <MousePointer2 size={13} />
                  ) : el.type === 'arc' ? (
                    <Circle size={13} />
                  ) : (
                    <Square size={13} />
                  )}
                </span>
                <OverflowText
                  className={`name ${el.designOnly && !el.frameShape ? 'component-source-name' : ''}`}
                  text={`${el.frameShape ? '▣ ' : el.designOnly ? '◇ ' : ''}${el.name}`}
                />
                <button
                  className="icon-btn"
                  title={el.locked ? 'Unlock layer' : 'Lock layer'}
                  style={{ height: 20, minWidth: 22 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    state.updateElement(el.id, { locked: !el.locked });
                  }}
                >
                  {el.locked ? (
                    <LockKeyhole size={12} />
                  ) : (
                    <UnlockKeyhole size={12} style={{ opacity: 0.35 }} />
                  )}
                </button>
                <button
                  className="icon-btn"
                  title={el.visible ? 'Hide layer' : 'Show layer'}
                  style={{ height: 20, minWidth: 22 }}
                  onClick={(e) => {
                    e.stopPropagation();
                    state.updateElement(el.id, { visible: !el.visible });
                  }}
                >
                  {el.visible ? <Eye size={12} /> : <EyeOff size={12} />}
                </button>
              </div>
            ))}
          </div>
          <button
            className="library-heading"
            aria-expanded={libraryOpen.primitives}
            onClick={() => setLibraryOpen((value) => ({ ...value, primitives: !value.primitives }))}
          >
            <span>
              {libraryOpen.primitives ? <ChevronDown size={12} /> : <ChevronRight size={12} />}{' '}
              Primitives
            </span>
            <kbd>R O L P G T</kbd>
          </button>
          {libraryOpen.primitives && (
            <div className="widget-grid library-grid">
              {(
                [
                  ['rect', 'Rectangle', Square, 'R'],
                  ['ellipse', 'Ellipse', Circle, 'O'],
                  ['line', 'Line', Slash, 'L'],
                  ['path', 'Pen', PenTool, 'P'],
                  ['polygon', 'Polygon', Hexagon, 'G'],
                  ['text', 'Text', Text, 'T'],
                ] as const
              ).map(([type, label, Icon, shortcut]) => (
                <button
                  className={`widget-btn ${tool === type ? 'active' : ''}`}
                  title={`${label} (${shortcut})`}
                  key={type}
                  onClick={() => setTool(type as typeof tool)}
                >
                  <Icon size={13} />
                  {label}
                  <kbd>{shortcut}</kbd>
                </button>
              ))}
            </div>
          )}
          <button
            className="library-heading"
            aria-expanded={libraryOpen.widgets}
            onClick={() => setLibraryOpen((value) => ({ ...value, widgets: !value.widgets }))}
          >
            <span>
              {libraryOpen.widgets ? <ChevronDown size={12} /> : <ChevronRight size={12} />} Widgets
            </span>
            <kbd>LVGL + custom</kbd>
          </button>
          {libraryOpen.widgets && (
            <div className="widget-grid library-grid">
              {widgetTypes
                .filter((type) => ['arc', 'button', 'slider', 'switch', 'carousel'].includes(type))
                .map((type) => {
                  const Icon =
                    type === 'button'
                      ? MousePointer2
                      : type === 'arc'
                        ? Circle
                        : type === 'slider'
                          ? SlidersHorizontal
                          : type === 'switch'
                            ? ToggleLeft
                            : type === 'carousel'
                              ? Move
                              : Square;
                  return (
                    <button
                      className="widget-btn"
                      key={type}
                      onClick={() => state.addElement(type)}
                    >
                      <Icon size={13} />
                      {widgetRegistry[type].label}
                    </button>
                  );
                })}
              <button
                className="widget-btn"
                onClick={addGaugeScale}
                title="Add an editable scale made from line and text layers"
              >
                <Circle size={13} /> Gauge scale
              </button>
            </div>
          )}
          <div className="section-title">
            Components{' '}
            <button
              className="icon-btn"
              title="Import component"
              onClick={() => componentFileRef.current?.click()}
            >
              <FolderOpen size={12} />
            </button>
            <input
              ref={componentFileRef}
              hidden
              type="file"
              accept=".json,.vglcomponent.json"
              onChange={(e) => e.target.files?.[0] && importComponent(e.target.files[0])}
            />
          </div>
          <div style={{ padding: '2px 9px 8px' }}>
            <button
              className="widget-btn"
              style={{ width: '100%', justifyContent: 'center' }}
              disabled={!selected}
              onClick={element?.componentId ? updateComponentFromSelection : saveSelectedComponent}
            >
              {element?.componentId
                ? 'Update component from instance'
                : 'Save selection as component'}
            </button>
            {element?.componentId && (
              <button
                className="widget-btn"
                style={{ width: '100%', justifyContent: 'center', marginTop: 5 }}
                onClick={() =>
                  state.mutate((p) => detachComponentInstance(p, screenId, element.id))
                }
              >
                Detach instance
              </button>
            )}
            {project.components.length === 0 && (
              <p className="component-empty">Select layers and save them here to reuse them.</p>
            )}
            {project.components.length > 0 && (
              <p className="component-empty">
                Click a component to add an instance. Use ◇ to edit its source outside the display,
                then select its root and update the component.
              </p>
            )}
            {project.components.map((c) => (
              <div className="layer-row" key={c.id}>
                <button
                  className="name"
                  style={{ background: 'none', border: 0, textAlign: 'left', color: 'inherit' }}
                  onClick={() => addComponentInstance(c)}
                  title="Add an instance to the canvas"
                >
                  {c.name}
                </button>
                <button
                  className="icon-btn component-source-button"
                  title="Place or locate source on canvas"
                  aria-label={`Edit ${c.name} source`}
                  onClick={() => placeComponentSource(c)}
                >
                  ◇
                </button>
                <button
                  className="icon-btn"
                  title="Rename component"
                  aria-label={`Rename ${c.name}`}
                  onClick={async () => {
                    const name = await dialog.prompt({
                      title: 'Rename component',
                      initialValue: c.name,
                      confirmLabel: 'Rename',
                    });
                    if (name)
                      state.mutate((p) => ({
                        ...p,
                        components: p.components.map((item) =>
                          item.id === c.id
                            ? { ...item, name, element: { ...item.element, name } }
                            : item,
                        ),
                      }));
                  }}
                >
                  <span aria-hidden="true">✎</span>
                </button>
                <button
                  className="icon-btn"
                  title="Export component JSON"
                  onClick={() => exportComponent(c)}
                >
                  <Download size={12} />
                </button>
                <button
                  className="icon-btn"
                  title="Remove component"
                  onClick={async () => {
                    if (
                      !(await dialog.confirm({
                        title: `Remove ${c.name}?`,
                        message:
                          'Instances will be detached. Source layers will be removed from the canvas.',
                        confirmLabel: 'Remove component',
                        danger: true,
                      }))
                    )
                      return;
                    state.mutate((p) => removeComponent(p, c.id));
                  }}
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
          <div className="section-title">Project</div>
          <VariablesPanel project={project} />
        </aside>
        <section
          className="canvas-area"
          style={{
            backgroundColor: canvasColor,
            backgroundImage: showDots ? 'radial-gradient(#6d777b 1px, transparent 1px)' : 'none',
            backgroundPosition: `${state.pan.x}px ${state.pan.y}px`,
            backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
          }}
          onPointerDown={(event) => {
            if (
              inspectorTab !== 'design' ||
              preview ||
              (event.target instanceof HTMLElement &&
                event.target.closest('.artboard') &&
                event.button !== 1)
            )
              return;
            if (event.button !== 1 && tool !== 'pan' && !spacePanRef.current) {
              if (event.button === 0 && event.target === event.currentTarget) state.select(null);
              return;
            }
            event.preventDefault();
            canvasPanRef.current = { x: event.clientX, y: event.clientY, pan: state.pan };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const drag = canvasPanRef.current;
            if (drag)
              state.setPan({
                x: drag.pan.x + event.clientX - drag.x,
                y: drag.pan.y + event.clientY - drag.y,
              });
          }}
          onPointerUp={(event) => {
            canvasPanRef.current = null;
            if (event.currentTarget.hasPointerCapture(event.pointerId))
              event.currentTarget.releasePointerCapture(event.pointerId);
          }}
          onPointerCancel={() => {
            canvasPanRef.current = null;
          }}
          onWheel={(event) => {
            if (inspectorTab !== 'design' || preview) return;
            event.preventDefault();
            if (event.ctrlKey || event.metaKey) {
              const next = Math.max(0.2, Math.min(4, zoom * (event.deltaY < 0 ? 1.1 : 0.9))),
                rect = event.currentTarget.getBoundingClientRect(),
                qx = event.clientX - (rect.left + rect.width / 2),
                qy = event.clientY - (rect.top + rect.height / 2);
              state.setPan({
                x: qx - ((qx - state.pan.x) * next) / zoom,
                y: qy - ((qy - state.pan.y) * next) / zoom,
              });
              state.setZoom(next);
            } else
              state.setPan({
                x: state.pan.x - (event.shiftKey ? event.deltaY : event.deltaX),
                y: state.pan.y - (event.shiftKey ? event.deltaX : event.deltaY),
              });
          }}
          onContextMenu={(event) => onCanvasContextMenu(event, null)}
        >
          {inspectorTab === 'prototype' ? (
            graphProject ? (
              <PrototypeCanvas
                project={graphProject}
                activeScreenId={
                  graphProject.screens[
                    graphTargets.findIndex(
                      (item) =>
                        item.pageId === screenId && (!selected || item.frameId === selected),
                    )
                  ]?.id || ''
                }
                onSelectScreen={(id) => {
                  const target = graphTarget(id);
                  if (target) {
                    state.setScreen(target.pageId);
                    state.select(target.frameId || null);
                  }
                }}
                onSelectElement={(id, layerId) => {
                  const target = graphTarget(id);
                  if (target) {
                    state.setScreen(target.pageId);
                    state.select(layerId);
                  }
                }}
                onConnect={connectPrototype}
                onAddScreen={addPrototypeFrame}
                onMoveScreen={(id, position) => {
                  const target = graphTarget(id);
                  if (!target) return;
                  state.mutate((p) => ({
                    ...p,
                    screens: p.screens.map((page) =>
                      page.id !== target.pageId
                        ? page
                        : target.frameId
                          ? {
                              ...page,
                              elements: page.elements.map((item) =>
                                item.id === target.frameId
                                  ? { ...item, prototypePosition: position }
                                  : item,
                              ),
                            }
                          : { ...page, prototypePosition: position },
                    ),
                  }));
                }}
              />
            ) : (
              <div className="center-message">Mark a frame as a device screen to prototype it.</div>
            )
          ) : (
            <SvgArtboard
              tool={tool}
              onToolChange={setTool}
              onContextMenu={onCanvasContextMenu}
              hasContextMenu={!!contextMenu}
            />
          )}
          {!preview && inspectorTab === 'design' && (
            <div
              ref={canvasSettingsRef}
              className="canvas-settings"
              onPointerDown={(event) => event.stopPropagation()}
            >
              <button
                className="pill-btn"
                onClick={() => setCanvasSettings((value) => !value)}
                aria-expanded={canvasSettings}
              >
                <Settings2 size={13} /> Canvas
              </button>
              {canvasSettings && (
                <div className="canvas-settings-panel">
                  <label className="canvas-settings-row">
                    <span>Dot grid</span>
                    <input
                      type="checkbox"
                      checked={showDots}
                      onChange={(event) => {
                        setShowDots(event.target.checked);
                        localStorage.setItem(
                          'visualvgl.canvasPreferences',
                          JSON.stringify({ color: canvasColor, dots: event.target.checked }),
                        );
                      }}
                    />
                  </label>
                  <label className="field-label">Background</label>
                  <ColorField
                    value={canvasColor}
                    onChange={(value) => {
                      setCanvasColor(value);
                      if (/^#[0-9a-f]{6}$/i.test(value))
                        localStorage.setItem(
                          'visualvgl.canvasPreferences',
                          JSON.stringify({ color: value, dots: showDots }),
                        );
                    }}
                  />
                </div>
              )}
            </div>
          )}
          {!preview && inspectorTab === 'design' && (
            <button
              className="workspace-add-frame"
              onPointerDown={(event) => event.stopPropagation()}
              onClick={addDisplayFrame}
            >
              <Plus size={14} /> Add display frame
            </button>
          )}
          {preview && inspectorTab === 'design' && (
            <>
              <div className="preview-bar">SIMULATION · {screen?.name}</div>
              {simPanel && (
                <div className="sim-panel">
                  <h4>Simulation variables</h4>
                  {project.variables
                    .filter((v) => v.category !== 'token')
                    .map((v) => (
                      <div className="sim-variable" key={v.name}>
                        <label>
                          <span>{v.name}</span>
                          <span>{String(state.runtimeVariables[v.name] ?? v.value)}</span>
                        </label>
                        {v.type === 'boolean' ? (
                          <input
                            type="checkbox"
                            checked={!!(state.runtimeVariables[v.name] ?? v.value)}
                            onChange={(e) => state.setVariable(v.name, e.target.checked)}
                          />
                        ) : v.type === 'enum' ? (
                          <select
                            className="field"
                            value={String(state.runtimeVariables[v.name] ?? v.value)}
                            onChange={(e) => state.setVariable(v.name, e.target.value)}
                          >
                            {(v.options || []).map((option) => (
                              <option key={option}>{option}</option>
                            ))}
                          </select>
                        ) : v.type === 'string' ? (
                          <input
                            className="field"
                            value={String(state.runtimeVariables[v.name] ?? v.value)}
                            onChange={(e) => state.setVariable(v.name, e.target.value)}
                          />
                        ) : (
                          <input
                            type="range"
                            min={v.min ?? 0}
                            max={v.max ?? 100}
                            step={v.type === 'integer' ? 1 : 'any'}
                            value={Number(state.runtimeVariables[v.name] ?? v.value)}
                            onChange={(e) => state.setVariable(v.name, Number(e.target.value))}
                          />
                        )}
                      </div>
                    ))}
                  {state.runtimeDiagnostics.length > 0 && (
                    <div className="diagnostics" role="status">
                      <strong>Simulation issues</strong>
                      {state.runtimeDiagnostics.map((message, index) => (
                        <div key={index}>{message}</div>
                      ))}
                    </div>
                  )}
                  <button className="tool" onClick={() => setSimPanel(false)}>
                    Hide panel
                  </button>
                </div>
              )}
            </>
          )}
        </section>
        <aside
          className="inspector"
          style={{ display: uiHidden || !rightOpen ? 'none' : undefined }}
        >
          <div className="inspector-tabs">
            <button
              className={inspectorTab === 'design' ? 'on' : ''}
              onClick={() => setInspectorTab('design')}
            >
              Design
            </button>
            <button
              className={inspectorTab === 'prototype' ? 'on' : ''}
              onClick={() => setInspectorTab('prototype')}
            >
              Prototype
            </button>
          </div>
          <div className="inspector-content">
            {inspectorTab === 'prototype' ? (
              <PrototypePanel
                project={project}
                screenId={screenId}
                element={element}
                onChange={(interactions) => element && change({ interactions })}
                onActionChange={(action) => change({ action: action || undefined })}
              />
            ) : element ? (
              <>
                <div className="inspector-section">
                  <div className="inspector-heading">
                    {selectedIds.length > 1
                      ? `${selectedIds.length} layers selected`
                      : element.name}
                    <Copy size={13} />
                  </div>
                  {selectedIds.length > 1 && (
                    <div className="align-tools">
                      <span>Align</span>
                      {(
                        [
                          ['x', 'start', 'Left'],
                          ['x', 'center', 'Center X'],
                          ['x', 'end', 'Right'],
                          ['y', 'start', 'Top'],
                          ['y', 'center', 'Center Y'],
                          ['y', 'end', 'Bottom'],
                        ] as const
                      ).map(([axis, edge, label]) => (
                        <button
                          className="icon-btn"
                          key={label}
                          title={label}
                          onClick={() => alignSelection(axis, edge)}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                  {element.type === 'line' ? (
                    <>
                      <div className="field-row">
                        {(
                          [
                            ['X', 'x'],
                            ['Y', 'y'],
                          ] as const
                        ).map(([l, k]) => (
                          <NumberScrub
                            key={k}
                            label={l}
                            value={element[k]}
                            onChange={(v) => change({ [k]: v })}
                            onScrubStart={state.beginTransaction}
                            onScrubEnd={state.commitTransaction}
                            onScrubCancel={state.cancelTransaction}
                          />
                        ))}
                      </div>
                      <div className="field-row">
                        <NumberScrub
                          label="Angle"
                          value={Number(lineMetrics(element).angle.toFixed(1))}
                          onChange={(v) => change(lineGeometryPatch(element, { angle: v }))}
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                          step={1}
                        />
                        <NumberScrub
                          label="Length"
                          value={Number(lineMetrics(element).length.toFixed(1))}
                          onChange={(v) => change(lineGeometryPatch(element, { length: v }))}
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                        />
                      </div>
                      <NumberScrub
                        label="Curve"
                        value={Number((element.lineCurve || 0).toFixed(1))}
                        onChange={(v) => change(lineGeometryPatch(element, { curve: v }))}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                        step={1}
                      />
                    </>
                  ) : (
                    <div className="field-row">
                      {(
                        [
                          ['X', 'x'],
                          ['Y', 'y'],
                          ['W', 'w'],
                          ['H', 'h'],
                        ] as const
                      ).map(([l, k]) => (
                        <NumberScrub
                          key={k}
                          label={l}
                          value={element[k]}
                          onChange={(v) => change({ [k]: v })}
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                        />
                      ))}
                    </div>
                  )}
                  <div className="field-row">
                    <NumberScrub
                      label="Rotation"
                      value={element.rotation}
                      onChange={(v) => change({ rotation: v })}
                      onScrubStart={state.beginTransaction}
                      onScrubEnd={state.commitTransaction}
                      onScrubCancel={state.cancelTransaction}
                      step={1}
                    />
                    <NumberScrub
                      label="Opacity"
                      value={element.opacity}
                      onChange={(v) => change({ opacity: v })}
                      onScrubStart={state.beginTransaction}
                      onScrubEnd={state.commitTransaction}
                      onScrubCancel={state.cancelTransaction}
                      step={0.1}
                      min={0}
                      max={1}
                    />
                  </div>
                </div>
                {element.type === 'path' && (
                  <div className="inspector-section">
                    <div className="inspector-heading">
                      Vector geometry{' '}
                      <button
                        className="pill-btn"
                        onClick={() => setTool(tool === 'nodes' ? 'select' : 'nodes')}
                      >
                        {tool === 'nodes' ? 'Done' : 'Edit nodes'}
                      </button>
                    </div>
                    <div className="field-row">
                      <span className="field-label">
                        {element.pathNodes?.length || 0} Bézier anchors
                      </span>
                      <label className="field-label">
                        <input
                          type="checkbox"
                          checked={!!element.closed}
                          onChange={(e) =>
                            change({
                              closed: e.target.checked,
                              pathData: element.pathNodes
                                ? pathFromNodes(element.pathNodes, e.target.checked)
                                : element.pathData,
                            })
                          }
                        />{' '}
                        Close path
                      </label>
                    </div>
                    <label className="field-label">SVG path data</label>
                    <textarea
                      className="field"
                      rows={4}
                      style={{
                        height: 78,
                        padding: 7,
                        fontFamily: 'ui-monospace,monospace',
                        resize: 'vertical',
                      }}
                      value={element.pathData || ''}
                      onChange={(e) => change({ pathData: e.target.value, pathNodes: undefined })}
                    />
                    <span className="field-label">
                      Local SVG path coordinates. Use M, L, Q, C and Z commands.
                    </span>
                  </div>
                )}
                {element.frameShape && (
                  <div className="inspector-section">
                    <div className="inspector-heading">Frame</div>
                    <label className="field-label">Use as</label>
                    <select
                      className="field"
                      value={element.frameRole || 'design'}
                      onChange={(event) =>
                        change({ frameRole: event.target.value as 'design' | 'screen' })
                      }
                    >
                      <option value="design">Design frame</option>
                      <option value="screen">Device screen</option>
                    </select>
                    <label className="field-label" style={{ marginTop: 8 }}>
                      Shape
                    </label>
                    <select
                      className="field"
                      value={element.frameShape}
                      onChange={(event) =>
                        change({
                          frameShape: event.target.value as 'rectangular' | 'rounded' | 'circular',
                        })
                      }
                    >
                      <option value="rectangular">Rectangle</option>
                      <option value="rounded">Rounded rectangle</option>
                      <option value="circular">Circular</option>
                    </select>
                    <p className="component-empty">
                      {element.frameRole === 'screen'
                        ? 'This frame is available as a prototype destination.'
                        : 'Design-only frame; excluded from device output.'}
                    </p>
                    {element.frameRole === 'screen' && (
                      <button
                        className="pill-btn"
                        style={{ marginTop: 8 }}
                        onClick={() =>
                          state.mutate((p) => ({
                            ...p,
                            startScreenId: screenId,
                            startFrameId: element.id,
                          }))
                        }
                      >
                        {project.startScreenId === screenId && project.startFrameId === element.id
                          ? 'Starting frame'
                          : 'Set as starting frame'}
                      </button>
                    )}
                  </div>
                )}
                {element.type === 'arc' && (
                  <div className="inspector-section">
                    <div className="inspector-heading">Arc geometry</div>
                    <div className="field-row">
                      <div className="field-wrap">
                        <label className="field-label">Start angle °</label>
                        <NumberScrub
                          label="Start angle"
                          value={element.arcStartAngle ?? 135}
                          onChange={(value) =>
                            change({ arcStartAngle: ((value % 360) + 360) % 360 })
                          }
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                          step={5}
                        />
                      </div>
                      <div className="field-wrap">
                        <label className="field-label">End angle °</label>
                        <NumberScrub
                          label="End angle"
                          value={element.arcEndAngle ?? 45}
                          onChange={(value) => change({ arcEndAngle: ((value % 360) + 360) % 360 })}
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                          step={5}
                        />
                      </div>
                    </div>
                    <div className="field-row">
                      <NumberScrub
                        label="Range min"
                        value={element.arcRangeMin ?? 0}
                        onChange={(value) => change({ arcRangeMin: value })}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                      <NumberScrub
                        label="Range max"
                        value={element.arcRangeMax ?? 100}
                        onChange={(value) =>
                          change({ arcRangeMax: Math.max((element.arcRangeMin ?? 0) + 1, value) })
                        }
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                    </div>
                    <div className="field-row">
                      <NumberScrub
                        label="Track width"
                        value={element.arcLineWidth ?? 12}
                        onChange={(value) => change({ arcLineWidth: Math.max(1, value) })}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                      <label className="field-label">
                        <input
                          type="checkbox"
                          checked={!!element.arcShowValue}
                          onChange={(event) => change({ arcShowValue: event.target.checked })}
                        />{' '}
                        Show bound value
                      </label>
                    </div>
                    <label className="field-label">Stroke caps</label>
                    <select
                      className="field"
                      value={element.arcCap ?? 'round'}
                      onChange={(event) =>
                        change({ arcCap: event.target.value as 'butt' | 'round' })
                      }
                    >
                      <option value="round">Round</option>
                      <option value="butt">Butt</option>
                    </select>
                  </div>
                )}
                <div className="inspector-section">
                  <div className="inspector-heading">Appearance</div>
                  {element.type === 'line' ? (
                    <>
                      <label className="field-label">Stroke color</label>
                      <ColorField
                        value={element.stroke === '#00000000' ? element.fill : element.stroke}
                        onChange={(value) => change({ stroke: value, fill: '#00000000' })}
                      />
                    </>
                  ) : element.type === 'arc' ? (
                    <>
                      <label className="field-label">Indicator color</label>
                      <ColorTokenField
                        value={element.fill}
                        binding={element.fillVariable}
                        variables={project.variables}
                        onColor={(value) => change({ fill: value, fillGradient: undefined })}
                        onBind={(name) => change({ fillVariable: name, fillGradient: undefined })}
                        onCreate={createColorToken}
                        onDetach={(value) =>
                          change({ fill: value, fillVariable: undefined, fillGradient: undefined })
                        }
                      />
                      <div className="field-label" style={{ marginTop: 6 }}>
                        LVGL 9.2.2 arcs use solid track and indicator colors. Gradient fill is not
                        supported.
                      </div>
                      {element.fillGradient && (
                        <div className="diagnostics" style={{ marginTop: 7 }}>
                          This imported arc has unsupported gradient data. The preview and LVGL
                          export use its solid color.
                          <button
                            className="pill-btn"
                            style={{ marginTop: 7 }}
                            onClick={() => change({ fillGradient: undefined })}
                          >
                            Remove unsupported gradient
                          </button>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      {!element.fillVariable && (
                        <FillEditor
                          fill={element.fill}
                          gradient={element.fillGradient}
                          onChange={(fill, fillGradient) => change({ fill, fillGradient })}
                        />
                      )}
                      <ColorTokenField
                        value={element.fill}
                        binding={element.fillVariable}
                        variables={project.variables}
                        onColor={(value) => change({ fill: value, fillGradient: undefined })}
                        onBind={(name) => change({ fillVariable: name, fillGradient: undefined })}
                        onCreate={createColorToken}
                        onDetach={(value) =>
                          change({ fill: value, fillVariable: undefined, fillGradient: undefined })
                        }
                        showCustomPicker={false}
                      />
                    </>
                  )}
                  {element.type === 'switch' ? (
                    <>
                      <div className="field-row" style={{ marginTop: 8 }}>
                        <div className="field-wrap">
                          <label className="field-label">On track fill</label>
                          <ColorField
                            compact
                            value={element.onFill || '#b5ec64'}
                            onChange={(value) => change({ onFill: value })}
                          />
                        </div>
                        <div className="field-wrap">
                          <label className="field-label">Off knob fill</label>
                          <ColorField
                            compact
                            value={element.knobFill || '#dbe0e1'}
                            onChange={(value) => change({ knobFill: value })}
                          />
                        </div>
                      </div>
                      <div className="field-row">
                        <div className="field-wrap">
                          <label className="field-label">On knob fill</label>
                          <ColorField
                            compact
                            value={element.activeKnobFill || '#253314'}
                            onChange={(value) => change({ activeKnobFill: value })}
                          />
                        </div>
                        <div className="field-wrap">
                          <label className="field-label">Style</label>
                          <select
                            className="field small-field"
                            value={element.switchVariant || 'pill'}
                            onChange={(e) =>
                              change({
                                switchVariant: e.target.value as 'pill' | 'square' | 'outline',
                              })
                            }
                          >
                            <option value="pill">Pill</option>
                            <option value="square">Square</option>
                            <option value="outline">Outline</option>
                          </select>
                        </div>
                      </div>
                    </>
                  ) : element.type === 'button' ? (
                    <div style={{ marginTop: 8 }}>
                      <label className="field-label">Pressed fill</label>
                      <ColorField
                        value={element.pressedFill || '#95ca4c'}
                        onChange={(value) => change({ pressedFill: value })}
                      />
                    </div>
                  ) : null}
                  {element.type === 'line' ? (
                    <>
                      <div className="field-row" style={{ marginTop: 8 }}>
                        <NumberScrub
                          label="Stroke width"
                          value={element.strokeWidth}
                          onChange={(v) => change({ strokeWidth: Math.max(0.25, v) })}
                          onScrubStart={state.beginTransaction}
                          onScrubEnd={state.commitTransaction}
                          onScrubCancel={state.cancelTransaction}
                          step={0.5}
                          min={0.25}
                        />
                        <div className="field-wrap">
                          <label className="field-label">Stroke style</label>
                          <select
                            className="field small-field"
                            value={element.strokeStyle || 'solid'}
                            onChange={(e) =>
                              change({
                                strokeStyle: e.target.value as 'solid' | 'dashed' | 'dotted',
                              })
                            }
                          >
                            <option value="solid">Solid</option>
                            <option value="dashed">Dashed</option>
                            <option value="dotted">Dotted</option>
                          </select>
                        </div>
                      </div>
                      <div className="field-row">
                        <div className="field-wrap">
                          <label className="field-label">End cap</label>
                          <select
                            className="field"
                            value={element.lineCap || 'round'}
                            onChange={(e) =>
                              change({ lineCap: e.target.value as 'butt' | 'round' | 'square' })
                            }
                          >
                            <option value="butt">Butt</option>
                            <option value="round">Round</option>
                            <option value="square">Square</option>
                          </select>
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="field-row" style={{ marginTop: 8 }}>
                      <NumberScrub
                        label={element.type === 'switch' ? 'Track radius' : 'Corner radius'}
                        value={element.radius}
                        onChange={(v) => change({ radius: v })}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                      <div className="field-wrap">
                        <label className="field-label">Stroke</label>
                        <ColorField
                          compact
                          value={element.stroke}
                          onChange={(value) => change({ stroke: value })}
                        />
                      </div>
                    </div>
                  )}
                </div>
                {element.type === 'text' || element.type === 'button' ? (
                  <div className="inspector-section">
                    <div className="inspector-heading">Typography</div>
                    <label className="field-label">Text</label>
                    <input
                      className="field"
                      value={element.text}
                      onChange={(e) => change({ text: e.target.value })}
                    />
                    <div className="field-row" style={{ marginTop: 8 }}>
                      <NumberScrub
                        label="Size"
                        value={element.fontSize}
                        onChange={(v) => change({ fontSize: v })}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                      <div className="field-wrap">
                        <label className="field-label">Font</label>
                        <select className="field">
                          <option>Montserrat</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ) : null}
                {['arc', 'slider', 'switch', 'text'].includes(element.type) ? (
                  <div className="inspector-section">
                    <div className="inspector-heading">Data binding</div>
                    <label className="field-label">Variable</label>
                    <select
                      className="field"
                      value={element.variable || ''}
                      onChange={(e) => {
                        const variable = project.variables.find(
                          (item) => item.name === e.target.value,
                        );
                        change({
                          variable: e.target.value || undefined,
                          ...(!variable || !['integer', 'float'].includes(variable.type)
                            ? { bindingMap: undefined, numberFormat: undefined }
                            : {}),
                        });
                      }}
                    >
                      <option value="">None</option>
                      {project.variables
                        .filter((v) => v.category !== 'token')
                        .filter((v) =>
                          element.type === 'switch'
                            ? v.type === 'boolean'
                            : element.type === 'arc' || element.type === 'slider'
                              ? v.type === 'integer' || v.type === 'float'
                              : true,
                        )
                        .map((v) => (
                          <option key={v.name}>{v.name}</option>
                        ))}
                    </select>
                    {element.variable &&
                      ['text', 'arc'].includes(element.type) &&
                      (() => {
                        const variable = project.variables.find((v) => v.name === element.variable);
                        return variable &&
                          (variable.type === 'integer' || variable.type === 'float') ? (
                          <NumericBindingEditor
                            element={element}
                            variable={variable}
                            onChange={change}
                            onStart={state.beginTransaction}
                            onEnd={state.commitTransaction}
                            onCancel={state.cancelTransaction}
                          />
                        ) : null;
                      })()}
                  </div>
                ) : null}
                {element.type === 'button' ? (
                  <div className="inspector-section">
                    <div className="inspector-heading">Interaction</div>
                    <label className="field-label">Legacy page navigation</label>
                    <select
                      className="field"
                      value={element.action || ''}
                      onChange={(e) => change({ action: e.target.value })}
                    >
                      <option value="">No action</option>
                      {project.screens
                        .filter((s) => s.id !== screenId && !!findPrototypeTarget(project, s.id))
                        .map((s) => (
                          <option key={s.id}>{s.name}</option>
                        ))}
                    </select>
                  </div>
                ) : null}
                {element.type === 'carousel' && (
                  <div className="inspector-section">
                    <div className="inspector-heading">Wheel selector</div>
                    <button
                      className="pill-btn"
                      style={{ width: '100%', justifyContent: 'center', marginBottom: 8 }}
                      onClick={async () => {
                        if (
                          await dialog.confirm({
                            title: 'Convert wheel to layers?',
                            message:
                              'Scrolling, binding, and interactions will be removed. Undo restores the wheel.',
                            confirmLabel: 'Convert to layers',
                          })
                        )
                          detachWheel();
                      }}
                    >
                      Convert to editable layers
                    </button>
                    <label className="field-label">Items · one per line</label>
                    <textarea
                      className="field"
                      rows={5}
                      value={(
                        element.carouselItems || ['Drive', 'Comfort', 'Display', 'Sound', 'System']
                      ).join('\n')}
                      onChange={(event) =>
                        change({ carouselItems: event.target.value.split('\n').filter(Boolean) })
                      }
                    />
                    <div className="field-row" style={{ marginTop: 8 }}>
                      <NumberScrub
                        label="Item spacing"
                        value={element.carouselItemSpacing ?? 38}
                        onChange={(value) => change({ carouselItemSpacing: Math.max(12, value) })}
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                      />
                      <NumberScrub
                        label="Scale falloff"
                        value={element.carouselScaleFalloff ?? 0.16}
                        onChange={(value) =>
                          change({ carouselScaleFalloff: Math.max(0, Math.min(0.4, value)) })
                        }
                        onScrubStart={state.beginTransaction}
                        onScrubEnd={state.commitTransaction}
                        onScrubCancel={state.cancelTransaction}
                        step={0.02}
                        min={0}
                        max={0.4}
                      />
                    </div>
                    <NumberScrub
                      label="Opacity falloff"
                      value={element.carouselOpacityFalloff ?? 0.28}
                      onChange={(value) =>
                        change({ carouselOpacityFalloff: Math.max(0, Math.min(0.6, value)) })
                      }
                      onScrubStart={state.beginTransaction}
                      onScrubEnd={state.commitTransaction}
                      onScrubCancel={state.cancelTransaction}
                      step={0.02}
                      min={0}
                      max={0.6}
                    />
                    <div className="field-label">
                      In Preview, drag vertically to snap between centered items. Bind an integer
                      variable to expose selection state.
                    </div>
                  </div>
                )}
                <InteractionEditor
                  element={element}
                  project={project}
                  screenId={screenId}
                  onChange={(interactions) => change({ interactions })}
                />
                <div className="inspector-section">
                  <button
                    className="pill-btn"
                    style={{ width: '100%', justifyContent: 'center', color: '#db8585' }}
                    onClick={deleteSelection}
                  >
                    <Trash2 size={13} /> Delete layer
                  </button>
                </div>
              </>
            ) : screen?.kind === 'workspace' ? (
              <div style={{ paddingTop: 18 }}>
                <div className="inspector-heading">Design workspace</div>
                <p className="component-empty">
                  Create and organize layers here. This page is not exported as a device screen.
                </p>
              </div>
            ) : (
              <div style={{ paddingTop: 18 }}>
                <div className="inspector-heading">Display</div>
                <div className="field-row">
                  <div className="field-wrap">
                    <label className="field-label">Width</label>
                    <input
                      className="field"
                      type="number"
                      value={project.display.width}
                      onChange={(e) =>
                        state.mutate((p) => ({
                          ...p,
                          display: { ...p.display, width: +e.target.value },
                        }))
                      }
                    />
                  </div>
                  <div className="field-wrap">
                    <label className="field-label">Height</label>
                    <input
                      className="field"
                      type="number"
                      value={project.display.height}
                      onChange={(e) =>
                        state.mutate((p) => ({
                          ...p,
                          display: { ...p.display, height: +e.target.value },
                        }))
                      }
                    />
                  </div>
                </div>
                <label className="field-label">Shape</label>
                <select
                  className="field"
                  value={project.display.shape}
                  onChange={(e) =>
                    state.mutate((p) => ({
                      ...p,
                      display: { ...p.display, shape: e.target.value as any },
                    }))
                  }
                >
                  <option value="rectangular">Rectangular</option>
                  <option value="rounded">Rounded</option>
                  <option value="circular">Circular</option>
                </select>
              </div>
            )}
          </div>
        </aside>
        {!uiHidden && leftOpen && (
          <PanelResizeHandle
            side="left"
            width={leftWidth}
            limit={600}
            onChange={(value) =>
              setLeftWidth(
                Math.min(
                  value,
                  Math.max(180, window.innerWidth - (rightOpen ? rightWidth : 0) - 320),
                ),
              )
            }
          />
        )}
        {!uiHidden && rightOpen && (
          <PanelResizeHandle
            side="right"
            width={rightWidth}
            limit={600}
            onChange={(value) =>
              setRightWidth(
                Math.min(
                  value,
                  Math.max(180, window.innerWidth - (leftOpen ? leftWidth : 0) - 320),
                ),
              )
            }
          />
        )}
      </div>
      <footer className="statusbar">
        <span>
          {screen?.kind === 'workspace'
            ? 'Design workspace'
            : `${project.display.width} × ${project.display.height} px · ${project.display.shape} display`}
        </span>
        <span>
          {preview
            ? 'Simulation running'
            : tool === 'path'
              ? 'Pen · click anchors, drag handles, tap last point or Escape to finish'
              : tool === 'polygon'
                ? 'Polygon · click vertices, tap last point or Escape to finish'
                : tool === 'nodes'
                  ? 'Node editing · Shift snaps handles, Option/Alt breaks them'
                  : `${screen?.elements.length || 0} layers`}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="icon-btn" onClick={() => state.setZoom(Math.max(0.25, zoom - 0.1))}>
            <ZoomOut size={13} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button className="icon-btn" onClick={() => state.setZoom(Math.min(1.5, zoom + 0.1))}>
            <ZoomIn size={13} />
          </button>
        </div>
      </footer>
      {showLibrary && (
        <ProjectLibrary
          activeId={activeLocalId}
          onOpen={openProject}
          onDuplicate={duplicateProject}
          onRename={renameProject}
          onDelete={deleteProject}
          onClose={() => setShowLibrary(false)}
        />
      )}
      {showNew && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Create a display project</h2>
            <p>Set a project name and target screen profile.</p>
            <label className="field-label">Project name</label>
            <input className="field" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <div className="field-row" style={{ marginTop: 12 }}>
              <div>
                <label className="field-label">Width (px)</label>
                <input
                  className="field"
                  type="number"
                  value={dim.width}
                  onChange={(e) => setDim({ ...dim, width: +e.target.value })}
                />
              </div>
              <div>
                <label className="field-label">Height (px)</label>
                <input
                  className="field"
                  type="number"
                  value={dim.height}
                  onChange={(e) => setDim({ ...dim, height: +e.target.value })}
                />
              </div>
            </div>
            <label className="field-label">Display shape</label>
            <select
              className="field"
              value={shape}
              onChange={(e) => setShape(e.target.value as any)}
            >
              <option value="circular">Circular</option>
              <option value="rectangular">Rectangular</option>
              <option value="rounded">Rounded rectangle</option>
            </select>
            <div className="modal-actions">
              <button className="pill-btn" onClick={() => setShowNew(false)}>
                Cancel
              </button>
              <button
                className="pill-btn primary"
                onClick={() => {
                  const p = {
                    ...starterProject,
                    name: newName,
                    display: { ...starterProject.display, ...dim, shape },
                    screens: [
                      {
                        id: uid(),
                        name: 'Page 1',
                        kind: 'screen' as const,
                        frameMode: 'none' as const,
                        elements: [],
                      },
                    ],
                    variables: [],
                    components: [],
                    startScreenId: undefined,
                  };
                  void createProject(p)
                    .then(() => setShowNew(false))
                    .catch((error) =>
                      dialog.notice({ title: 'Could not create project', message: String(error) }),
                    );
                }}
              >
                Create project
              </button>
            </div>
          </div>
        </div>
      )}
      {showReset && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Clear local project data?</h2>
            <p>
              This deletes VisuaLGVL’s IndexedDB database in this browser and resets the editor to a
              fresh starter project. Export any work you want to keep first.
            </p>
            <div className="modal-actions">
              <button className="pill-btn" onClick={() => setShowReset(false)}>
                Cancel
              </button>
              <button
                className="pill-btn"
                style={{ color: '#f09898', borderColor: '#684346' }}
                onClick={resetLocalData}
              >
                <Trash2 size={13} /> Clear local data
              </button>
            </div>
          </div>
        </div>
      )}
      {recoveryRequired && (
        <div className="modal-backdrop">
          <div className="modal">
            <h2>Saved project needs recovery</h2>
            <p>
              The saved data could not be read. Download a copy before resetting local data.
              Autosave is paused.
            </p>
            <div className="modal-actions">
              <button
                className="pill-btn"
                onClick={async () =>
                  download(
                    'visualvgl-recovery.json',
                    JSON.stringify(await readSavedProject(), null, 2),
                    'application/json',
                  )
                }
              >
                Download saved data
              </button>
              <button
                className="pill-btn"
                onClick={() => {
                  setRecoveryRequired(false);
                  setShowReset(true);
                }}
              >
                Reset local data…
              </button>
            </div>
          </div>
        </div>
      )}
      {showExport && (
        <ExportDialog
          project={project}
          onClose={() => setShowExport(false)}
          onLocate={(pageId, layerId) => {
            state.setScreen(pageId);
            state.select(layerId);
            setInspectorTab('design');
            setShowExport(false);
          }}
        />
      )}
      {contextMenu &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="canvas-context-menu"
            role="menu"
            tabIndex={-1}
            style={{
              left: Math.max(4, Math.min(contextMenu.x, window.innerWidth - 228)),
              top: Math.max(4, Math.min(contextMenu.y, window.innerHeight - 410)),
            }}
            onPointerDown={(event) => event.stopPropagation()}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                setContextMenu(null);
              }
            }}
          >
            {contextItem(uiHidden ? 'Show UI' : 'Hide UI', 'Tab', 'toggleUi')}
            <div className="context-separator" />
            {contextItem('Select all', '⌘A', 'selectAll', !screen?.elements.length)}
            <div className="context-separator" />
            {contextItem('Copy', '⌘C', 'copy', !selectedIds.length)}
            {contextItem('Cut', '⌘X', 'cut', !selectedIds.length)}
            {contextItem('Paste', '⌘V', 'paste', !clipboardRef.current)}
            {contextItem('Duplicate', '⌘D', 'duplicate', !selectedIds.length)}
            <div className="context-separator" />
            {contextItem('Group selection', '⌘G', 'group', selectedIds.length < 2)}
            {contextItem('Ungroup', '⇧⌘G', 'ungroup', element?.type !== 'group')}
            {contextItem('Bring to front', '', 'front', !selectedIds.length)}
            {contextItem('Send to back', '', 'back', !selectedIds.length)}
            <div className="context-separator" />
            {contextItem(
              selectedIds.some(
                (id) => screen?.elements.find((item) => item.id === id)?.visible === false,
              )
                ? 'Show layers'
                : 'Hide layers',
              '',
              'visibility',
              !selectedIds.length,
            )}
            {contextItem(
              selectedIds.some(
                (id) => screen?.elements.find((item) => item.id === id)?.locked === false,
              )
                ? 'Lock layers'
                : 'Unlock layers',
              '',
              'lock',
              !selectedIds.length,
            )}
            {contextItem('Delete', '⌫', 'delete', !selectedIds.length, true)}
          </div>,
          document.body,
        )}
    </main>
  );
}
