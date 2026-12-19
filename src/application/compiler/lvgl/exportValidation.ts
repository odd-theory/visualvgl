import { isDeviceScreen, type Project } from '../../project/schema';
import { resolveComponentElement } from '../../features/components/componentLibrary';

export type ExportDiagnostic = {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  screenId?: string;
  elementId?: string;
};

/** Checks behavior that cannot be safely approximated by the current compiler. */
export function validateExport(project: Project): ExportDiagnostic[] {
  const diagnostics: ExportDiagnostic[] = [];
  const report = (code: string, message: string, screenId?: string, elementId?: string) =>
    diagnostics.push({ severity: 'error', code, message, screenId, elementId });
  const screens = new Set(project.screens.filter(isDeviceScreen).map((screen) => screen.id));
  const variables = new Map(
    project.variables
      .filter((variable) => variable.category !== 'token')
      .map((variable) => [variable.name, variable]),
  );
  const validText = (value: string) =>
    !value.includes('\0') && new TextEncoder().encode(value).length <= 255;
  for (const variable of variables.values()) {
    if (
      (variable.type === 'integer' || variable.type === 'float') &&
      ((variable.min !== undefined && !Number.isFinite(variable.min)) ||
        (variable.max !== undefined && !Number.isFinite(variable.max)) ||
        (variable.min !== undefined && variable.max !== undefined && variable.min > variable.max) ||
        (variable.type === 'integer' &&
          [variable.min, variable.max].some(
            (bound) =>
              bound !== undefined &&
              (!Number.isInteger(bound) || bound < -2147483648 || bound > 2147483647),
          )))
    )
      report('invalid-range', `Variable ${variable.name} has an invalid numeric range.`);
    if (
      typeof variable.value === 'number' &&
      ((variable.min !== undefined && variable.value < variable.min) ||
        (variable.max !== undefined && variable.value > variable.max))
    )
      report('invalid-range', `Default value of ${variable.name} is outside its declared range.`);
    const value = variable.value;
    if (
      (variable.type === 'boolean' && typeof value !== 'boolean') ||
      ((variable.type === 'integer' || variable.type === 'float') &&
        (typeof value !== 'number' || !Number.isFinite(value))) ||
      (['string', 'enum'].includes(variable.type) && typeof value !== 'string')
    )
      report(
        'invalid-variable',
        `Variable ${variable.name} has a value that does not match its type.`,
      );
    else if (
      variable.type === 'integer' &&
      typeof value === 'number' &&
      (!Number.isInteger(value) || value < -2147483648 || value > 2147483647)
    )
      report(
        'invalid-variable',
        `Integer variable ${variable.name} must fit in a signed 32-bit integer.`,
      );
    else if (typeof value === 'string' && !validText(value))
      report(
        'invalid-variable',
        `Variable ${variable.name} must contain at most 255 UTF-8 bytes and no null character.`,
      );
    else if (
      variable.type === 'enum' &&
      (!variable.options?.length || !variable.options.includes(String(value)))
    )
      report(
        'invalid-variable',
        `Enum variable ${variable.name} must have options and a default value among them.`,
      );
    else if (variable.type === 'enum' && variable.options?.some((option) => !validText(option)))
      report(
        'invalid-variable',
        `Enum options for ${variable.name} must contain at most 255 UTF-8 bytes and no null character.`,
      );
  }
  if (project.startScreenId && !screens.has(project.startScreenId))
    report('missing-start-screen', 'The starting screen no longer exists.');
  if (!screens.size) report('missing-screen', 'Create at least one device screen.');
  for (const screen of project.screens.filter(isDeviceScreen)) {
    for (const original of screen.elements.filter((item) => !item.designOnly)) {
      const element = resolveComponentElement(project, original);
      const fail = (code: string, message: string) =>
        report(code, `${screen.name} / ${element.name}: ${message}`, screen.id, element.id);
      if (
        original.componentId &&
        !project.components.some((component) => component.id === original.componentId)
      )
        fail('missing-component', `Component definition ${original.componentId} does not exist.`);
      if (
        element.type === 'button' &&
        element.action &&
        project.screens.some((page) => page.name === element.action && !isDeviceScreen(page))
      )
        fail(
          'missing-target',
          `Navigation target ${element.action} is an editor page, not a device screen.`,
        );
      if (element.w <= 0 || element.h <= 0)
        fail('invalid-size', 'Width and height must be positive.');
      if (element.type === 'carousel') {
        const spacing = element.carouselItemSpacing ?? 38;
        const count = element.carouselItems?.length || 5;
        if (
          !Number.isFinite(spacing) ||
          spacing <= 0 ||
          spacing > 32767 ||
          Math.round(spacing) * Math.max(1, count - 1) > 2147483647
        )
          fail('invalid-wheel-spacing', 'Wheel spacing is too large for LVGL coordinates.');
        if (element.carouselItems?.some((item) => item.includes('\0')))
          fail('invalid-wheel-item', 'Wheel items cannot contain null characters.');
      }
      if (element.type === 'arc') {
        const min = element.arcRangeMin ?? 0;
        const max = element.arcRangeMax ?? 100;
        if (
          !Number.isInteger(min) ||
          !Number.isInteger(max) ||
          min < -2147483648 ||
          max > 2147483647 ||
          min >= max ||
          max - min > 2147483647
        )
          fail(
            'invalid-arc-range',
            'Arc range endpoints must be increasing whole numbers within signed 32-bit limits, with a span no greater than 2147483647.',
          );
      }
      if (element.fillVariable) {
        const token = project.variables.find((item) => item.name === element.fillVariable);
        if (
          !token ||
          token.category !== 'token' ||
          token.tokenType !== 'color' ||
          typeof token.value !== 'string'
        )
          fail(
            'missing-token',
            `Color token ${element.fillVariable} does not exist or is not a color.`,
          );
      }
      if (element.bindingMap) {
        const map = element.bindingMap,
          variable = element.variable ? variables.get(element.variable) : undefined;
        if (
          !['arc', 'text', 'line'].includes(element.type) ||
          !variable ||
          !['integer', 'float'].includes(variable.type)
        )
          fail(
            'unsupported-mapping',
            'Numeric mapping requires an arc, line, or text bound to a numeric variable.',
          );
        else if (
          ![map.inputMin, map.inputMax, map.outputMin, map.outputMax].every(Number.isFinite) ||
          map.inputMin === map.inputMax ||
          (element.type === 'arc' && map.outputMin === map.outputMax)
        )
          fail('invalid-mapping', 'Mapping ranges must have distinct endpoints.');
      }
      if (element.valueThreshold) {
        const variable = element.variable ? variables.get(element.variable) : undefined;
        if (
          !['arc', 'text', 'line'].includes(element.type) ||
          !variable ||
          !['integer', 'float'].includes(variable.type)
        )
          fail(
            'unsupported-threshold',
            'A color threshold requires an arc, line, or text bound to a numeric variable.',
          );
      }
      if (element.numberFormat) {
        const variable = element.variable ? variables.get(element.variable) : undefined;
        if (
          !['arc', 'text'].includes(element.type) ||
          !variable ||
          !['integer', 'float'].includes(variable.type)
        )
          fail(
            'unsupported-format',
            'Number formatting requires an arc or text bound to a numeric variable.',
          );
      }
      if (element.type === 'line' && element.variable && element.rotation !== 0)
        fail(
          'unsupported-needle-rotation',
          'Set the line rotation to 0° before using a variable-driven needle; apply the desired angle through its mapping.',
        );
      if (element.variable && !variables.has(element.variable))
        fail('missing-binding', `Variable ${element.variable} does not exist.`);
      if (element.variable && variables.has(element.variable)) {
        const variable = variables.get(element.variable)!;
        const allowed =
          element.type === 'switch'
            ? ['boolean']
            : element.type === 'carousel'
              ? ['integer']
              : element.type === 'arc' || element.type === 'slider' || element.type === 'line'
                ? ['integer', 'float']
                : element.type === 'text'
                  ? ['integer', 'float', 'boolean', 'string', 'enum']
                  : [];
        if (!allowed.includes(variable.type))
          fail('unsupported-binding', `${element.type} cannot export a ${variable.type} binding.`);
        if (
          element.type === 'slider' &&
          ((variable.min ?? 0) < -2147483648 ||
            (variable.max ?? 100) > 2147483647 ||
            (variable.min ?? 0) >= (variable.max ?? 100))
        )
          fail('invalid-range', 'Slider bounds must be an increasing 32-bit numeric range.');
      }
      for (const flow of element.interactions || []) {
        if (
          ![
            'tap',
            'press',
            'release',
            'longPress',
            'swipe',
            'valueChanged',
            'focus',
            'screenLoaded',
            'timer',
            'hardwareEvent',
          ].includes(flow.trigger)
        )
          fail('unsupported-trigger', `Trigger ${flow.trigger} cannot be exported.`);
        if (flow.trigger === 'hardwareEvent' && !validText(flow.eventName ?? 'button_a'))
          fail(
            'invalid-event-name',
            'Hardware event names must contain no null character and at most 255 UTF-8 bytes.',
          );
        if (
          flow.trigger === 'hardwareEvent' &&
          project.display.capabilities?.hardwareInput === false
        )
          fail(
            'unavailable-hardware',
            'Hardware input is disabled in the display profile. Enable it or remove this trigger.',
          );
        for (const condition of flow.conditions) {
          const variable = variables.get(condition.variable);
          if (
            !variable ||
            typeof condition.value !== typeof variable.value ||
            (['string', 'enum', 'boolean'].includes(variable.type) &&
              !['eq', 'neq'].includes(condition.operator)) ||
            (typeof condition.value === 'string' && !validText(condition.value))
          )
            fail('unsupported-condition', `Condition on ${condition.variable} cannot be exported.`);
        }
        for (const action of flow.actions) {
          if (action.type === 'playSound' && project.display.capabilities?.audio === false)
            fail(
              'unavailable-hardware',
              'Audio is disabled in the display profile. Enable it or remove this action.',
            );
          if (action.type === 'gpio' && project.display.capabilities?.gpio === false)
            fail(
              'unavailable-hardware',
              'GPIO is disabled in the display profile. Enable it or remove this action.',
            );
          if (action.type === 'gpio' && action.pin > 4294967295)
            fail(
              'invalid-hardware-action',
              'GPIO pin numbers must fit in an unsigned 32-bit integer.',
            );
          if (
            (action.type === 'callback' && !validText(action.name)) ||
            (action.type === 'playSound' && !validText(action.assetId)) ||
            (action.type === 'hardwareEvent' && !validText(action.name))
          )
            fail(
              'invalid-hardware-action',
              'Hardware and callback names must contain no null character and at most 255 UTF-8 bytes.',
            );
          if (action.type === 'navigate' && !screens.has(action.screenId))
            fail('missing-target', 'Navigation target does not exist.');
          if (action.type === 'setVisibility') {
            const target = screen.elements.find(
              (item) => item.id === action.elementId && !item.designOnly,
            );
            if (!target) fail('missing-target', 'Visibility target does not exist.');
            else if (
              (target.type === 'path' && (!target.pathNodes || target.pathNodes.length < 2)) ||
              (target.type === 'polygon' &&
                (!target.polygonPoints || target.polygonPoints.length < 3))
            )
              fail('unsupported-visibility', 'Visibility target has no exportable geometry.');
          }
          if (action.type === 'setVariable') {
            const variable = variables.get(action.variable);
            if (
              !variable ||
              typeof action.value !== typeof variable.value ||
              (typeof action.value === 'string' && !validText(action.value)) ||
              (variable.type === 'enum' && !variable.options?.includes(String(action.value))) ||
              (variable.type === 'integer' &&
                typeof action.value === 'number' &&
                (!Number.isInteger(action.value) ||
                  action.value < -2147483648 ||
                  action.value > 2147483647))
            )
              fail(
                'unsupported-action',
                `Set-variable action on ${action.variable} cannot be exported.`,
              );
          }
          if (
            action.type === 'toggleVariable' &&
            variables.get(action.variable)?.type !== 'boolean'
          )
            fail(
              'unsupported-action',
              `Toggle action requires a boolean variable: ${action.variable}.`,
            );
        }
      }
    }
  }
  return diagnostics;
}
