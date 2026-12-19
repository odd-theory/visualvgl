import { describe, expect, it } from 'vitest';
import { sliderValueAtPoint } from '../../../../src/application/features/simulation/sliderPreview';
import { starterProject } from '../../../../src/application/project/schema';

describe('slider preview coordinates', () => {
  it('maps rotated track endpoints and clamps movement outside the track', () => {
    const slider = {
      ...starterProject.screens[0].elements[0],
      x: 100,
      y: 100,
      w: 100,
      h: 20,
      rotation: 90,
    };
    expect(sliderValueAtPoint(slider, { x: 150, y: 60 }, 0, 100, true)).toBe(0);
    expect(sliderValueAtPoint(slider, { x: 150, y: 160 }, 0, 100, true)).toBe(100);
    expect(sliderValueAtPoint(slider, { x: 150, y: 260 }, 0, 100, true)).toBe(100);
    expect(sliderValueAtPoint(slider, { x: 150, y: 110 }, 0, 100, true)).toBe(50);
  });
});
