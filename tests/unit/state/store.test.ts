import { beforeEach, describe, expect, it } from 'vitest';
import { starterProject } from '../../../src/application/project/schema';
import { useEditor } from '../../../src/application/state/store';

describe('editor transactions and selection', () => {
  beforeEach(() => useEditor.getState().setProject(structuredClone(starterProject)));
  it('exits preview and clears its frame when opening another project', () => {
    const state = useEditor.getState();
    state.setPreview(true);
    state.setPreviewTarget('screen-1', 'old-frame');
    state.setProject(structuredClone(starterProject));
    expect(useEditor.getState()).toMatchObject({ preview: false, previewFrameId: null });
  });
  it('creates frameless workspaces by default and device screens explicitly', () => {
    const editor = useEditor.getState();
    editor.addScreen();
    expect(useEditor.getState().project.screens.at(-1)?.kind).toBe('workspace');
    editor.addScreen('screen');
    expect(useEditor.getState().project.screens.at(-1)?.kind).toBe('screen');
  });
  it('keeps a frame’s geometry independent of its child bounds', () => {
    const project = structuredClone(starterProject),
      child = project.screens[0].elements[0],
      frame = {
        ...child,
        id: 'frame',
        type: 'group' as const,
        frameShape: 'rectangular' as const,
        x: 0,
        y: 0,
        w: 400,
        h: 300,
      };
    child.parentId = 'frame';
    project.screens[0].elements.unshift(frame);
    useEditor.getState().setProject(project);
    useEditor.getState().updateElement(child.id, { x: 22 });
    const result = useEditor
      .getState()
      .project.screens[0].elements.find((item) => item.id === 'frame')!;
    expect([result.x, result.y, result.w, result.h]).toEqual([0, 0, 400, 300]);
  });
  it('starts preview from the current variable defaults', () => {
    useEditor.getState().mutate((project) => ({
      ...project,
      variables: project.variables.map((variable) =>
        variable.name === 'level' ? { ...variable, value: 42 } : variable,
      ),
    }));
    useEditor.getState().setPreview(true);
    expect(useEditor.getState().runtimeVariables.level).toBe(42);
    useEditor.getState().setPreview(false);
  });
  it('clamps simulation changes and rejects non-finite values', () => {
    useEditor.getState().setVariable('level', 300);
    expect(useEditor.getState().runtimeVariables.level).toBe(100);
    useEditor.getState().setVariable('level', NaN);
    expect(useEditor.getState().runtimeVariables.level).toBe(100);
    expect(useEditor.getState().runtimeDiagnostics.at(-1)).toContain('valid integer');
  });
  it('adds widgets inside the selected frame and exposes their parent relationship', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0],
      frame = {
        ...base,
        id: 'frame',
        type: 'group' as const,
        frameShape: 'rectangular' as const,
        x: 800,
        y: 200,
        w: 400,
        h: 300,
      };
    project.screens[0].elements = [frame];
    useEditor.getState().setProject(project);
    useEditor.getState().select('frame');
    useEditor.getState().addElement('button');
    const button = useEditor
      .getState()
      .project.screens[0].elements.find((item) => item.type === 'button')!;
    expect(button.parentId).toBe('frame');
    expect(button.x).toBeGreaterThan(800);
    expect(button.y).toBeGreaterThan(200);
  });
  it('commits a drag as one undo operation', () => {
    const before = useEditor.getState().project.screens[0].elements[0];
    const editor = useEditor.getState();
    editor.beginTransaction();
    useEditor.getState().updateElement(before.id, { x: 10 });
    useEditor.getState().updateElement(before.id, { x: 20 });
    useEditor.getState().commitTransaction();
    expect(useEditor.getState().undoStack).toHaveLength(1);
    useEditor.getState().undo();
    expect(useEditor.getState().project.screens[0].elements[0].x).toBe(before.x);
  });
  it('cancels an unmoved or cancelled transform without adding history', () => {
    const before = useEditor.getState().project.screens[0].elements[0];
    useEditor.getState().beginTransaction();
    useEditor.getState().updateElement(before.id, { x: 22 });
    useEditor.getState().cancelTransaction();
    expect(useEditor.getState().project.screens[0].elements[0].x).toBe(before.x);
    expect(useEditor.getState().undoStack).toHaveLength(0);
  });
  it('supports additive selection with shift-click semantics', () => {
    const [a, b] = useEditor.getState().project.screens[0].elements;
    useEditor.getState().select(a.id);
    useEditor.getState().toggleSelection(b.id);
    expect(useEditor.getState().selectedIds).toEqual([a.id, b.id]);
    useEditor.getState().toggleSelection(a.id);
    expect(useEditor.getState().selectedIds).toEqual([b.id]);
  });
  it('renames screens and reorders the page list without changing screen identity', () => {
    const editor = useEditor.getState();
    editor.addScreen();
    const second = useEditor.getState().screenId;
    editor.renameScreen('screen-1', 'Gauge');
    editor.moveScreen(second, 0);
    const screens = useEditor.getState().project.screens;
    expect(screens.map((screen) => screen.id)).toEqual([second, 'screen-1']);
    expect(screens[1].name).toBe('Gauge');
    expect(useEditor.getState().screenId).toBe(second);
  });
  it('updates legacy navigation in component definitions and instance overrides', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
    project.components = [
      {
        id: 'c',
        name: 'Control',
        element: { ...base, id: 'root', type: 'group', action: 'Settings' },
        elements: [{ ...base, id: 'child', parentId: 'root', action: 'Settings' }],
        properties: {},
      },
    ];
    project.screens[0].elements[0].overrides = { action: 'Settings' };
    useEditor.getState().setProject(project);
    useEditor.getState().renameScreen('settings', 'Options');
    const updated = useEditor.getState().project;
    expect(updated.components[0].element.action).toBe('Options');
    expect(updated.components[0].elements?.[0].action).toBe('Options');
    expect(updated.screens[0].elements[0].overrides?.action).toBe('Options');
    useEditor.getState().renameScreen('missing', 'Broken');
    expect(useEditor.getState().project).toEqual(updated);
  });
  it('preserves the initial screen and legacy navigation when pages are reordered and renamed', () => {
    const project = structuredClone(starterProject);
    project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
    useEditor.getState().setProject(project);
    useEditor.getState().moveScreen('settings', 0);
    expect(useEditor.getState().project.startScreenId).toBe('screen-1');
    useEditor.getState().renameScreen('settings', 'Options');
    expect(
      useEditor
        .getState()
        .project.screens.find((screen) => screen.id === 'screen-1')!
        .elements.find((element) => element.id === 'el-btn')!.action,
    ).toBe('Options');
  });
  it('reorders a group as a contiguous layer subtree', () => {
    const project = structuredClone(starterProject),
      [title, arc, button] = project.screens[0].elements;
    title.parentId = 'g';
    const group = {
      ...title,
      id: 'g',
      name: 'Group',
      type: 'group' as const,
      parentId: undefined,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      fill: '#00000000',
      stroke: '#00000000',
      strokeWidth: 0,
    };
    project.screens[0].elements.unshift(group);
    useEditor.getState().setProject(project);
    useEditor.getState().moveLayer('g', 'front');
    const ordered = useEditor.getState().project.screens[0].elements;
    expect(ordered.slice(-2).map((element) => element.id)).toEqual(['g', title.id]);
    expect(ordered.at(-3)?.id).toBe(button.id);
    expect(arc.id).not.toBe(title.id);
  });
  it('moves frame descendants when its position is edited and undoes atomically', () => {
    const project = structuredClone(starterProject),
      child = project.screens[0].elements[0];
    const frame = {
      ...child,
      id: 'frame',
      type: 'group' as const,
      frameShape: 'rectangular' as const,
      x: 10,
      y: 20,
      w: 480,
      h: 480,
    };
    child.parentId = frame.id;
    project.screens[0].elements.unshift(frame);
    useEditor.getState().setProject(project);
    useEditor.getState().updateElement('frame', { x: 60, y: 50 });
    let layers = useEditor.getState().project.screens[0].elements;
    expect(layers.find((item) => item.id === child.id)?.x).toBe(child.x + 50);
    expect(layers.find((item) => item.id === child.id)?.y).toBe(child.y + 30);
    useEditor.getState().undo();
    layers = useEditor.getState().project.screens[0].elements;
    expect(layers.find((item) => item.id === child.id)?.x).toBe(child.x);
  });
  it('resizes and rotates descendants when group geometry changes', () => {
    const project = structuredClone(starterProject),
      child = project.screens[0].elements[0];
    const frame = {
      ...child,
      id: 'frame',
      type: 'group' as const,
      frameShape: 'rectangular' as const,
      x: 0,
      y: 0,
      w: 200,
      h: 200,
    };
    child.parentId = frame.id;
    child.x = 20;
    child.y = 20;
    child.w = 40;
    child.h = 20;
    project.screens[0].elements.unshift(frame);
    useEditor.getState().setProject(project);
    useEditor.getState().updateElement('frame', { w: 400, h: 400 });
    let result = useEditor
      .getState()
      .project.screens[0].elements.find((item) => item.id === child.id)!;
    expect(result).toMatchObject({ x: 40, y: 40, w: 80, h: 40 });
    useEditor.getState().updateElement('frame', { rotation: 90 });
    result = useEditor.getState().project.screens[0].elements.find((item) => item.id === child.id)!;
    expect(result.x).toBeCloseTo(300);
    expect(result.y).toBeCloseTo(60);
    expect(result.rotation).toBe(90);
  });
  it('updates a grouped transform atomically and recalculates group bounds', () => {
    const project = structuredClone(starterProject),
      [first, second] = project.screens[0].elements;
    first.parentId = 'g';
    second.parentId = 'g';
    const group = {
      ...first,
      id: 'g',
      name: 'Gauge group',
      type: 'group' as const,
      parentId: undefined,
      x: 0,
      y: 0,
      w: 1,
      h: 1,
      fill: '#00000000',
      stroke: '#00000000',
      strokeWidth: 0,
    };
    project.screens[0].elements.unshift(group);
    useEditor.getState().setProject(project);
    const editor = useEditor.getState();
    editor.beginTransaction();
    editor.updateElements([
      { id: first.id, patch: { x: 200, y: 100 } },
      { id: second.id, patch: { x: 220, y: 150 } },
    ]);
    editor.commitTransaction();
    const state = useEditor.getState(),
      bounds = state.project.screens[0].elements.find((element) => element.id === 'g')!;
    expect(bounds.x).toBe(200);
    expect(bounds.y).toBe(100);
    expect(bounds.w).toBe(190);
    expect(bounds.h).toBe(200);
    expect(state.undoStack).toHaveLength(1);
    state.undo();
    expect(
      useEditor.getState().project.screens[0].elements.find((element) => element.id === 'g')!.x,
    ).toBe(0);
  });
});
