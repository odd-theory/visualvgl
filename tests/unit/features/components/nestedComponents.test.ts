import { describe, expect, it } from 'vitest';
import {
  parseProject,
  ProjectSchema,
  starterProject,
} from '../../../../src/application/project/schema';
import {
  createComponentFromSelection,
  instantiateComponent,
  removeComponent,
  resolveComponentElement,
  updateComponentFromInstance,
} from '../../../../src/application/features/components/componentLibrary';
import {
  exposeComponentProperty,
  readComponentProperty,
  resetComponentProperty,
  setComponentProperty,
} from '../../../../src/application/features/components/componentProperties';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import { executeInteractions } from '../../../../src/application/features/simulation/interactionRuntime';

describe('nested single-layer components', () => {
  it('remaps nested instance interaction overrides to each outer instance', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const inner = {
      id: 'inner',
      name: 'Inner',
      element: { ...base, id: 'inner-root', type: 'button' as const },
      properties: {},
    };
    project.components = [inner];
    let index = 0;
    const uid = () => `nested-${++index}`;
    const [original] = instantiateComponent(inner, 0, 0, uid, 'Nested');
    const target = { ...base, id: 'target', name: 'Target', type: 'rect' as const, visible: true };
    original.overrides = {
      interactions: [
        {
          id: 'hide',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVisibility', elementId: target.id, visible: false }],
        },
      ],
    };
    const outer = createComponentFromSelection(
      [original, target],
      [original.id, target.id],
      'Outer',
      uid,
      project.components,
    );
    project.components.push(outer);
    const first = instantiateComponent(outer, 0, 0, uid, 'First');
    const second = instantiateComponent(outer, 200, 0, uid, 'Second');
    project.screens[0].frameMode = 'implicit';
    project.screens[0].elements = [...first, ...second];
    const firstNested = first.find((item) => item.componentId === inner.id)!;
    const firstTarget = first.find((item) => item.name === 'Target')!;
    const secondTarget = second.find((item) => item.name === 'Target')!;
    const result = executeInteractions(project, 'screen-1', firstNested.id, 'tap');
    expect(result.diagnostics).toEqual([]);
    expect(
      result.project.screens[0].elements.find((item) => item.id === firstTarget.id)?.visible,
    ).toBe(false);
    expect(
      result.project.screens[0].elements.find((item) => item.id === secondTarget.id)?.visible,
    ).toBe(true);
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('LV_EVENT_CLICKED');
  });
  it('rejects missing or multi-layer nested definitions rather than losing their children', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const inner = {
      id: 'inner',
      name: 'Inner',
      element: { ...base, id: 'inner-root', type: 'group' as const },
      elements: [{ ...base, id: 'inner-child', parentId: 'inner-root' }],
      properties: {},
    };
    const outer = {
      id: 'outer',
      name: 'Outer',
      element: { ...base, id: 'outer-root', type: 'group' as const },
      elements: [{ ...base, id: 'nested', parentId: 'outer-root', componentId: 'inner' }],
      properties: {},
    };
    project.components = [inner, outer];
    expect(ProjectSchema.safeParse(project).success).toBe(false);
    project.components = [outer];
    expect(ProjectSchema.safeParse(project).success).toBe(false);
    const instance = { ...base, id: 'instance', componentId: 'inner' };
    expect(() =>
      createComponentFromSelection([instance], [instance.id], 'Outer', () => 'id', [inner]),
    ).toThrow('child layers');
  });
  it('propagates shared definitions and independent nested overrides through JSON and export', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const inner = {
      id: 'inner',
      name: 'Caption',
      element: {
        ...base,
        id: 'inner-root',
        type: 'text' as const,
        text: 'Default',
        fill: '#112233',
      },
      properties: {},
    };
    project.components = [inner];
    let index = 0;
    const uid = () => `nested-${++index}`;
    const [original] = instantiateComponent(inner, 20, 30, uid, 'Caption');
    original.overrides = { text: 'Local' };
    const outer = createComponentFromSelection(
      [original],
      [original.id],
      'Outer',
      uid,
      project.components,
    );
    project.components.push(outer);
    const source = instantiateComponent(outer, 0, 0, uid, 'Source');
    const peer = instantiateComponent(outer, 200, 0, uid, 'Peer');
    const [innerSource] = instantiateComponent(inner, 400, 0, uid, 'Inner source');
    project.screens[0].frameMode = 'implicit';
    project.screens[0].elements = [...source, ...peer, innerSource];
    expect(source[1].componentId).toBe(inner.id);
    expect(source[1].componentInstanceId).toBe(source[0].id);
    expect(resolveComponentElement(project, source[1]).text).toBe('Local');
    innerSource.overrides = { fill: '#abcdef' };
    project = updateComponentFromInstance(project, 'screen-1', innerSource.id, uid);
    let current = project.screens[0].elements;
    expect(
      resolveComponentElement(
        project,
        current.find((item) => item.id === peer[1].id)!,
      ).fill,
    ).toBe('#abcdef');
    current.find((item) => item.id === source[1].id)!.overrides = { text: 'Updated' };
    current.find((item) => item.id === peer[1].id)!.overrides = { text: 'Local', fill: '#ff0000' };
    project = updateComponentFromInstance(project, 'screen-1', source[0].id, uid);
    current = project.screens[0].elements;
    const resolved = resolveComponentElement(
      project,
      current.find((item) => item.id === peer[1].id)!,
    );
    expect(resolved.text).toBe('Updated');
    expect(resolved.fill).toBe('#ff0000');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('0xFF0000');
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('"Updated"');
    expect(() => removeComponent(project, 'inner')).toThrow('nested instance');
    project = removeComponent(project, outer.id);
    expect(project.screens[0].elements.find((item) => item.id === peer[1].id)?.componentId).toBe(
      'inner',
    );
    expect(
      project.screens[0].elements.find((item) => item.id === peer[1].id)?.componentInstanceId,
    ).toBeUndefined();
  });

  it('supports exposed outer properties targeting a nested instance without breaking its own overrides', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const inner = {
      id: 'inner',
      name: 'Caption',
      element: { ...base, id: 'inner-root', type: 'text' as const, text: 'Default' },
      properties: {},
    };
    project.components = [inner];
    let index = 0;
    const uid = () => `nested-${++index}`;
    const [original] = instantiateComponent(inner, 0, 0, uid, 'Caption');
    original.overrides = { text: 'Shared' };
    const outer = createComponentFromSelection(
      [original],
      [original.id],
      'Outer',
      uid,
      project.components,
    );
    project.components.push(outer);
    const layers = instantiateComponent(outer, 0, 0, uid, 'Outer instance');
    project.screens[0].elements = layers;
    project = exposeComponentProperty(project, outer.id, 'Caption', outer.elements![0].id, 'text');
    expect(readComponentProperty(project, 'screen-1', layers[0].id, 'Caption')).toBe('Shared');
    project = setComponentProperty(project, 'screen-1', layers[0].id, 'Caption', 'Custom');
    expect(readComponentProperty(project, 'screen-1', layers[0].id, 'Caption')).toBe('Custom');
    project = resetComponentProperty(project, 'screen-1', layers[0].id, 'Caption');
    expect(readComponentProperty(project, 'screen-1', layers[0].id, 'Caption')).toBe('Shared');
  });
});
