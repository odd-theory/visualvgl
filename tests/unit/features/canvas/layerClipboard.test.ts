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
  it('remaps visibility targets in copied component interaction overrides', () => {
    const base = starterProject.screens[0].elements[0];
    const root = {
      ...base,
      id: 'root',
      type: 'group' as const,
      componentId: 'component',
      overrides: {
        interactions: [
          {
            id: 'flow',
            trigger: 'tap',
            conditions: [],
            actions: [{ type: 'setVisibility', elementId: 'child', visible: false }],
          },
        ],
      },
    };
    const child = {
      ...base,
      id: 'child',
      parentId: 'root',
      componentInstanceId: 'root',
      componentSourceId: 'source',
    };
    let n = 0;
    const copy = cloneLayers(captureLayers([root, child], ['root'])!, 0, () => `copy-${++n}`);
    expect(copy.elements[0].overrides?.interactions).toEqual([
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: 'copy-2', visible: false }],
      },
    ]);
  });
  it('retargets copied frame navigation to its copied frame and destination page', () => {
    const base = starterProject.screens[0].elements[0];
    const frame = {
      ...base,
      id: 'frame',
      type: 'group' as const,
      frameRole: 'screen' as const,
      frameShape: 'circular' as const,
    };
    const button = {
      ...base,
      id: 'button',
      parentId: 'frame',
      interactions: [
        {
          id: 'nav',
          trigger: 'tap' as const,
          conditions: [],
          actions: [
            { type: 'navigate' as const, screenId: 'page-a', frameId: 'frame' },
            { type: 'navigate' as const, screenId: 'page-b', frameId: 'frame' },
          ],
        },
      ],
    };
    let n = 0;
    const copied = cloneLayers(
      captureLayers([frame, button], ['frame'], 'page-a')!,
      0,
      () => `copy-${++n}`,
      'page-c',
    );
    expect(copied.elements[1].interactions?.[0].actions).toEqual([
      { type: 'navigate', screenId: 'page-c', frameId: 'copy-1' },
      { type: 'navigate', screenId: 'page-b', frameId: 'frame' },
    ]);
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
