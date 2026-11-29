import {
  Interaction,
  Project,
  ProjectSchema,
  Variable,
  isDeviceScreen,
} from '../../project/schema';
import { validateExport } from './exportValidation';
import { triangulatePolygon } from '../../common/geometry/triangulate';
import { flattenBezierPath } from '../../common/geometry/flattenBezier';
import { lowerPrototypeProject, prototypeTargets } from '../../features/prototype/targets';
import { resolveComponentElement } from '../../features/components/componentLibrary';
import { extendSquareLineCaps } from '../../features/canvas/strokeGeometry';

const id = (value: string) => value.replace(/[^a-zA-Z0-9_]/g, '_').replace(/^[0-9]/, '_$&');
const cKeywords = new Set([
  'auto',
  'break',
  'case',
  'char',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'extern',
  'float',
  'for',
  'goto',
  'if',
  'inline',
  'int',
  'long',
  'register',
  'restrict',
  'return',
  'short',
  'signed',
  'sizeof',
  'static',
  'struct',
  'switch',
  'typedef',
  'union',
  'unsigned',
  'void',
  'volatile',
  'while',
  '_Bool',
  '_Complex',
  '_Imaginary',
  'bool',
  'true',
  'false',
  'NULL',
]);
/** Allocate deterministic unique identifiers, even when user names normalize to the same C spelling. */
function allocateIdentifiers(values: string[]): Map<string, string> {
  const used = new Set<string>(),
    result = new Map<string, string>();
  for (const value of [...values].sort()) {
    const base = id(value) || 'unnamed';
    let name = base,
      index = 2;
    while (used.has(name)) name = `${base}_${index++}`;
    used.add(name);
    result.set(value, name);
  }
  return result;
}
function allocateObjectIdentifiers(
  elements: Project['screens'][number]['elements'],
): Map<string, string> {
  const used = new Set<string>(),
    result = new Map<string, string>();
  for (const element of [...elements].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    let base = id(element.name.toLowerCase()) || 'layer';
    if (
      cKeywords.has(base) ||
      /^(_|lv_|visualvgl_|screen_|binding_|visibility_|interaction_|timer_|wheel_|draw_path_|fill_polygon_)/.test(
        base,
      )
    )
      base = `layer_${base}`;
    let symbol = base,
      index = 2;
    const claimed = (name: string) => [
      name,
      `${name}_label`,
      `${name}_points`,
      `${name}_value`,
      ...Array.from({ length: 100 }, (_, i) => `${name}_item_${i}`),
    ];
    while (claimed(symbol).some((name) => used.has(name))) symbol = `${base}_${index++}`;
    for (const name of claimed(symbol)) used.add(name);
    result.set(element.id, symbol);
  }
  return result;
}
const cString = (value: string) =>
  JSON.stringify(value).replace(
    /\\u00([0-9a-f]{2})/gi,
    (_, hex: string) => '\\' + parseInt(hex, 16).toString(8).padStart(3, '0'),
  );
const colorAlpha = (value: string) => {
  const normalized = value.trim();
  if (normalized.toLowerCase() === 'transparent') return 0;
  return /^#[\da-f]{8}$/i.test(normalized) ? parseInt(normalized.slice(7), 16) / 255 : 1;
};
/** LVGL's simple background gradient supports two opaque stops on a horizontal or vertical axis. */
function simpleGradient(element: Project['screens'][number]['elements'][number]) {
  const gradient = element.fillGradient;
  if (
    !gradient ||
    !['rect', 'circle'].includes(element.type) ||
    gradient.type !== 'linear' ||
    gradient.stops.length !== 2
  )
    return undefined;
  if (element.type === 'circle' && element.w !== element.h) return undefined;
  const [first, last] = gradient.stops;
  if (
    Math.round(first.offset * 255) >= Math.round(last.offset * 255) ||
    [first, last].some(
      (stop) =>
        (stop.opacity ?? 1) !== 1 ||
        !/^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{6}ff)$/i.test(stop.color),
    )
  )
    return undefined;
  const angle = (((gradient.angle ?? 0) % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(angle)) return undefined;
  const reverse = angle === 180 || angle === 270;
  return {
    start: reverse ? last : first,
    end: reverse ? first : last,
    startOffset: reverse ? 1 - last.offset : first.offset,
    endOffset: reverse ? 1 - first.offset : last.offset,
    direction: angle === 0 || angle === 180 ? 'LV_GRAD_DIR_HOR' : 'LV_GRAD_DIR_VER',
  };
}
const textVariable = (variable: Variable) => variable.type === 'string' || variable.type === 'enum';
const variableType = (variable: Variable) =>
  textVariable(variable)
    ? 'const char *'
    : variable.type === 'boolean'
      ? 'bool'
      : variable.type === 'integer'
        ? 'int32_t'
        : 'double';
const numeric = (value: number | boolean) => {
  if (typeof value === 'boolean') return value ? '1.0' : '0.0';
  if (!Number.isFinite(value)) return '0.0';
  const text = String(value);
  return /[.eE]/.test(text) ? text : `${text}.0`;
};
const eventFor: Record<string, string> = {
  tap: 'LV_EVENT_CLICKED',
  press: 'LV_EVENT_PRESSED',
  release: 'LV_EVENT_RELEASED',
  longPress: 'LV_EVENT_LONG_PRESSED',
  swipe: 'LV_EVENT_GESTURE',
  valueChanged: 'LV_EVENT_VALUE_CHANGED',
  focus: 'LV_EVENT_FOCUSED',
  screenLoaded: 'LV_EVENT_SCREEN_LOADED',
};
const operatorFor: Record<string, string> = {
  eq: '==',
  neq: '!=',
  gt: '>',
  gte: '>=',
  lt: '<',
  lte: '<=',
};
const triangleStatements = (
  triangles: { x: number; y: number }[][],
  fill: string,
  opacity: number,
) => [
  'lv_draw_triangle_dsc_t triangle;',
  'lv_draw_triangle_dsc_init(&triangle);',
  `VISUALVGL_TRIANGLE_COLOR(triangle, lv_color_hex(${fill}));`,
  `VISUALVGL_TRIANGLE_OPA(triangle, (lv_opa_t)((${Math.round(opacity * 255)}u * lv_obj_get_style_opa_recursive(obj, LV_PART_MAIN)) / 255u));`,
  ...triangles.flatMap((points) => [
    ...points.flatMap((point, index) => [
      `triangle.p[${index}].x = area.x1 + ${Math.round(point.x)};`,
      `triangle.p[${index}].y = area.y1 + ${Math.round(point.y)};`,
    ]),
    'lv_draw_triangle(layer, &triangle);',
  ]),
];
const clampIndex = (value: number, max: number) =>
  Math.max(0, Math.min(max, Math.round(Number.isFinite(value) ? value : 0)));
/** Deterministically compile validated editor projects to readable LVGL C and integration hooks. */
export function generateLvgl(project: Project) {
  const sourceProject = project;
  const source = ProjectSchema.safeParse(project);
  if (!source.success)
    throw new Error(
      source.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n'),
    );
  project = lowerPrototypeProject(project);
  const parsed = ProjectSchema.safeParse(project);
  if (!parsed.success)
    throw new Error(
      parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`).join('\n'),
    );
  const diagnostics = validateExport(project);
  if (diagnostics.length) throw new Error(diagnostics.map((item) => item.message).join('\n'));
  project = {
    ...project,
    screens: project.screens.filter(isDeviceScreen).map((screen) => ({
      ...screen,
      elements: screen.elements
        .filter((element) => {
          if (element.designOnly) return false;
          let parent = element.parentId
            ? screen.elements.find((item) => item.id === element.parentId)
            : undefined;
          while (parent) {
            if (parent.designOnly && !parent.visible) return false;
            parent = parent.parentId
              ? screen.elements.find((item) => item.id === parent!.parentId)
              : undefined;
          }
          return true;
        })
        .map((element) => resolveComponentElement(project, element)),
    })),
  };
  let usesMap = false,
    usesFormat = false,
    usesMath = false;
  const runtimeVariables = project.variables.filter((variable) => variable.category !== 'token');
  const bindingRefs: string[] = [],
    bindingUpdates = new Map<string, string[]>(),
    warnings: string[] = [],
    callbackDeclarations: string[] = [],
    callbackDefinitions: string[] = [],
    c: string[] = [
      '/* Generated by VisualVGL. Primary target: LVGL 9.6.0. */',
      '#include "visualvgl_ui.h"',
      '#include <string.h>',
      '',
      '#if LV_VERSION_CHECK(9, 6, 0)',
      '#define VISUALVGL_SET_HIDDEN(obj, en) lv_obj_set_hidden((obj), (en))',
      '#define VISUALVGL_SET_CLICKABLE(obj, en) lv_obj_set_clickable((obj), (en))',
      '#define VISUALVGL_SET_CLICK_FOCUSABLE(obj, en) lv_obj_set_click_focusable((obj), (en))',
      '#define VISUALVGL_SET_SCROLLABLE(obj, en) lv_obj_set_scrollable((obj), (en))',
      '#define VISUALVGL_SET_GESTURE_BUBBLE(obj, en) lv_obj_set_gesture_bubble((obj), (en))',
      '#define VISUALVGL_SET_OVERFLOW_VISIBLE(obj, en) lv_obj_set_overflow_visible((obj), (en))',
      '#define VISUALVGL_TRIANGLE_COLOR(d, v) ((d).color = (v))',
      '#define VISUALVGL_TRIANGLE_OPA(d, v) ((d).opa = (v))',
      '#else',
      '#define VISUALVGL_SET_FLAG(obj, flag, en) ((en) ? lv_obj_add_flag((obj), (flag)) : lv_obj_remove_flag((obj), (flag)))',
      '#define VISUALVGL_SET_HIDDEN(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_HIDDEN, (en))',
      '#define VISUALVGL_SET_CLICKABLE(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_CLICKABLE, (en))',
      '#define VISUALVGL_SET_CLICK_FOCUSABLE(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_CLICK_FOCUSABLE, (en))',
      '#define VISUALVGL_SET_SCROLLABLE(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_SCROLLABLE, (en))',
      '#define VISUALVGL_SET_GESTURE_BUBBLE(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_GESTURE_BUBBLE, (en))',
      '#define VISUALVGL_SET_OVERFLOW_VISIBLE(obj, en) VISUALVGL_SET_FLAG((obj), LV_OBJ_FLAG_OVERFLOW_VISIBLE, (en))',
      '#define VISUALVGL_TRIANGLE_COLOR(d, v) ((d).bg_color = (v))',
      '#define VISUALVGL_TRIANGLE_OPA(d, v) ((d).bg_opa = (v))',
      '#endif',
      '',
    ];
  for (const target of prototypeTargets(sourceProject)) {
    const frame = target.frame;
    if (!frame) continue;
    if (frame.frameShape !== sourceProject.display.shape)
      warnings.push(
        `Frame ${target.name} shape differs from the physical display profile; clipping may differ on the device.`,
      );
    if (frame.opacity !== 1)
      warnings.push(
        `Frame opacity on ${target.name} is not included in the generated screen background.`,
      );
    if (frame.stroke !== '#00000000')
      warnings.push(`Frame border on ${target.name} is not included in device output.`);
    if (frame.fillGradient)
      warnings.push(
        `Frame gradient on ${target.name} is not included in the generated screen background; its solid fill is used.`,
      );
  }
  const screenSymbol = new Map(
    project.screens.map((screen) => [screen.id, id(screen.name.toLowerCase())]),
  );
  const ensureUnique = (names: string[], kind: string) => {
    const symbols = names.map((name) => id(name.toLowerCase()));
    if (new Set(symbols).size !== symbols.length)
      throw new Error(
        `${kind} names produce duplicate C identifiers; rename the conflicting items before export.`,
      );
  };
  ensureUnique(
    project.screens.map((screen) => screen.name),
    'Screen',
  );
  ensureUnique(
    runtimeVariables.map((variable) => variable.name),
    'Variable',
  );
  const color = (value: string, context: string, supportsAlpha = false) => {
    const normalized = value.trim();
    if (normalized === '#00000000' || (supportsAlpha && normalized.toLowerCase() === 'transparent'))
      return '0x000000';
    if (/^#[\da-f]{6}$/i.test(normalized)) return `0x${normalized.slice(1).toUpperCase()}`;
    if (/^#[\da-f]{8}$/i.test(normalized)) {
      if (!supportsAlpha && normalized.slice(7).toLowerCase() !== 'ff')
        warnings.push(`Alpha channel on ${context} is not included; set opacity on the element.`);
      return `0x${normalized.slice(1, 7).toUpperCase()}`;
    }
    if (/^#[\da-f]{3}$/i.test(normalized)) {
      const [r, g, b] = normalized.slice(1).split('');
      return `0x${r + r}${g + g}${b + b}`.toUpperCase();
    }
    warnings.push(`Invalid color "${value}" on ${context}; black is emitted for this property.`);
    return '0x000000';
  };
  const emitGradient = (
    symbol: string,
    element: Project['screens'][number]['elements'][number],
    gradient: NonNullable<ReturnType<typeof simpleGradient>>,
    opacity: number,
  ) => {
    c.push(
      `    lv_obj_set_style_bg_color(${symbol}, lv_color_hex(${color(gradient.start.color, element.name)}), LV_PART_MAIN);`,
      `    lv_obj_set_style_bg_opa(${symbol}, ${Math.round(opacity * 255)}, LV_PART_MAIN);`,
      `    lv_obj_set_style_bg_grad_color(${symbol}, lv_color_hex(${color(gradient.end.color, element.name)}), LV_PART_MAIN);`,
      `    lv_obj_set_style_bg_grad_dir(${symbol}, ${gradient.direction}, LV_PART_MAIN);`,
      `    lv_obj_set_style_bg_main_stop(${symbol}, ${Math.round(gradient.startOffset * 255)}, LV_PART_MAIN);`,
      `    lv_obj_set_style_bg_grad_stop(${symbol}, ${Math.round(gradient.endOffset * 255)}, LV_PART_MAIN);`,
    );
  };
  const emitFont = (symbol: string, size: number, name: string) => {
    const available = Array.from({ length: 21 }, (_, index) => 8 + index * 2);
    const nearest = available.reduce((best, candidate) =>
      Math.abs(candidate - size) < Math.abs(best - size) ? candidate : best,
    );
    c.push(
      `#if LV_FONT_MONTSERRAT_${nearest}`,
      `    lv_obj_set_style_text_font(${symbol}, &lv_font_montserrat_${nearest}, LV_PART_MAIN);`,
      '#endif',
    );
    warnings.push(
      `Text on ${name} requests LVGL Montserrat ${nearest}px${size !== nearest ? ` (nearest to ${size}px)` : ''}; enable LV_FONT_MONTSERRAT_${nearest} in lv_conf.h or the target default font will be used. Browser and LVGL glyph metrics may differ.`,
    );
  };
  const emitRotation = (
    symbol: string,
    pivotX: number,
    pivotY: number,
    angle: number,
    name: string,
  ) => {
    c.push(
      `    lv_obj_set_style_transform_pivot_x(${symbol}, ${Math.round(pivotX)}, LV_PART_MAIN);`,
      `    lv_obj_set_style_transform_pivot_y(${symbol}, ${Math.round(pivotY)}, LV_PART_MAIN);`,
      `    lv_obj_set_style_transform_rotation(${symbol}, ${Math.round((angle % 360) * 10)}, LV_PART_MAIN);`,
    );
    warnings.push(
      `Rotation on ${name} uses an LVGL object transform rounded to tenths of a degree; verify target transform support and input hit testing.`,
    );
  };
  const legacyNavigation = project.screens.some((screen) =>
    screen.elements.some((element) => {
      const component = element.componentId
        ? project.components.find((item) => item.id === element.componentId)
        : undefined;
      const action =
        (element.overrides as Partial<typeof element> | undefined)?.action ??
        component?.element.action ??
        element.action;
      return (
        !(element.interactions || []).some((flow) => flow.trigger === 'tap') &&
        project.screens.some((target) => target.name === action)
      );
    }),
  );
  if (legacyNavigation) c.push('static void navigate_event(lv_event_t * e);');
  let usesSwipe = false;
  const emitInteractionFlags = (
    element: Project['screens'][number]['elements'][number],
    symbol: string,
  ) => {
    const flows = element.interactions || [];
    if (
      flows.some((flow) =>
        ['tap', 'press', 'release', 'longPress', 'swipe', 'focus'].includes(flow.trigger),
      )
    )
      c.push(`    VISUALVGL_SET_CLICKABLE(${symbol}, true);`);
    if (flows.some((flow) => flow.trigger === 'focus'))
      c.push(`    VISUALVGL_SET_CLICK_FOCUSABLE(${symbol}, true);`);
    if (flows.some((flow) => flow.trigger === 'swipe')) {
      c.push(`    VISUALVGL_SET_GESTURE_BUBBLE(${symbol}, false);`);
      if (element.type !== 'carousel') {
        usesSwipe = true;
        c.push(
          `    lv_obj_add_event_cb(${symbol}, visualvgl_suppress_swipe_click, LV_EVENT_GESTURE, NULL);`,
        );
      }
      warnings.push(
        `Swipe on ${element.name} uses LVGL's input gesture thresholds; detection may differ from the editor preview.`,
      );
    }
  };
  const screenIds = allocateIdentifiers(project.screens.map((screen) => screen.id));
  let usesTimer = false;
  const hardwareFlows: { screen: string; name: string; fn: string }[] = [];
  const emitFlow = (
    flow: Interaction,
    index: number,
    element: Project['screens'][number]['elements'][number],
    en: string,
    sn: string,
    visibilityTargets: Map<string, string>,
    elementId: string,
  ) => {
    const fn = `interaction_${sn}_${elementId}_${index}`;
    const body = compileFlow(flow, project, screenSymbol, warnings, visibilityTargets);
    if (!body.length) {
      if (flow.actions.length === 0)
        warnings.push(`Interaction ${flow.id} on ${element.name} has no actions.`);
      return;
    }
    if (flow.trigger === 'hardwareEvent') {
      warnings.push(
        `Hardware input ${flow.eventName ?? 'button_a'} requires target firmware to call visualvgl_dispatch_hardware_event on the LVGL thread.`,
      );
      callbackDeclarations.push(`static void ${fn}(void);`);
      callbackDefinitions.push(
        `static void ${fn}(void) {`,
        ...body.map((line) => `    ${line}`),
        '}',
      );
      hardwareFlows.push({ screen: sn, name: flow.eventName ?? 'button_a', fn });
      return;
    }
    if (flow.trigger === 'timer') {
      usesTimer = true;
      const timer = `timer_${sn}_${elementId}_${index}`;
      callbackDeclarations.push(`static void ${fn}(lv_timer_t * timer);`);
      callbackDefinitions.push(
        `static void ${fn}(lv_timer_t * timer) {`,
        '    (void)timer;',
        ...body.map((line) => `    ${line}`),
        '}',
      );
      c.push(
        `    lv_timer_t * ${timer} = lv_timer_create(${fn}, ${flow.intervalMs ?? 1000}, NULL);`,
        `    lv_timer_pause(${timer});`,
        `    lv_obj_add_event_cb(screen_${sn}, visualvgl_timer_lifecycle, LV_EVENT_SCREEN_LOADED, ${timer});`,
        `    lv_obj_add_event_cb(screen_${sn}, visualvgl_timer_lifecycle, LV_EVENT_SCREEN_UNLOADED, ${timer});`,
      );
      return;
    }
    const event = eventFor[flow.trigger];
    if (!event) {
      warnings.push(
        `Trigger ${flow.trigger} on ${element.name} is not emitted by the LVGL compiler.`,
      );
      return;
    }
    c.push(
      `    lv_obj_add_event_cb(${flow.trigger === 'screenLoaded' ? `screen_${sn}` : en}, ${fn}, ${event}, NULL);`,
    );
    callbackDeclarations.push(`static void ${fn}(lv_event_t * e);`);
    callbackDefinitions.push(
      `static void ${fn}(lv_event_t * e) {`,
      '    (void)e;',
      ...(element.type === 'carousel' && flow.trigger === 'tap'
        ? [`    if (wheel_${sn}_${elementId}_dragged) return;`]
        : []),
      ...(flow.trigger === 'swipe' && flow.swipeDirection
        ? [
            '    lv_indev_t * indev = (lv_indev_t *)lv_event_get_param(e);',
            `    if (!indev || lv_indev_get_gesture_dir(indev) != LV_DIR_${{ left: 'LEFT', right: 'RIGHT', up: 'TOP', down: 'BOTTOM' }[flow.swipeDirection]}) return;`,
          ]
        : []),
      ...body.map((line) => `    ${line}`),
      '}',
    );
  };
  for (const screen of project.screens) {
    const sn = screenSymbol.get(screen.id)!;
    c.push(`static lv_obj_t * screen_${sn};`);
    const visibilityTargets = new Map<string, string>();
    for (const source of screen.elements)
      for (const flow of source.interactions || [])
        for (const action of flow.actions)
          if (action.type === 'setVisibility' && !visibilityTargets.has(action.elementId))
            visibilityTargets.set(
              action.elementId,
              `visibility_${id(sn)}_${visibilityTargets.size}`,
            );
    for (const ref of visibilityTargets.values()) bindingRefs.push(`static lv_obj_t * ${ref};`);
    // Emit parents before their children while preserving each sibling's document order.
    const children = new Map<string | undefined, typeof screen.elements>();
    for (const element of screen.elements) {
      const siblings = children.get(element.parentId) || [];
      siblings.push(element);
      children.set(element.parentId, siblings);
    }
    const visible: typeof screen.elements = [];
    const visit = (parentId: string | undefined) => {
      for (const element of children.get(parentId) || []) {
        visible.push(element);
        visit(element.id);
      }
    };
    visit(undefined);
    const symbols = allocateObjectIdentifiers(visible);
    const elementIds = allocateIdentifiers(visible.map((element) => element.id));
    c.push(
      `static void create_${sn}(void) {`,
      `    screen_${sn} = lv_obj_create(NULL);`,
      `    VISUALVGL_SET_SCROLLABLE(screen_${sn}, false);`,
      `    lv_obj_set_style_bg_color(screen_${sn}, lv_color_hex(${color(screen.background || '#11161A', screen.name)}), 0);`,
    );
    for (const original of visible) {
      const parent = original.parentId
        ? screen.elements.find((item) => item.id === original.parentId)
        : undefined;
      const parentSymbol = parent ? symbols.get(parent.id) : `screen_${sn}`;
      if (!parentSymbol) throw new Error(`Missing exported parent for ${original.name}.`);
      const element = parent
        ? { ...original, x: original.x - parent.x, y: original.y - parent.y }
        : original;
      if ([element.x, element.y, element.w, element.h].some((value) => !Number.isInteger(value)))
        warnings.push(`Geometry on ${element.name} is rounded to whole pixels in LVGL.`);
      if (
        ['rect', 'circle', 'line', 'path', 'polygon', 'button'].includes(element.type) &&
        !Number.isInteger(element.strokeWidth)
      )
        warnings.push(`Stroke width on ${element.name} is rounded to whole pixels in LVGL.`);
      const en = symbols.get(element.id);
      const elementId = elementIds.get(element.id)!;
      if (!en) continue;
      if (element.type === 'group') {
        c.push(
          `    lv_obj_t * ${en} = lv_obj_create(${parentSymbol});`,
          `    lv_obj_remove_style_all(${en});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    VISUALVGL_SET_SCROLLABLE(${en}, false);`,
          `    VISUALVGL_SET_CLICKABLE(${en}, false);`,
          `    VISUALVGL_SET_OVERFLOW_VISIBLE(${en}, true);`,
        );
        if (element.frameShape) {
          if (element.rotation !== 0)
            warnings.push(
              `Rotation on nested frame ${element.name} is not included in LVGL; its descendants retain their individual geometry.`,
            );
          const token = element.fillVariable
            ? project.variables.find((variable) => variable.name === element.fillVariable)?.value
            : undefined;
          const frameFill = typeof token === 'string' ? token : element.fill;
          const radius =
            element.frameShape === 'circular'
              ? Math.min(element.w, element.h) / 2
              : element.frameShape === 'rounded'
                ? Math.min(element.w, element.h) * 0.08
                : 0;
          c.push(
            `    lv_obj_set_style_radius(${en}, ${Math.round(radius)}, LV_PART_MAIN);`,
            `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(frameFill, element.name)}), LV_PART_MAIN);`,
            `    lv_obj_set_style_bg_opa(${en}, ${frameFill === '#00000000' ? 'LV_OPA_TRANSP' : 'LV_OPA_COVER'}, LV_PART_MAIN);`,
            `    lv_obj_set_style_border_color(${en}, lv_color_hex(${color(element.stroke, element.name)}), LV_PART_MAIN);`,
            `    lv_obj_set_style_border_width(${en}, ${element.stroke === '#00000000' ? 0 : 1}, LV_PART_MAIN);`,
            `    lv_obj_set_style_border_opa(${en}, LV_OPA_COVER, LV_PART_MAIN);`,
          );
          const gradient = simpleGradient({ ...element, type: 'rect' });
          if (gradient) emitGradient(en, element, gradient, 1);
          else if (element.fillGradient)
            warnings.push(
              `Gradient on nested frame ${element.name} is not emitted; its solid fill is used.`,
            );
          if (element.stroke !== '#00000000')
            warnings.push(
              `Border on nested frame ${element.name} is drawn inside its bounds in LVGL, whereas the editor centers the stroke.`,
            );
        }
        if (visibilityTargets.has(element.id))
          c.push(`    ${visibilityTargets.get(element.id)} = ${en};`);
        if (!element.visible) c.push(`    VISUALVGL_SET_HIDDEN(${en}, true);`);
        if (element.opacity !== 1)
          c.push(
            `    lv_obj_set_style_opa(${en}, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          );
        emitInteractionFlags(element, en);
        for (const [index, flow] of (element.interactions || []).entries())
          emitFlow(flow, index, element, en, sn, visibilityTargets, elementId);
        continue;
      }
      if (element.type === 'path') {
        if (!element.pathNodes || element.pathNodes.length < 2) {
          warnings.push(
            `Vector path ${element.name} has no editable Bézier nodes and is omitted from LVGL export.`,
          );
          continue;
        }
        const fn = `draw_path_${sn}_${elementId}`,
          stroke = color(element.stroke, element.name, true);
        if (element.fillGradient)
          warnings.push(
            `Gradient on vector path ${element.name} is not emitted; a solid fill is used.`,
          );
        if (element.opacity < 1)
          warnings.push(
            `Opacity on vector path ${element.name} is approximated on its stroke; the LVGL draw API does not provide SVG compositing parity.`,
          );
        const angle = (element.rotation * Math.PI) / 180,
          cx = (element.w * element.scaleX) / 2,
          cy = (element.h * element.scaleY) / 2,
          transform = (x: number, y: number) => {
            const sx = x * element.scaleX - cx,
              sy = y * element.scaleY - cy;
            return {
              x: sx * Math.cos(angle) - sy * Math.sin(angle) + cx,
              y: sx * Math.sin(angle) + sy * Math.cos(angle) + cy,
            };
          };
        const rawNodes = element.pathNodes.map((node) => ({
            anchor: transform(node.x, node.y),
            incoming: transform(node.inX, node.inY),
            outgoing: transform(node.outX, node.outY),
          })),
          coordinates = rawNodes.flatMap((node) => [node.anchor, node.incoming, node.outgoing]),
          minX = Math.min(...coordinates.map((point) => point.x)),
          minY = Math.min(...coordinates.map((point) => point.y)),
          maxX = Math.max(...coordinates.map((point) => point.x)),
          maxY = Math.max(...coordinates.map((point) => point.y)),
          pad = Math.ceil(Math.max(1, element.strokeWidth) / 2) + 1;
        const nodes = rawNodes.map((node) => ({
          x: node.anchor.x - minX + pad,
          y: node.anchor.y - minY + pad,
          inX: node.incoming.x - minX + pad,
          inY: node.incoming.y - minY + pad,
          outX: node.outgoing.x - minX + pad,
          outY: node.outgoing.y - minY + pad,
        }));
        const flattened = flattenBezierPath(nodes, !!element.closed);
        if (!flattened) {
          warnings.push(
            `Vector path ${element.name} is omitted because its geometry exceeds the safe LVGL sampling limits.`,
          );
          continue;
        }
        warnings.push(
          `Vector path ${element.name} is adaptively sampled and rounded to LVGL pixels${flattened.tolerance > 0.35 ? ` (sampling tolerance increased to ${flattened.tolerance.toFixed(2)} px to limit complexity)` : ''}.`,
        );
        if (flattened.depthLimited)
          warnings.push(
            `Vector path ${element.name} reached the maximum subdivision depth; its approximation may be less accurate.`,
          );
        callbackDeclarations.push(`static void ${fn}(lv_event_t * e);`);
        const drawLines: string[] = [
          'lv_obj_t * obj = lv_event_get_target(e);',
          'lv_layer_t * layer = lv_event_get_layer(e);',
          'lv_area_t area;',
          'lv_obj_get_coords(obj, &area);',
          'lv_draw_line_dsc_t dsc;',
          'lv_draw_line_dsc_init(&dsc);',
          `dsc.color = lv_color_hex(${stroke});`,
          `dsc.width = ${Math.max(0, Math.round(element.strokeWidth))};`,
          `dsc.opa = (lv_opa_t)((${Math.round(element.opacity * colorAlpha(element.stroke) * 255)}u * lv_obj_get_style_opa_recursive(obj, LV_PART_MAIN)) / 255u);`,
          'dsc.round_start = 1;',
          'dsc.round_end = 1;',
        ];
        const pathToken = element.fillVariable
          ? project.variables.find((variable) => variable.name === element.fillVariable)?.value
          : undefined;
        const pathFill = typeof pathToken === 'string' ? pathToken : element.fill;
        if (element.closed && colorAlpha(pathFill) > 0) {
          const triangles = triangulatePolygon(flattened.points.slice(0, -1));
          if (triangles) {
            drawLines.push(
              ...triangleStatements(
                triangles,
                color(pathFill, element.name, true),
                element.opacity * colorAlpha(pathFill),
              ),
            );
            warnings.push(
              `Fill on ${element.name} uses a sampled Bézier contour and triangles; its shape may differ and antialiasing can leave visible seams.`,
            );
          } else
            warnings.push(
              `Fill on ${element.name} is omitted because its contour is self-intersecting, degenerate, or too complex to triangulate.`,
            );
        }
        for (let i = 0; i < flattened.points.length - 1; i++) {
          const from = flattened.points[i],
            to = flattened.points[i + 1];
          drawLines.push(
            `dsc.p1.x = area.x1 + ${Math.round(from.x)};`,
            `dsc.p1.y = area.y1 + ${Math.round(from.y)};`,
            `dsc.p2.x = area.x1 + ${Math.round(to.x)};`,
            `dsc.p2.y = area.y1 + ${Math.round(to.y)};`,
            'lv_draw_line(layer, &dsc);',
          );
        }
        callbackDefinitions.push(
          `static void ${fn}(lv_event_t * e) {`,
          ...drawLines.map((line) => `    ${line}`),
          '}',
        );
        c.push(
          `    lv_obj_t * ${en} = lv_obj_create(${parentSymbol});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.ceil(maxX - minX + pad * 2))}, ${Math.max(1, Math.ceil(maxY - minY + pad * 2))});`,
          `    lv_obj_set_pos(${en}, ${Math.floor(element.x + minX - pad)}, ${Math.floor(element.y + minY - pad)});`,
          `    lv_obj_set_style_bg_opa(${en}, LV_OPA_TRANSP, 0);`,
          `    lv_obj_set_style_border_opa(${en}, LV_OPA_TRANSP, 0);`,
          `    lv_obj_set_style_pad_all(${en}, 0, 0);`,
          `    lv_obj_add_event_cb(${en}, ${fn}, LV_EVENT_DRAW_MAIN, NULL);`,
        );
        if (visibilityTargets.has(element.id))
          c.push(`    ${visibilityTargets.get(element.id)} = ${en};`);
        if (!element.visible) c.push(`    VISUALVGL_SET_HIDDEN(${en}, true);`);
        emitInteractionFlags(element, en);
        for (const [index, flow] of (element.interactions || []).entries())
          emitFlow(flow, index, element, en, sn, visibilityTargets, elementId);
        continue;
      }
      const mapped = (expression: string, reverse = false) => {
        const m = element.bindingMap;
        if (!m) return expression;
        usesMap = true;
        const values = reverse
          ? [m.outputMin, m.outputMax, m.inputMin, m.inputMax]
          : [m.inputMin, m.inputMax, m.outputMin, m.outputMax];
        return `visualvgl_map((double)(${expression}), ${values.map(numeric).join(', ')}, ${m.clamp ? 'true' : 'false'})`;
      };
      const formatLabel = (label: string, expression: string) => {
        const f = element.numberFormat;
        if (!f) return `lv_label_set_text_fmt(${label}, "%d", (int32_t)(${expression}));`;
        usesFormat = true;
        return `visualvgl_format_number(${label}, (double)(${expression}), ${f.decimals}, ${cString(f.prefix)}, ${cString(f.suffix)});`;
      };
      const variable = element.variable
        ? project.variables.find((item) => item.name === element.variable)
        : undefined;
      const live =
        variable &&
        variable.category !== 'token' &&
        (['arc', 'switch', 'slider', 'line', 'carousel'].includes(element.type)
          ? !textVariable(variable)
          : element.type === 'text');
      const ref = `binding_${screenIds.get(screen.id)!}_${elementId}`;
      if (live) {
        bindingRefs.push(`static lv_obj_t * ${ref};`);
        const updates = bindingUpdates.get(variable.name) || [];
        if (element.type === 'arc') {
          updates.push(`if (${ref}) lv_arc_set_value(${ref}, (int32_t)(${mapped('value')}));`);
          if (element.arcShowValue) {
            bindingRefs.push(`static lv_obj_t * ${ref}_value;`);
            updates.push(`if (${ref}_value) ${formatLabel(`${ref}_value`, mapped('value'))}`);
          }
        }
        if (element.type === 'line') {
          usesMath = true;
          updates.push(
            `if (${ref}) lv_obj_set_style_transform_rotation(${ref}, (int32_t)(fmod((double)(${mapped('value')}), 360.0) * 10.0), LV_PART_MAIN);`,
          );
        }
        if (element.type === 'carousel')
          updates.push(`if (${ref}) wheel_${sn}_${elementId}_set((int32_t)value, false);`);
        if (element.type === 'slider')
          updates.push(`if (${ref}) lv_slider_set_value(${ref}, (int32_t)value, LV_ANIM_OFF);`);
        if (element.type === 'switch')
          updates.push(
            `if (${ref}) { if (value != 0.0) lv_obj_add_state(${ref}, LV_STATE_CHECKED); else lv_obj_remove_state(${ref}, LV_STATE_CHECKED); }`,
          );
        if (element.type === 'text')
          updates.push(
            textVariable(variable)
              ? `if (${ref}) lv_label_set_text(${ref}, value);`
              : variable.type === 'boolean'
                ? `if (${ref}) lv_label_set_text(${ref}, value ? "true" : "false");`
                : `if (${ref}) ${formatLabel(ref, mapped('value'))}`,
          );
        bindingUpdates.set(variable.name, updates);
      }
      const tokenValue = element.fillVariable
          ? project.variables.find((variable) => variable.name === element.fillVariable)?.value
          : undefined,
        fillValue = typeof tokenValue === 'string' ? tokenValue : element.fill,
        alphaCapable = [
          'polygon',
          'rect',
          'circle',
          'line',
          'text',
          'button',
          'arc',
          'switch',
          'slider',
          'carousel',
        ].includes(element.type),
        fill = color(fillValue, element.name, alphaCapable),
        stroke = color(element.stroke, element.name, alphaCapable);
      const gradient = simpleGradient(element);
      if (element.fillGradient && !gradient)
        warnings.push(
          `${element.fillGradient.type} gradient on ${element.name} is not emitted by the LVGL 9.6 compiler; solid fallback color is used.`,
        );
      const ellipse = element.type === 'circle' && element.w !== element.h;
      const nativeRotation =
        !ellipse && ['rect', 'circle', 'button', 'switch', 'slider', 'arc'].includes(element.type);
      if (
        element.rotation !== 0 &&
        !nativeRotation &&
        element.type !== 'line' &&
        element.type !== 'polygon' &&
        !ellipse
      )
        warnings.push(`Rotation on ${element.name} is not included in the current export.`);
      if (
        !['arc', 'line', 'polygon', 'rect', 'button', 'circle'].includes(element.type) &&
        element.stroke !== '#00000000'
      )
        warnings.push(`Stroke on ${element.name} is not included in the current export.`);
      if (element.type === 'polygon' || ellipse) {
        const radius = Math.max(element.w, element.h) / 2;
        const segments = Math.max(
          12,
          Math.min(256, Math.ceil(Math.PI / Math.acos(Math.max(-1, 1 - 0.35 / radius)))),
        );
        const source = ellipse
          ? Array.from({ length: segments }, (_, index) => {
              const angle = (index * Math.PI * 2) / segments;
              return {
                x: (element.w / 2) * (1 + Math.cos(angle)),
                y: (element.h / 2) * (1 + Math.sin(angle)),
              };
            })
          : element.polygonPoints || [];
        if (ellipse)
          warnings.push(
            `Ellipse ${element.name} is approximated by a pixel-rounded polygon; its fill may show triangle seams.`,
          );
        else if (source.some((point) => !Number.isInteger(point.x) || !Number.isInteger(point.y)))
          warnings.push(`Vertices on polygon ${element.name} are rounded to whole pixels in LVGL.`);
        if (source.length < 3) {
          warnings.push(
            `Polygon ${element.name} has fewer than three vertices and is omitted from LVGL export.`,
          );
          continue;
        }
        const points = [...source, source[0]],
          minX = Math.min(...source.map((point) => point.x)),
          minY = Math.min(...source.map((point) => point.y)),
          pad = Math.ceil(element.strokeWidth / 2) + 1,
          coords = points
            .map(
              (point) =>
                `{${Math.round(point.x - minX + pad)}, ${Math.round(point.y - minY + pad)}}`,
            )
            .join(', '),
          dash =
            !ellipse && element.strokeStyle === 'dashed'
              ? Math.max(2, Math.round(element.strokeWidth * 4))
              : !ellipse && element.strokeStyle === 'dotted'
                ? 1
                : 0,
          gap = Math.max(2, Math.round(element.strokeWidth * 2));
        c.push(
          `    static const lv_point_precise_t ${en}_points[${points.length}] = { ${coords} };`,
          `    lv_obj_t * ${en} = lv_line_create(${parentSymbol});`,
          `    lv_line_set_points(${en}, ${en}_points, ${points.length});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x + minX - pad)}, ${Math.round(element.y + minY - pad)});`,
          `    lv_obj_set_style_line_color(${en}, lv_color_hex(${stroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_line_width(${en}, ${Math.max(0, Math.round(element.strokeWidth))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_line_opa(${en}, ${Math.round(element.opacity * colorAlpha(element.stroke) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_line_rounded(${en}, true, LV_PART_MAIN);`,
          ...(dash
            ? [
                `    lv_obj_set_style_line_dash_width(${en}, ${dash}, LV_PART_MAIN);`,
                `    lv_obj_set_style_line_dash_gap(${en}, ${gap}, LV_PART_MAIN);`,
              ]
            : []),
        );
        if (dash)
          warnings.push(
            `Dashed polygon ${element.name} restarts its dash pattern at each LVGL line segment; joins and spacing may differ from the canvas.`,
          );
        const polygonFill = typeof tokenValue === 'string' ? tokenValue : element.fill;
        if (colorAlpha(polygonFill) > 0) {
          const triangles = triangulatePolygon(
            source.map((point) => ({ x: point.x - minX + pad, y: point.y - minY + pad })),
          );
          if (triangles) {
            warnings.push(
              `Fill on ${ellipse ? 'ellipse' : 'polygon'} ${element.name} uses triangles; antialiasing can leave visible seams between them in LVGL.`,
            );
            const fn = `fill_polygon_${sn}_${elementId}`,
              lines = [
                'lv_obj_t * obj = lv_event_get_target(e);',
                'lv_layer_t * layer = lv_event_get_layer(e);',
                'lv_area_t area;',
                'lv_obj_get_coords(obj, &area);',
                ...triangleStatements(triangles, fill, element.opacity * colorAlpha(polygonFill)),
              ];
            callbackDeclarations.push(`static void ${fn}(lv_event_t * e);`);
            callbackDefinitions.push(
              `static void ${fn}(lv_event_t * e) {`,
              ...lines.map((line) => `    ${line}`),
              '}',
            );
            c.push(`    lv_obj_add_event_cb(${en}, ${fn}, LV_EVENT_DRAW_MAIN_BEGIN, NULL);`);
          } else
            warnings.push(
              `Fill on ${element.name} is omitted because its contour is self-intersecting, degenerate, or too complex to triangulate.`,
            );
        }
        if (element.rotation !== 0)
          emitRotation(
            en,
            element.w / 2 - minX + pad,
            element.h / 2 - minY + pad,
            element.rotation,
            element.name,
          );
      } else if (element.type === 'line') {
        const lineStroke = element.stroke === '#00000000' ? fill : stroke;
        const sx = element.lineStartX ?? 0,
          sy = element.lineStartY ?? 0,
          ex = element.lineEndX ?? element.w,
          ey = element.lineEndY ?? element.h,
          dx = ex - sx,
          dy = ey - sy,
          length = Math.hypot(dx, dy) || 1,
          curve = element.lineCurve || 0,
          cx = (sx + ex) / 2 - (dy / length) * curve,
          cy = (sy + ey) / 2 + (dx / length) * curve;
        const flattened = flattenBezierPath(
          [
            {
              x: sx,
              y: sy,
              inX: sx,
              inY: sy,
              outX: sx + (2 * (cx - sx)) / 3,
              outY: sy + (2 * (cy - sy)) / 3,
            },
            {
              x: ex,
              y: ey,
              inX: ex + (2 * (cx - ex)) / 3,
              inY: ey + (2 * (cy - ey)) / 3,
              outX: ex,
              outY: ey,
            },
          ],
          false,
        );
        if (!flattened)
          throw new Error(`Line ${element.name} exceeds the safe LVGL sampling limits.`);
        if (curve !== 0)
          warnings.push(
            `Curved line ${element.name} is adaptively sampled and rounded to LVGL pixels${flattened.tolerance > 0.35 ? ` (sampling tolerance increased to ${flattened.tolerance.toFixed(2)} px to limit complexity)` : ''}${flattened.depthLimited ? '; subdivision depth was limited' : ''}.`,
          );
        const sampled = flattened.points.map((point) => ({
            x: Math.round(point.x),
            y: Math.round(point.y),
          })),
          squarePoints =
            element.lineCap === 'square'
              ? extendSquareLineCaps(sampled, element.strokeWidth)
              : null,
          points = squarePoints || sampled,
          minX = Math.min(...points.map((point) => point.x)),
          minY = Math.min(...points.map((point) => point.y)),
          pad = Math.ceil(element.strokeWidth / 2) + 1,
          local = points
            .map((point) => `{${point.x - minX + pad}, ${point.y - minY + pad}}`)
            .join(', '),
          dash =
            element.strokeStyle === 'dashed'
              ? Math.max(2, Math.round(element.strokeWidth * 4))
              : element.strokeStyle === 'dotted'
                ? 1
                : 0,
          gap =
            element.strokeStyle === 'dotted'
              ? Math.max(2, Math.round(element.strokeWidth * 2))
              : Math.max(2, Math.round(element.strokeWidth * 2));
        c.push(
          `    static const lv_point_precise_t ${en}_points[${points.length}] = { ${local} };`,
          `    lv_obj_t * ${en} = lv_line_create(${parentSymbol});`,
          `    lv_line_set_points(${en}, ${en}_points, ${points.length});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x + minX - pad)}, ${Math.round(element.y + minY - pad)});`,
          `    lv_obj_set_style_line_color(${en}, lv_color_hex(${lineStroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_line_width(${en}, ${Math.max(0, Math.round(element.strokeWidth))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_line_opa(${en}, ${Math.round(element.opacity * colorAlpha(element.stroke === '#00000000' ? fillValue : element.stroke) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_line_rounded(${en}, ${!element.lineCap || element.lineCap === 'round' ? 'true' : 'false'}, LV_PART_MAIN);`,
          ...(dash
            ? [
                `    lv_obj_set_style_line_dash_width(${en}, ${dash}, LV_PART_MAIN);`,
                `    lv_obj_set_style_line_dash_gap(${en}, ${gap}, LV_PART_MAIN);`,
              ]
            : []),
        );
        if (live) {
          usesMath = true;
          c.push(
            `    lv_obj_set_style_transform_pivot_x(${en}, ${Math.round(sx - minX + pad)}, LV_PART_MAIN);`,
            `    lv_obj_set_style_transform_pivot_y(${en}, ${Math.round(sy - minY + pad)}, LV_PART_MAIN);`,
            `    lv_obj_set_style_transform_rotation(${en}, (int32_t)(fmod((double)(${mapped(`visualvgl_get_${id(variable.name)}()`)}), 360.0) * 10.0), LV_PART_MAIN);`,
          );
          warnings.push(
            `Needle ${element.name} uses LVGL object transforms and tenths of a degree; target transform support and rendering must be verified.`,
          );
        }
        if (!live && element.rotation !== 0)
          emitRotation(
            en,
            element.w / 2 - minX + pad,
            element.h / 2 - minY + pad,
            element.rotation,
            element.name,
          );
        if (element.lineCap === 'square' && !squarePoints)
          warnings.push(
            `Square line caps on ${element.name} cannot be generated for a zero-length line.`,
          );
        else if (element.lineCap === 'square')
          warnings.push(
            `Square line caps on ${element.name} use extended endpoints rounded to LVGL pixels${element.strokeStyle && element.strokeStyle !== 'solid' ? '; dash placement may differ' : ''}.`,
          );
      } else if (element.type === 'text') {
        c.push(
          `    lv_obj_t * ${en} = lv_label_create(${parentSymbol});`,
          `    lv_label_set_long_mode(${en}, LV_LABEL_LONG_CLIP);`,
          `    lv_obj_set_width(${en}, ${Math.max(1, Math.round(element.w))});`,
          `    lv_label_set_text(${en}, ${cString(element.text)});`,
          `    lv_obj_set_style_text_align(${en}, LV_TEXT_ALIGN_CENTER, LV_PART_MAIN);`,
        );
        emitFont(en, element.fontSize, element.name);
        c.push(
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y + element.h / 2)} - lv_font_get_line_height(lv_obj_get_style_text_font(${en}, LV_PART_MAIN)) / 2);`,
          `    lv_obj_set_style_text_color(${en}, lv_color_hex(${fill}), 0);`,
          `    lv_obj_set_style_text_opa(${en}, ${Math.round(element.opacity * colorAlpha(fillValue) * 255)}, 0);`,
        );
        warnings.push(`Text on ${element.name} clips to the layer width in LVGL.`);
        if (live && variable.type === 'float' && !element.numberFormat)
          warnings.push(
            `Float binding on ${element.name} is displayed as an integer; custom formatting is not yet supported.`,
          );
        if (live)
          c.push(
            textVariable(variable)
              ? `    lv_label_set_text(${en}, visualvgl_get_${id(variable.name)}());`
              : variable.type === 'boolean'
                ? `    lv_label_set_text(${en}, visualvgl_get_${id(variable.name)}() ? "true" : "false");`
                : `    ${formatLabel(en, mapped(`visualvgl_get_${id(variable.name)}()`))}`,
          );
      } else if (element.type === 'button') {
        c.push(
          `    lv_obj_t * ${en} = lv_button_create(${parentSymbol});`,
          `    lv_obj_remove_style_all(${en});`,
          `    lv_obj_set_style_radius(${en}, ${Math.max(0, Math.round(element.radius))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_color(${en}, lv_color_hex(${stroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_border_width(${en}, ${element.stroke === '#00000000' ? 0 : Math.max(0, Math.round(element.strokeWidth))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_opa(${en}, ${Math.round(element.opacity * colorAlpha(element.stroke) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), 0);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(element.opacity * colorAlpha(fillValue) * 255)}, 0);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(element.pressedFill || fillValue, element.name, true)}), LV_STATE_PRESSED);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(element.opacity * colorAlpha(element.pressedFill || fillValue) * 255)}, LV_STATE_PRESSED);`,
          `    lv_obj_t * ${en}_label = lv_label_create(${en});`,
          `    lv_label_set_text(${en}_label, ${cString(element.text)});`,
        );
        emitFont(`${en}_label`, element.fontSize, element.name);
        c.push(
          `    lv_obj_set_style_text_color(${en}_label, lv_color_hex(0x101414), LV_PART_MAIN);`,
          `    lv_obj_set_style_text_opa(${en}_label, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          `    lv_obj_center(${en}_label);`,
        );
        if (element.stroke !== '#00000000' && element.strokeWidth > 0)
          warnings.push(
            `Border on ${element.name} is drawn inside its bounds in LVGL, whereas the editor centers the stroke.`,
          );
        const target = !(element.interactions || []).some((flow) => flow.trigger === 'tap')
          ? project.screens.find((item) => item.name === element.action)
          : undefined;
        if (target)
          c.push(
            `    lv_obj_add_event_cb(${en}, navigate_event, LV_EVENT_CLICKED, (void *)${cString(screenSymbol.get(target.id)!)});`,
          );
        else if (
          element.action &&
          !(element.interactions || []).some((flow) => flow.trigger === 'tap')
        )
          warnings.push(
            `Action target "${element.action}" on ${element.name} does not match a screen.`,
          );
      } else if (element.type === 'rect' || element.type === 'circle') {
        const radius =
          element.type === 'circle'
            ? 'LV_RADIUS_CIRCLE'
            : String(Math.max(0, Math.round(element.radius)));
        c.push(
          `    lv_obj_t * ${en} = lv_obj_create(${parentSymbol});`,
          `    lv_obj_remove_style_all(${en});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_radius(${en}, ${radius}, LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(element.opacity * colorAlpha(fillValue) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_color(${en}, lv_color_hex(${stroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_border_width(${en}, ${element.stroke === '#00000000' ? 0 : Math.max(0, Math.round(element.strokeWidth))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_opa(${en}, ${Math.round(element.opacity * colorAlpha(element.stroke) * 255)}, LV_PART_MAIN);`,
        );
        if (element.stroke !== '#00000000' && element.strokeWidth > 0)
          warnings.push(
            `Border on ${element.name} is drawn inside its bounds in LVGL, whereas the editor centers the stroke.`,
          );
      } else if (element.type === 'switch') {
        const onFill = element.onFill || '#b5ec64',
          knobFill = element.knobFill || '#dbe0e1',
          activeKnobFill = element.activeKnobFill || '#253314',
          offBorder = element.stroke === '#00000000' ? fillValue : element.stroke,
          onBorder = element.stroke === '#00000000' ? onFill : element.stroke;
        c.push(
          `    lv_obj_t * ${en} = lv_switch_create(${parentSymbol});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_opa(${en}, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_radius(${en}, ${Math.max(0, Math.round(element.radius))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_radius(${en}, ${Math.max(0, Math.round(element.radius))}, LV_PART_INDICATOR);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(fillValue) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_width(${en}, 1, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_color(${en}, lv_color_hex(${color(offBorder, element.name, true)}), LV_PART_MAIN);`,
          `    lv_obj_set_style_border_opa(${en}, ${Math.round(colorAlpha(offBorder) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_color(${en}, lv_color_hex(${color(onBorder, element.name, true)}), LV_PART_MAIN | LV_STATE_CHECKED);`,
          `    lv_obj_set_style_border_opa(${en}, ${Math.round(colorAlpha(onBorder) * 255)}, LV_PART_MAIN | LV_STATE_CHECKED);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(onFill, element.name, true)}), LV_PART_INDICATOR | LV_STATE_CHECKED);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(onFill) * 255)}, LV_PART_INDICATOR | LV_STATE_CHECKED);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(knobFill, element.name, true)}), LV_PART_KNOB);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(knobFill) * 255)}, LV_PART_KNOB);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(activeKnobFill, element.name, true)}), LV_PART_KNOB | LV_STATE_CHECKED);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(activeKnobFill) * 255)}, LV_PART_KNOB | LV_STATE_CHECKED);`,
        );
        if (element.variable) {
          c.push(
            `    if (visualvgl_get_${id(element.variable)}() != 0.0) lv_obj_add_state(${en}, LV_STATE_CHECKED);`,
          );
        }
        if (element.switchVariant === 'outline')
          c.push(`    lv_obj_set_style_bg_opa(${en}, LV_OPA_TRANSP, LV_PART_MAIN);`);
        warnings.push(
          `Switch ${element.name} uses native LVGL geometry; track and knob proportions may differ from the canvas.`,
        );
      } else if (element.type === 'slider') {
        const trackFill = element.stroke === '#00000000' ? '#3b4248' : element.stroke;
        c.push(
          `    lv_obj_t * ${en} = lv_slider_create(${parentSymbol});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_opa(${en}, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${color(trackFill, element.name, true)}), LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(trackFill) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), LV_PART_INDICATOR);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(fillValue) * 255)}, LV_PART_INDICATOR);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), LV_PART_KNOB);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(fillValue) * 255)}, LV_PART_KNOB);`,
        );
        if (variable) {
          const min = variable.min ?? 0,
            max = variable.max ?? 100;
          c.push(
            `    lv_slider_set_range(${en}, ${Math.floor(min)}, ${Math.ceil(max)});`,
            `    lv_slider_set_value(${en}, (int32_t)visualvgl_get_${id(variable.name)}(), LV_ANIM_OFF);`,
          );
          if (variable.type === 'float')
            warnings.push(
              `Float slider ${element.name} uses integer LVGL steps; fractional values are approximated.`,
            );
        }
      } else if (element.type === 'carousel') {
        const items = element.carouselItems?.length
            ? element.carouselItems
            : ['Drive', 'Comfort', 'Display', 'Sound', 'System'],
          selected = clampIndex(
            element.variable
              ? Number(project.variables.find((item) => item.name === element.variable)?.value ?? 0)
              : 0,
            items.length - 1,
          ),
          spacing = Math.max(1, Math.round(element.carouselItemSpacing ?? 38)),
          falloff = Math.round((element.carouselOpacityFalloff ?? 0.28) * 1000),
          scaleFalloff = Math.round((element.carouselScaleFalloff ?? 0.16) * 1000),
          selectedColorValue = element.carouselSelectedColor ?? '#b5ec64',
          textColorValue = element.carouselTextColor ?? '#e8ece7',
          selectedColor = color(selectedColorValue, element.name, true),
          textColor = color(textColorValue, element.name, true),
          wheel = `wheel_${sn}_${elementId}`;
        bindingRefs.push(
          `static lv_obj_t * ${wheel}_object;`,
          `static lv_obj_t * ${wheel}_items[${items.length}];`,
          `static int32_t ${wheel}_index = -1;`,
          `static int32_t ${wheel}_start_index;`,
          `static int32_t ${wheel}_start_y;`,
          `static bool ${wheel}_dragged;`,
        );
        callbackDeclarations.push(
          `static void ${wheel}_set(int32_t index, bool notify);`,
          `static void ${wheel}_input(lv_event_t * e);`,
        );
        callbackDefinitions.push(
          `static void ${wheel}_set(int32_t index, bool notify) {`,
          `    if (index < 0) index = 0;`,
          `    if (index >= ${items.length}) index = ${items.length - 1};`,
          `    if (index == ${wheel}_index) return;`,
          `    int32_t previous = ${wheel}_index;`,
          `    ${wheel}_index = index;`,
          `    for (int32_t i = 0; i < ${items.length}; i++) {`,
          `        int32_t distance = i - index;`,
          `        int32_t magnitude = distance < 0 ? -distance : distance;`,
          `        int32_t alpha = 1000 - magnitude * ${falloff};`,
          `        if (alpha < 160) alpha = 160;`,
          `        int32_t scale = 1000 - magnitude * ${scaleFalloff};`,
          `        if (scale < 550) scale = 550;`,
          `        lv_obj_align(${wheel}_items[i], LV_ALIGN_CENTER, 0, distance * ${spacing});`,
          `        lv_obj_set_style_text_color(${wheel}_items[i], lv_color_hex(i == index ? ${selectedColor} : ${textColor}), LV_PART_MAIN);`,
          `        lv_obj_set_style_text_opa(${wheel}_items[i], (lv_opa_t)(alpha * (i == index ? ${Math.round(colorAlpha(selectedColorValue) * 255)} : ${Math.round(colorAlpha(textColorValue) * 255)}) / 1000), LV_PART_MAIN);`,
          `        lv_obj_set_style_transform_scale_x(${wheel}_items[i], (scale * 256 + 500) / 1000, LV_PART_MAIN);`,
          `        lv_obj_set_style_transform_scale_y(${wheel}_items[i], (scale * 256 + 500) / 1000, LV_PART_MAIN);`,
          `    }`,
          ...(live ? [`    if (notify) visualvgl_set_${id(variable.name)}(index);`] : []),
          `    if (notify && ${wheel}_index != previous) lv_obj_send_event(${wheel}_object, LV_EVENT_VALUE_CHANGED, NULL);`,
          `}`,
          `static void ${wheel}_input(lv_event_t * e) {`,
          `    lv_event_code_t code = lv_event_get_code(e);`,
          `    if (code != LV_EVENT_PRESSED && code != LV_EVENT_PRESSING && code != LV_EVENT_RELEASED) return;`,
          `    lv_indev_t * indev = (lv_indev_t *)lv_event_get_param(e);`,
          `    if (!indev) return;`,
          `    lv_point_t point;`,
          `    lv_indev_get_point(indev, &point);`,
          `    if (code == LV_EVENT_PRESSED) { ${wheel}_start_y = point.y; ${wheel}_start_index = ${wheel}_index; ${wheel}_dragged = false; return; }`,
          `    int32_t delta = point.y - ${wheel}_start_y;`,
          `    if (delta > 4 || delta < -4) { if (!${wheel}_dragged) ${wheel}_start_index = ${wheel}_index; ${wheel}_dragged = true; }`,
          `    int32_t steps = (delta < 0 ? -delta : delta) + ${Math.floor(spacing / 2)};`,
          `    steps /= ${spacing};`,
          `    if (delta < 0) steps = -steps;`,
          `    ${wheel}_set(${wheel}_start_index - steps, true);`,
          `}`,
        );
        c.push(
          `    lv_obj_t * ${en} = lv_obj_create(${parentSymbol});`,
          `    lv_obj_remove_style_all(${en});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_radius(${en}, ${Math.max(0, Math.round(element.radius))}, LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), LV_PART_MAIN);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(colorAlpha(fillValue) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_color(${en}, lv_color_hex(${element.stroke === '#00000000' ? '0x343C40' : stroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_border_width(${en}, 1, LV_PART_MAIN);`,
          `    lv_obj_set_style_border_opa(${en}, ${Math.round((element.stroke === '#00000000' ? 1 : colorAlpha(element.stroke)) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_opa(${en}, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_clip_corner(${en}, true, LV_PART_MAIN);`,
          `    VISUALVGL_SET_SCROLLABLE(${en}, false);`,
          `    VISUALVGL_SET_CLICKABLE(${en}, true);`,
          `    VISUALVGL_SET_GESTURE_BUBBLE(${en}, false);`,
          `    ${wheel}_object = ${en};`,
        );
        emitFont(en, element.fontSize || 18, element.name);
        items.forEach((item, index) => {
          c.push(
            `    ${wheel}_items[${index}] = lv_label_create(${en});`,
            `    lv_label_set_text(${wheel}_items[${index}], ${cString(item)});`,
            `    lv_obj_set_style_transform_pivot_x(${wheel}_items[${index}], lv_pct(50), LV_PART_MAIN);`,
            `    lv_obj_set_style_transform_pivot_y(${wheel}_items[${index}], lv_pct(50), LV_PART_MAIN);`,
          );
        });
        c.push(
          `    ${wheel}_index = -1;`,
          `    ${wheel}_set(${selected}, false);`,
          `    lv_obj_add_event_cb(${en}, ${wheel}_input, LV_EVENT_ALL, NULL);`,
        );
        if (!Number.isInteger(element.carouselItemSpacing ?? 38))
          warnings.push(
            `Item spacing on wheel ${element.name} is rounded to whole pixels in LVGL.`,
          );
        warnings.push(
          `Wheel selector ${element.name} uses LVGL transforms for scale falloff; verify target memory and transform support. Selection snaps in discrete steps; easing, item-specific content and pixel-identical typography are not emitted.`,
        );
      } else if (element.type === 'arc') {
        const min = element.arcRangeMin ?? 0,
          max = element.arcRangeMax ?? 100,
          start = element.arcStartAngle ?? 135,
          end = element.arcEndAngle ?? 45,
          width = Math.max(1, Math.round(element.arcLineWidth ?? 12));
        c.push(
          `    lv_obj_t * ${en} = lv_arc_create(${parentSymbol});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_remove_style(${en}, NULL, LV_PART_KNOB);`,
          `    VISUALVGL_SET_CLICKABLE(${en}, false);`,
          `    lv_obj_set_style_opa(${en}, ${Math.round(element.opacity * 255)}, LV_PART_MAIN);`,
          `    lv_arc_set_bg_angles(${en}, ${Math.round(start)}, ${Math.round(end)});`,
          `    lv_arc_set_range(${en}, ${Math.round(min)}, ${Math.round(max)});`,
          `    lv_arc_set_value(${en}, ${element.variable ? `(int32_t)(${mapped(`visualvgl_get_${id(element.variable)}()`)})` : `${Math.round(min)}`});`,
          `    lv_obj_set_style_arc_color(${en}, lv_color_hex(${element.stroke === '#00000000' ? '0x30393B' : stroke}), LV_PART_MAIN);`,
          `    lv_obj_set_style_arc_color(${en}, lv_color_hex(${fill}), LV_PART_INDICATOR);`,
          `    lv_obj_set_style_arc_opa(${en}, ${Math.round((element.stroke === '#00000000' ? 1 : colorAlpha(element.stroke)) * 255)}, LV_PART_MAIN);`,
          `    lv_obj_set_style_arc_opa(${en}, ${Math.round(colorAlpha(fillValue) * 255)}, LV_PART_INDICATOR);`,
          `    lv_obj_set_style_arc_width(${en}, ${width}, LV_PART_MAIN);`,
          `    lv_obj_set_style_arc_width(${en}, ${width}, LV_PART_INDICATOR);`,
          `    lv_obj_set_style_arc_rounded(${en}, ${element.arcCap !== 'butt' ? 'true' : 'false'}, LV_PART_MAIN);`,
          `    lv_obj_set_style_arc_rounded(${en}, ${element.arcCap !== 'butt' ? 'true' : 'false'}, LV_PART_INDICATOR);`,
        );
        if (!Number.isInteger(start) || !Number.isInteger(end))
          warnings.push(`Arc angles on ${element.name} are rounded to whole degrees by LVGL.`);
        if (
          element.interactions?.some((flow) =>
            ['tap', 'press', 'release', 'longPress', 'swipe', 'focus'].includes(flow.trigger),
          )
        )
          warnings.push(
            `Arc ${element.name} has touch interactions; LVGL may also adjust its value when touched.`,
          );
        if (element.arcShowValue) {
          const initial = element.variable
            ? mapped(`visualvgl_get_${id(element.variable)}()`)
            : numeric(min);
          c.push(
            `    lv_obj_t * ${en}_value = lv_label_create(${en});`,
            `    ${formatLabel(`${en}_value`, initial)}`,
            `    lv_obj_center(${en}_value);`,
          );
          if (live) c.push(`    ${ref}_value = ${en}_value;`);
        }
      } else {
        c.push(
          `    lv_obj_t * ${en} = lv_obj_create(${parentSymbol});`,
          `    lv_obj_set_size(${en}, ${Math.max(1, Math.round(element.w))}, ${Math.max(1, Math.round(element.h))});`,
          `    lv_obj_set_pos(${en}, ${Math.round(element.x)}, ${Math.round(element.y)});`,
          `    lv_obj_set_style_bg_color(${en}, lv_color_hex(${fill}), 0);`,
          `    lv_obj_set_style_bg_opa(${en}, ${Math.round(element.opacity * 255)}, 0);`,
        );
        warnings.push(
          `${element.type} ${element.name} currently exports as a visual container; interactive LVGL export is not implemented for this widget.`,
        );
      }
      if (gradient) emitGradient(en, element, gradient, element.opacity);
      if (nativeRotation && element.rotation !== 0) {
        emitRotation(en, element.w / 2, element.h / 2, element.rotation, element.name);
      }
      if (live && element.valueThreshold && ['arc', 'line', 'text'].includes(element.type)) {
        const setter =
          element.type === 'arc'
            ? 'lv_obj_set_style_arc_color'
            : element.type === 'line'
              ? 'lv_obj_set_style_line_color'
              : 'lv_obj_set_style_text_color';
        const part = element.type === 'arc' ? 'LV_PART_INDICATOR' : 'LV_PART_MAIN';
        const base = element.type === 'line' && element.stroke !== '#00000000' ? stroke : fill;
        const active = color(element.valueThreshold.color, element.name, true);
        const choose = (expression: string) =>
          `((${expression}) >= ${numeric(element.valueThreshold!.at)} ? lv_color_hex(${active}) : lv_color_hex(${base}))`;
        c.push(`    ${setter}(${en}, ${choose(`visualvgl_get_${id(variable.name)}()`)}, ${part});`);
        bindingUpdates
          .get(variable.name)!
          .push(`if (${ref}) ${setter}(${ref}, ${choose('value')}, ${part});`);
        const opacitySetter =
          element.type === 'arc'
            ? 'lv_obj_set_style_arc_opa'
            : element.type === 'line'
              ? 'lv_obj_set_style_line_opa'
              : 'lv_obj_set_style_text_opa';
        const baseValue =
          element.type === 'line' && element.stroke !== '#00000000' ? element.stroke : fillValue;
        const scale = element.type === 'arc' ? 1 : element.opacity;
        const activeOpacity = Math.round(scale * colorAlpha(element.valueThreshold.color) * 255);
        const baseOpacity = Math.round(scale * colorAlpha(baseValue) * 255);
        const chooseOpacity = (expression: string) =>
          `((${expression}) >= ${numeric(element.valueThreshold!.at)} ? ${activeOpacity} : ${baseOpacity})`;
        c.push(
          `    ${opacitySetter}(${en}, ${chooseOpacity(`visualvgl_get_${id(variable.name)}()`)}, ${part});`,
        );
        bindingUpdates
          .get(variable.name)!
          .push(`if (${ref}) ${opacitySetter}(${ref}, ${chooseOpacity('value')}, ${part});`);
      }
      if (live) c.push(`    ${ref} = ${en};`);
      if (visibilityTargets.has(element.id))
        c.push(`    ${visibilityTargets.get(element.id)} = ${en};`);
      if (!element.visible) c.push(`    VISUALVGL_SET_HIDDEN(${en}, true);`);
      if (live && ['switch', 'arc', 'slider'].includes(element.type)) {
        const fn = `binding_event_${sn}_${elementId}`;
        callbackDeclarations.push(`static void ${fn}(lv_event_t * e);`);
        const read =
          element.type === 'switch'
            ? 'lv_obj_has_state(lv_event_get_target(e), LV_STATE_CHECKED) ? 1.0 : 0.0'
            : element.type === 'arc'
              ? mapped('lv_arc_get_value(lv_event_get_target(e))', true)
              : '(double)lv_slider_get_value(lv_event_get_target(e))';
        callbackDefinitions.push(
          `static void ${fn}(lv_event_t * e) {`,
          `    visualvgl_set_${id(variable.name)}(${read});`,
          '}',
        );
        c.push(`    lv_obj_add_event_cb(${en}, ${fn}, LV_EVENT_VALUE_CHANGED, NULL);`);
      }
      emitInteractionFlags(element, en);
      for (const [index, flow] of (element.interactions || []).entries())
        emitFlow(flow, index, element, en, sn, visibilityTargets, elementId);
    }
    c.push('}');
  }
  if (legacyNavigation) {
    c.push(
      'static void navigate_event(lv_event_t * e) {',
      '    const char * target = (const char *)lv_event_get_user_data(e);',
    );
    for (const screen of project.screens)
      c.push(
        `    if (target && strcmp(target, ${cString(screenSymbol.get(screen.id)!)} ) == 0) lv_screen_load(screen_${screenSymbol.get(screen.id)!});`,
      );
    c.push('}');
  }
  const helpers: string[] = [];
  if (usesMap)
    helpers.push(
      'static double visualvgl_map(double value, double in_min, double in_max, double out_min, double out_max, bool clamp) {',
      '    double t = (value - in_min) / (in_max - in_min);',
      '    if (clamp) { if (t < 0.0) t = 0.0; if (t > 1.0) t = 1.0; }',
      '    return out_min + t * (out_max - out_min);',
      '}',
    );
  if (usesFormat)
    helpers.push(
      'static void visualvgl_format_number(lv_obj_t * label, double value, int decimals, const char * prefix, const char * suffix) {',
      '    char buffer[1024];',
      '    (void)snprintf(buffer, sizeof(buffer), "%s%.*f%s", prefix, decimals, value, suffix);',
      '    lv_label_set_text(label, buffer);',
      '}',
    );
  c.splice(
    3,
    0,
    ...(usesFormat ? ['#include <stdio.h>'] : []),
    ...(usesMath ? ['#include <math.h>'] : []),
  );
  if (usesTimer) {
    callbackDeclarations.unshift('static void visualvgl_timer_lifecycle(lv_event_t * e);');
    callbackDefinitions.push(
      'static void visualvgl_timer_lifecycle(lv_event_t * e) {',
      '    lv_timer_t * timer = (lv_timer_t *)lv_event_get_user_data(e);',
      '    if (lv_event_get_code(e) == LV_EVENT_SCREEN_LOADED) { lv_timer_reset(timer); lv_timer_resume(timer); }',
      '    else if (lv_event_get_code(e) == LV_EVENT_SCREEN_UNLOADED) lv_timer_pause(timer);',
      '}',
    );
  }
  if (usesSwipe) {
    callbackDeclarations.unshift('static void visualvgl_suppress_swipe_click(lv_event_t * e);');
    callbackDefinitions.push(
      'static void visualvgl_suppress_swipe_click(lv_event_t * e) {',
      '    lv_indev_t * indev = (lv_indev_t *)lv_event_get_param(e);',
      '    if (indev) lv_indev_wait_release(indev);',
      '}',
    );
  }
  if (callbackDeclarations.length || bindingRefs.length || helpers.length)
    c.splice(
      3 + (usesFormat ? 1 : 0) + (usesMath ? 1 : 0),
      0,
      ...bindingRefs,
      ...callbackDeclarations,
      ...helpers,
    );
  for (const variable of runtimeVariables) {
    const updates = bindingUpdates.get(variable.name) || [];
    c.push(
      `void visualvgl_refresh_${id(variable.name)}(${variableType(variable)} value) {`,
      ...(updates.length ? updates.map((line) => `    ${line}`) : ['    (void)value;']),
      '}',
    );
  }
  if (callbackDefinitions.length) c.push('', ...callbackDefinitions);
  c.push(
    'void visualvgl_dispatch_hardware_event(const char * name) {',
    '    if (!name) return;',
    ...(hardwareFlows.length
      ? [
          '    lv_obj_t * active = lv_screen_active();',
          ...hardwareFlows.map(
            (flow) =>
              `    if (active == screen_${flow.screen} && strcmp(name, ${cString(flow.name)}) == 0) ${flow.fn}();`,
          ),
        ]
      : []),
    '}',
  );
  const first =
    project.screens.find((screen) => screen.id === project.startScreenId) || project.screens[0];
  c.push(
    'void visualvgl_init(void) {',
    ...project.screens.map((screen) => `    create_${screenSymbol.get(screen.id)!}();`),
    ...(first ? [`    lv_screen_load(screen_${screenSymbol.get(first.id)!});`] : []),
    '}',
  );
  const header = [
    '#ifndef VISUALVGL_UI_H',
    '#define VISUALVGL_UI_H',
    '#include "lvgl.h"',
    '#include <stdbool.h>',
    '#include <stdint.h>',
    'void visualvgl_init(void);',
    ...runtimeVariables.flatMap((variable) => [
      `${variableType(variable)} visualvgl_get_${id(variable.name)}(void);`,
      `${textVariable(variable) ? 'bool' : 'void'} visualvgl_set_${id(variable.name)}(${variableType(variable)} value);`,
      `void visualvgl_refresh_${id(variable.name)}(${variableType(variable)} value);`,
    ]),
    'void visualvgl_dispatch_hardware_event(const char * name);',
    'void visualvgl_invoke_callback(const char * name);',
    'void visualvgl_play_sound(const char * asset_id);',
    'void visualvgl_gpio_write(uint32_t pin, bool value);',
    'void visualvgl_emit_hardware_event(const char * name);',
    '#endif',
  ];
  const integration = [
    '#include "visualvgl_ui.h"',
    '#include <string.h>',
    ...(runtimeVariables.some((variable) => variable.type === 'float')
      ? ['#include <math.h>']
      : []),
    '/* String setters copy up to 255 UTF-8 bytes and return false when the value does not fit. */',
    ...runtimeVariables.flatMap((variable) => {
      const name = id(variable.name),
        type = variableType(variable);
      if (textVariable(variable))
        return [
          `static char value_${name}[256] = ${cString(String(variable.value))};`,
          `${type} visualvgl_get_${name}(void) { return value_${name}; }`,
          `bool visualvgl_set_${name}(${type} value) { if (!value) return false; size_t length = strlen(value); if (length >= sizeof(value_${name})) return false; ${variable.type === 'enum' && variable.options?.length ? `if (${variable.options.map((option) => `strcmp(value, ${cString(option)}) != 0`).join(' && ')}) return false; ` : ''}memmove(value_${name}, value, length + 1); visualvgl_refresh_${name}(value_${name}); return true; }`,
        ];
      const value =
        typeof variable.value === 'boolean'
          ? variable.value
            ? 'true'
            : 'false'
          : variable.type === 'integer'
            ? String(variable.value)
            : numeric(Number(variable.value));
      const checks = [
        ...(variable.type === 'float' ? ['if (!isfinite(value)) return;'] : []),
        ...(variable.type === 'integer' || variable.type === 'float'
          ? [
              ...(variable.min !== undefined
                ? [
                    `if (value < ${variable.type === 'integer' ? String(variable.min) : numeric(variable.min)}) value = ${variable.type === 'integer' ? String(variable.min) : numeric(variable.min)};`,
                  ]
                : []),
              ...(variable.max !== undefined
                ? [
                    `if (value > ${variable.type === 'integer' ? String(variable.max) : numeric(variable.max)}) value = ${variable.type === 'integer' ? String(variable.max) : numeric(variable.max)};`,
                  ]
                : []),
            ]
          : []),
      ].join(' ');
      return [
        `static ${type} value_${name} = ${value};`,
        `${type} visualvgl_get_${name}(void) { return value_${name}; }`,
        `void visualvgl_set_${name}(${type} value) { ${checks} value_${name} = value; visualvgl_refresh_${name}(value); }`,
      ];
    }),
  ];
  const readme = `# ${project.name}\n\nGenerated for LVGL 9.6.0. Representative generated projects are also tested against LVGL 9.2.2. Add the C, header, and integration files to your application and call visualvgl_init() after display initialization.\n\nDisplay: ${project.display.width}x${project.display.height}, ${project.display.shape}, ${project.display.colorDepth}-bit.\n\nText layers request the nearest built-in Montserrat size; enable the corresponding LV_FONT_MONTSERRAT_* options in lv_conf.h. Disabled fonts fall back to the target default font.\n\nRuntime variable accessors use bool, int32_t, double, or const char * according to the declared type. Text and enum setters copy at most 255 UTF-8 bytes and return false for values that do not fit; enum setters also reject undeclared options. Numeric setters clamp values to their declared minimum and maximum; float setters ignore non-finite values. Call visualvgl_dispatch_hardware_event(name) to deliver a named input event to the active screen. Call setters and event dispatch on the LVGL thread, or use your application’s LVGL locking mechanism. Implement the declared visualvgl_invoke_callback, visualvgl_play_sound, visualvgl_gpio_write, and visualvgl_emit_hardware_event hooks for target hardware. Unsupported features are listed as export warnings.\n`;
  return {
    files: {
      'visualvgl_ui.c': c.join('\n'),
      'visualvgl_ui.h': header.join('\n'),
      'visualvgl_integration.c': integration.join('\n'),
      'README.md': readme,
    },
    warnings: [...new Set(warnings)],
  };
}

function compileFlow(
  flow: Interaction,
  project: Project,
  screens: Map<string, string>,
  warnings: string[],
  visibilityTargets: Map<string, string>,
): string[] {
  const output: string[] = [];
  for (const condition of flow.conditions) {
    const variable = project.variables.find((item) => item.name === condition.variable);
    if (!variable) throw new Error(`Missing variable ${condition.variable}.`);
    if (textVariable(variable)) {
      if (typeof condition.value !== 'string' || !['eq', 'neq'].includes(condition.operator))
        throw new Error(`Unsupported text condition on ${condition.variable}.`);
      output.push(
        `if (!(strcmp(visualvgl_get_${id(condition.variable)}(), ${cString(condition.value)}) ${condition.operator === 'eq' ? '==' : '!='} 0)) return;`,
      );
    } else if (typeof condition.value === 'string')
      throw new Error(`Unsupported numeric condition on ${condition.variable}.`);
    else
      output.push(
        `if (!(visualvgl_get_${id(condition.variable)}() ${operatorFor[condition.operator]} ${numeric(condition.value)})) return;`,
      );
  }
  for (const action of flow.actions) {
    if (action.type === 'navigate') {
      const screen = screens.get(action.screenId);
      if (screen) output.push(`lv_screen_load(screen_${screen});`);
      else warnings.push(`Interaction ${flow.id} targets a missing screen.`);
    } else if (action.type === 'setVariable') {
      const variable = project.variables.find((item) => item.name === action.variable);
      if (
        variable &&
        ((textVariable(variable) && typeof action.value === 'string') ||
          (!textVariable(variable) && typeof action.value !== 'string'))
      )
        output.push(
          `visualvgl_set_${id(action.variable)}(${typeof action.value === 'string' ? cString(action.value) : numeric(action.value)});`,
        );
      else
        warnings.push(
          `Set-variable action on ${action.variable} requires a declared numeric or boolean variable.`,
        );
    } else if (action.type === 'toggleVariable') {
      const variable = project.variables.find((item) => item.name === action.variable);
      if (variable?.type === 'boolean')
        output.push(
          `visualvgl_set_${id(action.variable)}(visualvgl_get_${id(action.variable)}() == 0.0 ? 1.0 : 0.0);`,
        );
      else
        warnings.push(`Toggle action on ${action.variable} requires a declared boolean variable.`);
    } else if (action.type === 'callback')
      output.push(`visualvgl_invoke_callback(${cString(action.name)});`);
    else if (action.type === 'playSound') {
      warnings.push(
        `Sound action ${action.assetId} requires a target audio implementation of visualvgl_play_sound; LVGL does not provide audio playback.`,
      );
      output.push(`visualvgl_play_sound(${cString(action.assetId)});`);
    } else if (action.type === 'gpio') {
      warnings.push(
        `GPIO action on pin ${action.pin} requires a target implementation of visualvgl_gpio_write and a valid board-specific pin assignment.`,
      );
      output.push(`visualvgl_gpio_write(${action.pin}u, ${action.value ? 'true' : 'false'});`);
    } else if (action.type === 'hardwareEvent') {
      warnings.push(
        `Hardware event action ${action.name} requires a target implementation of visualvgl_emit_hardware_event.`,
      );
      output.push(`visualvgl_emit_hardware_event(${cString(action.name)});`);
    } else if (action.type === 'setVisibility') {
      const ref = visibilityTargets.get(action.elementId);
      if (ref)
        output.push(
          `if (${ref}) VISUALVGL_SET_HIDDEN(${ref}, ${action.visible ? 'false' : 'true'});`,
        );
    }
  }
  return output;
}
