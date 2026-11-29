import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { createOpacityResolver } from '../../../../src/application/features/canvas/effectiveOpacity';

describe('effective layer opacity', () => {
  it('uses resolved component overrides for ancestor opacity', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.components = [
      {
        id: 'component',
        name: 'Group',
        element: { ...base, id: 'definition', type: 'group', opacity: 1 },
        properties: {},
      },
    ];
    const root = {
      ...base,
      id: 'instance',
      type: 'group' as const,
      componentId: 'component',
      opacity: 1,
      overrides: { opacity: 0.4 },
    };
    const child = { ...base, id: 'child', parentId: root.id, opacity: 0.5 };
    project.screens[0].elements = [root, child];
    expect(createOpacityResolver(project, 'screen-1')(child)).toBe(0.2);
  });
});
