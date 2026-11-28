import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import {
  captureLayers,
  cloneLayers,
} from '../../../../src/application/features/canvas/layerClipboard';

describe('layer clipboard', () => {
  it('copies nested layers and remaps component and visibility references', () => {
    const base = starterProject.screens[0].elements[0];
    const root = { ...base, id: 'root', type: 'group' as const, componentId: 'component' };
    const child = {
      ...base,
      id: 'child',
      parentId: 'root',
      componentInstanceId: 'root',
      componentSourceId: 'source',
      interactions: [
        {
          id: 'flow',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'setVisibility' as const, elementId: 'child', visible: false }],
        },
      ],
    };
    const captured = captureLayers([root, child], ['root', 'child'])!;
    let n = 0;
    const copy = cloneLayers(captured, 10, () => `copy-${++n}`);
    expect(copy.roots).toEqual(['copy-1']);
    expect(copy.elements[1].parentId).toBe('copy-1');
    expect(copy.elements[1].componentInstanceId).toBe('copy-1');
    expect(copy.elements[1].interactions?.[0].actions[0]).toMatchObject({ elementId: 'copy-2' });
  });
  it('detaches copied children when their component root was not copied', () => {
    const child = {
      ...starterProject.screens[0].elements[0],
      componentInstanceId: 'root',
      componentSourceId: 'source',
    };
    const captured = captureLayers([child], [child.id])!;
    const copy = cloneLayers(captured, 0, () => 'copy');
    expect(copy.elements[0].componentInstanceId).toBeUndefined();
    expect(copy.elements[0].componentSourceId).toBeUndefined();
  });
});
