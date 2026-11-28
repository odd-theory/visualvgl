import { describe, expect, it } from 'vitest';
import { thresholdColor } from '../../../../src/application/features/gauges/threshold';

describe('gauge color threshold', () => {
  it('compares the raw value at an inclusive threshold', () => {
    const threshold = { at: 75, color: '#ff0000' };
    expect(thresholdColor(74.9, threshold, '#ffffff')).toBe('#ffffff');
    expect(thresholdColor(75, threshold, '#ffffff')).toBe('#ff0000');
    expect(thresholdColor('75', threshold, '#ffffff')).toBe('#ffffff');
  });
});
