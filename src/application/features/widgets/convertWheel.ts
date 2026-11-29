import type { Element } from '../../project/schema';

/** Convert the current wheel appearance into independent, editable layers. */
export function convertWheelToLayers(
  element: Element,
  value: number,
  makeId: () => string,
): Element[] {
  if (element.type !== 'carousel') throw new Error('Select a wheel selector.');
  if (element.componentId || element.componentInstanceId || element.componentSourceId)
    throw new Error('Detach the component instance before converting its wheel to layers.');
  const items = element.carouselItems?.length
    ? element.carouselItems
    : ['Drive', 'Comfort', 'Display', 'Sound', 'System'];
  const selectedIndex = Math.max(
    0,
    Math.min(items.length - 1, Math.round(Number.isFinite(value) ? value : 0)),
  );
  const spacing = element.carouselItemSpacing ?? 38;
  const scaleFalloff = element.carouselScaleFalloff ?? 0.16;
  const opacityFalloff = element.carouselOpacityFalloff ?? 0.28;
  const group: Element = {
    ...element,
    type: 'group',
    fill: '#00000000',
    stroke: '#00000000',
    variable: undefined,
    interactions: element.interactions?.filter((flow) => flow.trigger !== 'valueChanged'),
  };
  const childBase: Element = {
    ...element,
    componentId: undefined,
    componentInstanceId: undefined,
    componentSourceId: undefined,
    overrides: undefined,
    variable: undefined,
    interactions: undefined,
    action: undefined,
    parentId: group.id,
  };
  const background: Element = {
    ...childBase,
    id: makeId(),
    name: 'Background',
    type: 'rect',
    opacity: 1,
  };
  const labels: Element[] = items.map((text, index) => {
    const distance = index - selectedIndex;
    const scale = Math.max(0.55, 1 - Math.abs(distance) * scaleFalloff);
    return {
      ...childBase,
      id: makeId(),
      name: `Item ${index + 1} · ${text}`,
      type: 'text',
      x: element.x,
      y: Math.round(element.y + element.h / 2 + distance * spacing - 16),
      w: element.w,
      h: 32,
      text,
      fontSize: Math.round(element.fontSize * scale),
      opacity: Math.max(0.16, 1 - Math.abs(distance) * opacityFalloff),
      fill:
        index === selectedIndex
          ? (element.carouselSelectedColor ?? '#b5ec64')
          : (element.carouselTextColor ?? '#e8ece7'),
      stroke: '#00000000',
    };
  });
  return [group, background, ...labels];
}
