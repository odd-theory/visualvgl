import type { Element } from '../../domain/document/model';

/** Canonical widget catalogue. Keep library defaults and LVGL mapping here. */
export const widgetRegistry = {
  rect: {
    label: 'Rectangle',
    category: 'Shape',
    defaultSize: [130, 56],
    lvglFactory: 'lv_obj_create',
  },
  text: {
    label: 'Label',
    category: 'Text',
    defaultSize: [120, 32],
    lvglFactory: 'lv_label_create',
  },
  arc: { label: 'Arc', category: 'Vector', defaultSize: [120, 120], lvglFactory: 'lv_arc_create' },
  button: {
    label: 'Button',
    category: 'Control',
    defaultSize: [132, 48],
    lvglFactory: 'lv_button_create',
  },
  circle: {
    label: 'Circle',
    category: 'Shape',
    defaultSize: [100, 100],
    lvglFactory: 'lv_obj_create',
  },
  line: { label: 'Line', category: 'Shape', defaultSize: [120, 4], lvglFactory: null },
  path: { label: 'Vector path', category: 'Shape', defaultSize: [120, 80], lvglFactory: null },
  polygon: { label: 'Polygon', category: 'Shape', defaultSize: [100, 80], lvglFactory: null },
  group: {
    label: 'Group',
    category: 'Layout',
    defaultSize: [120, 80],
    lvglFactory: 'lv_obj_create',
  },
  slider: {
    label: 'Slider',
    category: 'Control',
    defaultSize: [148, 28],
    lvglFactory: 'lv_slider_create',
  },
  switch: {
    label: 'Switch',
    category: 'Control',
    defaultSize: [64, 32],
    lvglFactory: 'lv_switch_create',
  },
  carousel: {
    label: 'Wheel selector',
    category: 'Composite',
    defaultSize: [160, 180],
    lvglFactory: null,
  },
} as const satisfies Record<
  Element['type'],
  {
    label: string;
    category: string;
    defaultSize: readonly [number, number];
    lvglFactory: string | null;
  }
>;

export type WidgetType = keyof typeof widgetRegistry;
export const widgetTypes = Object.keys(widgetRegistry) as WidgetType[];
export function widgetDefaultSize(type: WidgetType) {
  return widgetRegistry[type].defaultSize;
}
