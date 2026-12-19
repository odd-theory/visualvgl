import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { findLayerDeletionReferences } from '../../../../src/application/features/canvas/layerReferences';

describe('layer deletion references', () => {
  it('finds references to descendants, navigation frames and the starting frame', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const group = {
      ...base,
      id: 'frame',
      name: 'Frame',
      type: 'group' as const,
      frameShape: 'rectangular' as const,
    };
    const child = { ...base, id: 'child', parentId: group.id };
    const source = {
      ...base,
      id: 'source',
      name: 'Source',
      interactions: [
        {
          id: 'f',
          trigger: 'tap' as const,
          conditions: [],
          actions: [
            { type: 'setVisibility' as const, elementId: child.id, visible: false },
            { type: 'navigate' as const, screenId: 'screen-1', frameId: group.id },
          ],
        },
      ],
    };
    project.screens[0].elements = [group, child, source];
    project.startScreenId = 'screen-1';
    project.startFrameId = group.id;
    expect(findLayerDeletionReferences(project, 'screen-1', [group.id])).toEqual([
      'Project starting frame',
      'Home / Source',
    ]);
    expect(findLayerDeletionReferences(project, 'screen-1', [group.id, source.id])).toEqual([
      'Project starting frame',
    ]);
  });
  it('finds references in component instance overrides', () => {
    const project = structuredClone(starterProject);
    const [target, base] = project.screens[0].elements;
    project.components = [
      {
        id: 'component',
        name: 'Control',
        element: { ...base, id: 'root', interactions: [] },
        properties: {},
      },
    ];
    base.componentId = 'component';
    base.overrides = {
      interactions: [
        {
          id: 'f',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVisibility', elementId: target.id, visible: false }],
        },
      ],
    };
    expect(findLayerDeletionReferences(project, 'screen-1', [target.id])).toContain(
      `Home / ${base.name}`,
    );
  });
});
