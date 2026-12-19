import type { Interaction } from '../../project/schema';

/** Direction of the dominant axis in display coordinates. */
export function swipeDirectionFromDelta(dx: number, dy: number): Interaction['swipeDirection'] {
  if (dx === 0 && dy === 0) return undefined;
  return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
}
