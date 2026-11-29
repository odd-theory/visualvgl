import { describe, expect, it } from 'vitest';
import { convertWheelToLayers } from '../../../../src/application/features/widgets/convertWheel';
import { starterProject } from '../../../../src/application/project/schema';

describe('wheel conversion', () => {
  it('keeps applicable interactions on the group and creates independent editable children', () => {
    const base = starterProject.screens[0].elements[0];
    const wheel = {
      ...base,
      type: 'carousel' as const,
      opacity: 0.5,
      carouselItems: ['First', 'Second', 'Third'],
      variable: 'choice',
      interactions: [
        {
          id: 'tap',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'callback' as const, name: 'open' }],
        },
        {
          id: 'change',
          trigger: 'valueChanged' as const,
          conditions: [],
          actions: [{ type: 'callback' as const, name: 'select' }],
        },
      ],
    };
    let id = 0;
    const result = convertWheelToLayers(wheel, 1, () => `new-${++id}`);
    expect(result[0]).toMatchObject({ id: wheel.id, type: 'group', variable: undefined });
    expect(result[0].interactions?.map((flow) => flow.id)).toEqual(['tap']);
    expect(result.slice(1)).toHaveLength(4);
    expect(
      result
        .slice(1)
        .every((child) => child.parentId === wheel.id && !child.interactions && !child.componentId),
    ).toBe(true);
    expect(result[0].opacity).toBe(0.5);
    expect(result[1].opacity).toBe(1);
    expect(result[3]).toMatchObject({ text: 'Second', fill: '#b5ec64', opacity: 1 });
    expect(wheel.interactions).toHaveLength(2);
  });
  it('refuses to break component links implicitly', () => {
    const base = starterProject.screens[0].elements[0];
    for (const link of [
      { componentId: 'definition' },
      { componentInstanceId: 'instance' },
      { componentSourceId: 'source' },
    ])
      expect(() =>
        convertWheelToLayers({ ...base, ...link, type: 'carousel' }, 0, () => 'id'),
      ).toThrow('Detach');
  });
});
