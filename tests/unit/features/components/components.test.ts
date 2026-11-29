import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import {
  addImportedComponent,
  componentEditPatch,
  createComponentFromSelection,
  detachComponent,
  detachComponentInstance,
  instantiateComponent,
  propagateComponentChildren,
  removeComponent,
  resolveComponentElement,
  updateComponentFromInstance,
} from '../../../../src/application/features/components/componentLibrary';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';

describe('component resolution', () => {
  it('persists vector edits as instance overrides without losing placement or existing overrides', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'shape',
      name: 'Shape',
      element: { ...base, id: 'source', type: 'line' as const, lineEndX: 10 },
      properties: {},
    };
    const [instance] = instantiateComponent(component, 0, 0, () => 'instance', 'Instance');
    instance.overrides = { stroke: '#ff0000' };
    project.components.push(component);
    const patch = componentEditPatch(instance, { x: 20, lineEndX: 45 });
    const updated = { ...instance, ...patch };
    expect(updated.x).toBe(20);
    expect(updated.overrides).toMatchObject({ stroke: '#ff0000', lineEndX: 45 });
    expect(resolveComponentElement(project, updated).lineEndX).toBe(45);
    expect(component.element.lineEndX).toBe(10);
  });
  it('preserves resized path instance scales when resolving the definition', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'path-component',
      name: 'Path',
      element: { ...base, id: 'source', type: 'path' as const, scaleX: 1, scaleY: 1 },
      properties: {},
    };
    const [instance] = instantiateComponent(component, 0, 0, () => 'instance', 'Path instance');
    instance.scaleX = 2;
    instance.scaleY = 3;
    project.components.push(component);
    expect(resolveComponentElement(project, instance)).toMatchObject({ scaleX: 2, scaleY: 3 });
  });
  it('rejects reusable visibility interactions targeting layers outside the component', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const source = {
      ...base,
      id: 'source',
      interactions: [
        {
          id: 'hide',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'setVisibility' as const, elementId: 'outside', visible: false }],
        },
      ],
    };
    const outside = { ...base, id: 'outside' };
    expect(() =>
      createComponentFromSelection([source, outside], ['source'], 'Reusable', () => 'new'),
    ).toThrow('outside the component');
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [],
      properties: {},
    };
    const [root] = instantiateComponent(component, 0, 0, () => 'instance', 'Instance');
    root.overrides = { interactions: source.interactions };
    project.components = [component];
    project.screens[0].elements = [root, outside];
    expect(() => updateComponentFromInstance(project, 'screen-1', root.id, () => 'new')).toThrow(
      'outside the component',
    );
  });
  it('rejects updating a component whose source interaction targets a deleted layer', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [],
      properties: {},
    };
    let id = 0;
    const makeId = () => `instance-${++id}`;
    const source = instantiateComponent(component, 0, 0, makeId, 'Source');
    source[0].overrides = {
      interactions: [
        {
          id: 'hide',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVisibility', elementId: 'deleted', visible: false }],
        },
      ],
    };
    project.components = [component];
    project.screens[0].elements = source;
    const before = structuredClone(project);
    expect(() =>
      updateComponentFromInstance(project, project.screens[0].id, source[0].id, makeId),
    ).toThrow('targets a missing layer');
    expect(project).toEqual(before);
  });
  it('retains a removed child when an instance override still targets it', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [{ ...base, id: 'child', parentId: 'root' }],
      properties: {},
    };
    let id = 0;
    const makeId = () => `instance-${++id}`;
    const source = instantiateComponent(component, 0, 0, makeId, 'Source');
    const peer = instantiateComponent(component, 200, 0, makeId, 'Peer');
    peer[0].overrides = {
      interactions: [
        {
          id: 'hide',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVisibility', elementId: peer[1].id, visible: false }],
        },
      ],
    };
    project.components = [component];
    project.screens[0].elements = [...source, ...peer];
    const next = propagateComponentChildren(project, 'c', source[0].id, [], makeId);
    expect(next.screens[0].elements.find((item) => item.id === peer[1].id)).toMatchObject({
      componentSourceId: undefined,
      componentInstanceId: undefined,
    });
    expect(
      resolveComponentElement(
        next,
        next.screens[0].elements.find((item) => item.id === peer[0].id)!,
      ).interactions?.[0].actions[0],
    ).toMatchObject({ elementId: peer[1].id });
  });
  it('reparents a child to its new linked group when its previous group is removed', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const groupA = { ...base, id: 'a', type: 'group' as const, parentId: 'root' };
    const groupB = { ...base, id: 'b', type: 'group' as const, parentId: 'root' };
    const child = { ...base, id: 'child', parentId: 'a' };
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [groupA, groupB, child],
      properties: {},
    };
    let id = 0;
    const makeId = () => `instance-${++id}`;
    const source = instantiateComponent(component, 0, 0, makeId, 'Source');
    const peer = instantiateComponent(component, 200, 0, makeId, 'Peer');
    project.components = [component];
    project.screens[0].elements = [...source, ...peer];
    const next = propagateComponentChildren(
      project,
      'c',
      source[0].id,
      [groupB, { ...child, parentId: 'b' }],
      makeId,
    );
    const peerB = peer.find((item) => item.componentSourceId === 'b')!;
    const peerChild = peer.find((item) => item.componentSourceId === 'child')!;
    expect(next.screens[0].elements.find((item) => item.id === peerChild.id)?.parentId).toBe(
      peerB.id,
    );
  });
  it('propagates child default changes while preserving instance edits and identity', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const root = {
      ...base,
      id: 'root-a',
      type: 'group' as const,
      componentId: 'c',
      x: 100,
      y: 100,
    };
    const peer = { ...root, id: 'root-b', x: 300, y: 100 };
    const child = {
      ...base,
      id: 'source-child',
      x: 5,
      y: 6,
      fill: '#111111',
      text: 'Old',
      parentId: 'definition',
    };
    const a = {
      ...child,
      id: 'a',
      x: 105,
      y: 106,
      parentId: 'root-a',
      componentSourceId: child.id,
      componentInstanceId: root.id,
    };
    const b = {
      ...child,
      id: 'b',
      x: 305,
      y: 106,
      parentId: 'root-b',
      componentSourceId: child.id,
      componentInstanceId: peer.id,
      text: 'Custom',
    };
    project.screens[0].elements = [root, a, peer, b];
    project.components = [
      {
        id: 'c',
        name: 'Example',
        element: { ...root, id: 'definition', componentId: undefined, x: 0, y: 0 },
        elements: [child],
        properties: {},
      },
    ];
    const updated = { ...child, fill: '#abcdef', text: 'New', x: 15 };
    const next = propagateComponentChildren(project, 'c', root.id, [updated]);
    const result = next.screens[0].elements.find((item) => item.id === 'b')!;
    expect(result.fill).toBe('#abcdef');
    expect(result.text).toBe('Custom');
    expect(result.x).toBe(315);
    expect(result.id).toBe('b');
    expect(next.screens[0].elements.find((item) => item.id === 'a')!.fill).toBe('#111111');
  });
  it('preserves a selected group and nested children when saving and adding an instance', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const group = { ...base, id: 'group', type: 'group' as const, x: 10, y: 20, w: 100, h: 80 },
      child = { ...base, id: 'child', parentId: 'group', x: 20, y: 30, w: 40, h: 20 };
    let index = 0;
    const makeId = () => `new-${++index}`;
    const component = createComponentFromSelection([group, child], ['group'], 'Cluster', makeId);
    const instance = instantiateComponent(component, 200, 150, makeId, 'Cluster 1');
    expect(component.elements).toHaveLength(2);
    expect(component.elements?.find((item) => item.type === 'text')?.parentId).toBe(
      component.elements?.find((item) => item.type === 'group')?.id,
    );
    const groupInstance = instance.find(
      (item) => item.type === 'group' && item.id !== instance[0].id,
    )!;
    expect(
      instance.find((item) => item.id !== instance[0].id && item.type === 'text')?.parentId,
    ).toBe(groupInstance.id);
    expect(instance.find((item) => item.type === 'text')?.x).toBe(210);
  });
  it('imports a colliding component as a separate definition without changing existing instances', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0],
      existing = { id: 'c', name: 'Control', element: { ...base, id: 'root' }, properties: {} };
    project.components = [existing];
    project.screens[0].elements[0].componentId = 'c';
    const next = addImportedComponent(
      project,
      { ...existing, element: { ...existing.element, fill: '#abcdef' } },
      () => 'new-id',
    );
    expect(next.components).toHaveLength(2);
    expect(next.components[0]).toEqual(existing);
    expect(next.components[1]).toMatchObject({ id: 'new-id', name: 'Control (imported)' });
    expect(resolveComponentElement(next, next.screens[0].elements[0]).fill).toBe(
      existing.element.fill,
    );
  });
  it('updates a definition from a nested layer instance and preserves peer edits', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'Example',
      element: { ...base, id: 'definition', type: 'group' as const },
      elements: [{ ...base, id: 'child', parentId: 'definition', text: 'Default' }],
      properties: {},
    };
    let n = 0;
    const makeId = () => `id-${++n}`,
      source = instantiateComponent(component, 0, 0, makeId, 'Source'),
      peer = instantiateComponent(component, 200, 0, makeId, 'Peer');
    project.components = [component];
    project.screens[0].elements = [...source, ...peer];
    source[1].text = 'Updated';
    const next = updateComponentFromInstance(project, project.screens[0].id, source[0].id, makeId);
    expect(next.components[0].elements?.[0].text).toBe('Updated');
    expect(next.screens[0].elements.find((item) => item.id === peer[1].id)?.text).toBe('Updated');
  });
  it('reconciles nested additions and removals without losing instance overrides', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const definition = { ...base, id: 'definition', type: 'group' as const, x: 0, y: 0 };
    const group = {
      ...base,
      id: 'source-group',
      type: 'group' as const,
      parentId: 'definition',
      x: 10,
      y: 10,
    };
    const child = {
      ...base,
      id: 'source-child',
      parentId: group.id,
      x: 15,
      y: 20,
      text: 'Original',
    };
    const removed = { ...base, id: 'source-removed', parentId: group.id, x: 25, y: 20 };
    const component = {
      id: 'c',
      name: 'Cluster',
      element: definition,
      elements: [group, child, removed],
      properties: {},
    };
    project.components = [component];
    let counter = 0;
    const makeId = () => `instance-${++counter}`;
    const source = instantiateComponent(component, 100, 100, makeId, 'Source'),
      peer = instantiateComponent(component, 300, 100, makeId, 'Peer');
    const peerChild = peer.find((item) => item.componentSourceId === child.id)!;
    peerChild.text = 'Custom';
    project.screens[0].elements = [...source, ...peer];
    const added = { ...base, id: 'source-added', parentId: group.id, x: 30, y: 40 };
    const next = propagateComponentChildren(
      project,
      'c',
      source[0].id,
      [group, { ...child, text: 'Updated' }, added],
      makeId,
    );
    const layers = next.screens[0].elements,
      peerGroup = layers.find(
        (item) => item.componentInstanceId === peer[0].id && item.componentSourceId === group.id,
      )!;
    expect(layers.find((item) => item.id === peerChild.id)?.text).toBe('Custom');
    expect(
      layers.find(
        (item) => item.componentInstanceId === peer[0].id && item.componentSourceId === added.id,
      )?.parentId,
    ).toBe(peerGroup.id);
    expect(
      layers.some(
        (item) => item.componentInstanceId === peer[0].id && item.componentSourceId === removed.id,
      ),
    ).toBe(false);
  });
  it('remaps visibility actions to the corresponding layers in each instance', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const a = { ...base, id: 'a' },
      b = {
        ...base,
        id: 'b',
        interactions: [
          {
            id: 'flow',
            trigger: 'tap' as const,
            conditions: [],
            actions: [{ type: 'setVisibility' as const, elementId: 'a', visible: false }],
          },
        ],
      };
    let counter = 0;
    const makeId = () => `id-${++counter}`;
    const component = createComponentFromSelection([a, b], ['a', 'b'], 'Example', makeId),
      instance = instantiateComponent(component, 0, 0, makeId, 'Example');
    const target = instance.find((item) => item.componentSourceId === component.elements?.[0].id)!;
    expect(
      instance.find((item) => item.interactions?.length)?.interactions?.[0].actions[0],
    ).toMatchObject({ elementId: target.id });
  });
  it('detaches the whole instance and retains its resolved root and children', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'Example',
      element: { ...base, id: 'definition', type: 'group' as const, fill: '#123456' },
      elements: [{ ...base, id: 'child', parentId: 'definition' }],
      properties: {},
    };
    project.components = [component];
    let n = 0;
    const instance = instantiateComponent(component, 100, 100, () => `instance-${++n}`, 'Instance');
    project.screens[0].elements = instance;
    const next = detachComponentInstance(project, project.screens[0].id, instance[0].id),
      [root, child] = next.screens[0].elements;
    expect(root.componentId).toBeUndefined();
    expect(root.fill).toBe('#123456');
    expect(child.componentSourceId).toBeUndefined();
    expect(child.componentInstanceId).toBeUndefined();
    expect(child.parentId).toBe(root.id);
  });
  it('removes a definition without deleting detached instances and removes all source descendants', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'Example',
      element: { ...base, id: 'definition', type: 'group' as const },
      elements: [{ ...base, id: 'child', parentId: 'definition' }],
      properties: {},
    };
    project.components = [component];
    let n = 0;
    const instance = instantiateComponent(component, 100, 100, () => `instance-${++n}`, 'Instance'),
      source = instantiateComponent(component, 0, 0, () => `source-${++n}`, 'Source').map(
        (item) => ({ ...item, designOnly: true }),
      );
    const extra = { ...base, id: 'extra', parentId: source[1].id, designOnly: true };
    project.screens[0].elements = [...instance, ...source, extra];
    const next = removeComponent(project, 'c');
    expect(next.components).toHaveLength(0);
    expect(next.screens[0].elements.map((item) => item.id)).toEqual(
      instance.map((item) => item.id),
    );
    expect(next.screens[0].elements[1].componentInstanceId).toBeUndefined();
  });
  it('does not silently flatten selected component instances', () => {
    const base = starterProject.screens[0].elements[0];
    expect(() =>
      createComponentFromSelection(
        [{ ...base, componentId: 'nested' }],
        [base.id],
        'Outer',
        () => 'new',
      ),
    ).toThrow('definition for Welcome is missing');
  });
  it('uses definition changes and instance overrides in preview, detach and export', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((item) => item.type === 'button')!;
    project.components.push({
      id: 'button-component',
      name: 'Button',
      properties: {},
      element: { ...button, id: 'source', fill: '#112233', text: 'Source' },
    });
    button.componentId = 'button-component';
    button.overrides = { text: 'Override' };
    button.fill = '#abcdef';
    const resolved = resolveComponentElement(project, button);
    expect(resolved.fill).toBe('#112233');
    expect(resolved.text).toBe('Override');
    expect(resolved.id).toBe(button.id);
    const detached = detachComponent(project, button);
    expect(detached.componentId).toBeUndefined();
    expect(detached.fill).toBe('#112233');
    expect(detached.text).toBe('Override');
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_color_hex(0x112233)');
    expect(source).toContain('"Override"');
  });
});
