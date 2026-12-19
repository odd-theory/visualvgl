import { describe, expect, it } from 'vitest';
import {
  mapNumeric,
  formatNumeric,
} from '../../../../src/application/features/simulation/numericBinding';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import { starterProject } from '../../../../src/application/project/schema';
describe('numeric bindings', () => {
  it('maps, clamps and reverses numeric ranges and formats units', () => {
    const map = { inputMin: 0, inputMax: 100, outputMin: 8000, outputMax: 0, clamp: true };
    expect(mapNumeric(25, map)).toBe(6000);
    expect(mapNumeric(120, map)).toBe(0);
    expect(mapNumeric(120, { ...map, clamp: false })).toBe(-1600);
    expect(formatNumeric(12.345, { decimals: 2, prefix: '', suffix: ' km/h' })).toBe('12.35 km/h');
  });
  it('emits mapped values, inverse arc input, and formatted labels deterministically', () => {
    const project = structuredClone(starterProject),
      arc = project.screens[0].elements.find((item) => item.type === 'arc')!,
      label = project.screens[0].elements.find((item) => item.type === 'text')!;
    arc.bindingMap = { inputMin: 0, inputMax: 100, outputMin: 0, outputMax: 8000, clamp: true };
    arc.arcRangeMax = 8000;
    label.variable = 'level';
    label.bindingMap = { ...arc.bindingMap };
    label.numberFormat = { decimals: 1, prefix: '', suffix: ' rpm' };
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('visualvgl_map((double)(value), 0.0, 100.0, 0.0, 8000.0, true)');
    expect(source).toContain(
      'visualvgl_map((double)(lv_arc_get_value(lv_event_get_target(e))), 0.0, 8000.0, 0.0, 100.0, true)',
    );
    expect(source).toContain('visualvgl_format_number(');
    expect(source).toContain('" rpm"');
    expect(source).toBe(generateLvgl(project).files['visualvgl_ui.c']);
    arc.bindingMap.inputMin = 100;
    expect(() => generateLvgl(project)).toThrow('distinct endpoints');
  });
});
