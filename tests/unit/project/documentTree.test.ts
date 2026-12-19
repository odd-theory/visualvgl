import { describe, expect, it } from 'vitest';
import { starterProject, ProjectSchema } from '../../../src/application/project/schema';
import {
  alignLayers,
  layersInRenderOrder,
  deleteLayers,
  groupLayers,
  reorderLayer,
  reparentToFrames,
  ungroupLayer,
} from '../../../src/application/project/layerTree';

describe('document hierarchy commands', () => {
  it('renders grouped siblings in hierarchy order and aligns descendants with their roots', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]);
    const group = {
      ...base,
      id: 'group',
      type: 'group' as const,
      parentId: undefined,
      x: 10,
      y: 0,
      w: 10,
    };
    const a = { ...base, id: 'a', parentId: 'group', x: 11 };
    const b = { ...base, id: 'b', parentId: undefined, x: 30, w: 10 };
    const c = { ...base, id: 'c', parentId: 'group', x: 12 };
    const elements = [group, a, b, c];
    expect(layersInRenderOrder(elements).map((item) => item.id)).toEqual(['group', 'a', 'c', 'b']);
    const aligned = alignLayers(elements, ['group', 'a', 'b'], 'x', 'end');
    expect(aligned.find((item) => item.id === 'group')?.x).toBe(30);
    expect(aligned.find((item) => item.id === 'a')?.x).toBe(31);
    expect(aligned.find((item) => item.id === 'c')?.x).toBe(32);
  });
  it('reorders only among siblings and moves group descendants as one block', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]),
      group = { ...base, id: 'group', type: 'group' as const },
      a = { ...base, id: 'a', parentId: 'group' },
      b = { ...base, id: 'b', parentId: 'group' },
      outside = { ...base, id: 'outside' };
    const result = reorderLayer([group, a, b, outside], 'a', 'front');
    expect(result.map((item) => item.id)).toEqual(['group', 'b', 'a', 'outside']);
    const next = reorderLayer(result, 'group', 'front');
    expect(next.map((item) => item.id)).toEqual(['outside', 'group', 'b', 'a']);
  });
  it('parents layers dropped inside a frame and releases them outside it', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]);
    const frame = {
      ...base,
      id: 'frame',
      type: 'group' as const,
      frameShape: 'rectangular' as const,
      x: 0,
      y: 0,
      w: 200,
      h: 200,
    };
    const child = { ...base, id: 'child', x: 50, y: 50, w: 20, h: 20 };
    let result = reparentToFrames([frame, child], ['child']);
    expect(result[1].parentId).toBe('frame');
    result[1] = { ...result[1], x: 300 };
    result = reparentToFrames(result, ['child']);
    expect(result[1].parentId).toBeUndefined();
  });
  it('does not parent a frame into its own descendants', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]);
    const outer = {
        ...base,
        id: 'outer',
        type: 'group' as const,
        frameShape: 'rectangular' as const,
        x: 0,
        y: 0,
        w: 100,
        h: 100,
      },
      inner = { ...outer, id: 'inner', parentId: 'outer' };
    expect(reparentToFrames([outer, inner], ['outer'])[0].parentId).toBeUndefined();
  });
  it('groups siblings inside their parent and restores that parent on ungroup', () => {
    const project = structuredClone(starterProject),
      [first, second] = project.screens[0].elements;
    const parent = { ...first, id: 'parent', type: 'group' as const, parentId: undefined };
    first.parentId = 'parent';
    second.parentId = 'parent';
    project.screens[0].elements.unshift(parent);
    const grouped = groupLayers(project.screens[0].elements, [first.id, second.id], 'nested');
    expect(grouped.group.parentId).toBe('parent');
    project.screens[0].elements = grouped.elements;
    expect(ProjectSchema.safeParse(project).success).toBe(true);
    const ungrouped = ungroupLayer(grouped.elements, 'nested');
    expect(ungrouped.elements.find((item) => item.id === first.id)?.parentId).toBe('parent');
    project.screens[0].elements = ungrouped.elements;
    expect(ProjectSchema.safeParse(project).success).toBe(true);
  });
  it('preserves inherited visibility, opacity and locking when ungrouping', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]);
    const group = {
      ...base,
      id: 'group',
      type: 'group' as const,
      opacity: 0.5,
      locked: true,
      visible: false,
    };
    const child = {
      ...base,
      id: 'child',
      parentId: group.id,
      opacity: 0.4,
      locked: false,
      visible: true,
    };
    const result = ungroupLayer([group, child], group.id);
    expect(result.elements[0]).toMatchObject({
      opacity: 0.2,
      visible: false,
      locked: true,
      parentId: undefined,
    });
  });
  it('does not silently discard frames, component links or interaction references', () => {
    const base = structuredClone(starterProject.screens[0].elements[0]);
    const group = { ...base, id: 'group', type: 'group' as const };
    expect(() => ungroupLayer([{ ...group, frameShape: 'rectangular' }], group.id)).toThrow(
      'frame',
    );
    expect(() => ungroupLayer([{ ...group, componentId: 'component' }], group.id)).toThrow(
      'Detach',
    );
    const source = {
      ...base,
      id: 'source',
      interactions: [
        {
          id: 'flow',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'setVisibility' as const, elementId: group.id, visible: false }],
        },
      ],
    };
    expect(() => ungroupLayer([group, source], group.id)).toThrow('visibility target');
    const instance = { ...base, id: 'instance', componentId: 'definition' };
    expect(() =>
      ungroupLayer([group, instance], group.id, (item) =>
        item.id === instance.id ? { ...item, interactions: source.interactions } : item,
      ),
    ).toThrow('visibility target');
    expect(() => ungroupLayer([{ ...group, interactions: source.interactions }], group.id)).toThrow(
      'group interactions',
    );
  });
  it('deletes a complete subtree and rejects grouping different parents', () => {
    const elements = structuredClone(starterProject.screens[0].elements),
      parent = { ...elements[0], id: 'parent', type: 'group' as const };
    elements[0].parentId = 'parent';
    elements.unshift(parent);
    expect(deleteLayers(elements, ['parent']).some((item) => item.id === elements[1].id)).toBe(
      false,
    );
    expect(() => groupLayers(elements, [elements[1].id, elements[2].id], 'g')).toThrow(
      'same group',
    );
  });
  it('does not create cycles when a group and its descendant are selected', () => {
    const project = structuredClone(starterProject),
      [child, peer] = project.screens[0].elements,
      parent = { ...child, id: 'parent', type: 'group' as const };
    child.parentId = 'parent';
    project.screens[0].elements.unshift(parent);
    const result = groupLayers(project.screens[0].elements, ['parent', child.id, peer.id], 'outer');
    project.screens[0].elements = result.elements;
    expect(result.elements.find((item) => item.id === child.id)?.parentId).toBe('parent');
    expect(ProjectSchema.safeParse(project).success).toBe(true);
  });
});
