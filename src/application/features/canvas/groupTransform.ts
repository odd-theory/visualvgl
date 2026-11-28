import type { Element } from '../../project/schema';
import { subtreeIds } from '../../project/layerTree';

/** Apply an inspector geometry edit to a group and its descendants in document coordinates. */
export function patchGroupGeometry(
  elements: Element[],
  id: string,
  patch: Partial<Element>,
): Element[] {
  const group = elements.find((item) => item.id === id);
  if (!group || group.type !== 'group')
    return elements.map((item) => (item.id === id ? { ...item, ...patch } : item));
  const geometryChanged = ['x', 'y', 'w', 'h', 'rotation'].some(
    (key) =>
      patch[key as keyof Element] !== undefined &&
      patch[key as keyof Element] !== group[key as keyof Element],
  );
  if (!geometryChanged)
    return elements.map((item) => (item.id === id ? { ...item, ...patch } : item));
  const next = {
    ...group,
    ...patch,
    w: Math.max(1, patch.w ?? group.w),
    h: Math.max(1, patch.h ?? group.h),
  };
  const sx = next.w / Math.max(1, group.w),
    sy = next.h / Math.max(1, group.h),
    angle = ((next.rotation - group.rotation) * Math.PI) / 180;
  const cx = next.x + next.w / 2,
    cy = next.y + next.h / 2,
    cos = Math.cos(angle),
    sin = Math.sin(angle),
    members = subtreeIds(elements, [id]);
  return elements.map((item) => {
    if (item.id === id) return next;
    if (!members.has(item.id)) return item;
    const width = item.w * sx,
      height = item.h * sy;
    const scaledX = next.x + (item.x - group.x) * sx,
      scaledY = next.y + (item.y - group.y) * sy;
    const dx = scaledX + width / 2 - cx,
      dy = scaledY + height / 2 - cy;
    const geometry: Partial<Element> = {
      x: cx + dx * cos - dy * sin - width / 2,
      y: cy + dx * sin + dy * cos - height / 2,
      w: width,
      h: height,
      rotation: item.rotation + (next.rotation - group.rotation),
    };
    if (item.type === 'path') {
      geometry.scaleX = item.scaleX * sx;
      geometry.scaleY = item.scaleY * sy;
    }
    if (item.type === 'line') {
      geometry.lineStartX = (item.lineStartX ?? 0) * sx;
      geometry.lineEndX = (item.lineEndX ?? item.w) * sx;
      geometry.lineStartY = (item.lineStartY ?? 0) * sy;
      geometry.lineEndY = (item.lineEndY ?? item.h) * sy;
    }
    if (item.type === 'polygon')
      geometry.polygonPoints = (item.polygonPoints || []).map((point) => ({
        x: point.x * sx,
        y: point.y * sy,
      }));
    return { ...item, ...geometry };
  });
}
