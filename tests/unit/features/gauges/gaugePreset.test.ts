import { describe, expect, it } from 'vitest';
import { createGaugeScale } from '../../../../src/application/features/gauges/gaugePreset';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import { starterProject } from '../../../../src/application/project/schema';

describe('editable gauge scale preset', () => {
  it('creates a bound editable needle that maps the scale and warning zone', () => {
    let n = 0;
    const layers = createGaugeScale(
      {
        x: 20,
        y: 30,
        size: 240,
        min: 0,
        max: 100,
        divisions: 4,
        startAngle: 135,
        endAngle: 405,
        tickColor: '#ffffff',
        labelColor: '#ffffff',
        warningZone: { start: 80, end: 100, color: '#ff0000' },
        needle: { variable: 'level', color: '#ffffff', useWarningZone: true },
      },
      () => `layer-${++n}`,
    );
    const needle = layers.find((item) => item.name === 'Needle')!;
    expect(needle).toMatchObject({
      type: 'line',
      parentId: layers[0].id,
      variable: 'level',
      x: 140,
      y: 150,
      rotation: 0,
      bindingMap: { inputMin: 0, inputMax: 100, outputMin: 135, outputMax: 405, clamp: true },
      valueThreshold: { at: 80, color: '#ff0000' },
    });
    const project = structuredClone(starterProject);
    project.screens[0].elements = layers;
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_obj_set_style_transform_rotation');
    expect(source).toContain('lv_obj_set_style_line_color(binding_screen_1_');
  });
  it('builds a grouped scale with individual editable ticks and labels that exports', () => {
    let next = 0;
    const layers = createGaugeScale(
      {
        x: 30,
        y: 40,
        size: 240,
        min: 0,
        max: 100,
        divisions: 4,
        startAngle: 135,
        endAngle: 405,
        tickColor: '#ffffff',
        labelColor: '#ffffff',
      },
      () => `layer-${++next}`,
    );
    expect(layers).toHaveLength(11);
    expect(layers.slice(1).every((layer) => layer.parentId === layers[0].id)).toBe(true);
    expect(layers.filter((layer) => layer.type === 'text').map((layer) => layer.text)).toEqual([
      '0',
      '25',
      '50',
      '75',
      '100',
    ]);
    const project = structuredClone(starterProject);
    project.screens[0].elements = layers;
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_line_create');
    expect(source).toContain('"100"');
  });
  it('creates independently editable minor ticks and a unit label', () => {
    let n = 0;
    const layers = createGaugeScale(
      {
        x: 0,
        y: 0,
        size: 240,
        min: 0,
        max: 100,
        divisions: 4,
        minorTicks: 2,
        startAngle: 135,
        endAngle: 405,
        tickColor: '#ffffff',
        labelColor: '#ffffff',
        unit: 'km/h',
      },
      () => `id-${++n}`,
    );
    expect(layers.filter((item) => item.name.startsWith('Minor tick'))).toHaveLength(8);
    expect(layers.find((item) => item.name === 'Unit')).toMatchObject({
      type: 'text',
      text: 'km/h',
    });
  });
  it('creates an editable warning zone with the requested threshold geometry', () => {
    let n = 0;
    const options = {
      x: 0,
      y: 0,
      size: 240,
      min: 0,
      max: 100,
      divisions: 10,
      startAngle: 135,
      endAngle: 405,
      tickColor: '#ffffff',
      labelColor: '#ffffff',
      warningZone: { start: 80, end: 100, color: '#ff0000' },
    };
    const zone = createGaugeScale(options, () => `id-${++n}`).find(
      (item) => item.name === 'Warning zone',
    );
    expect(zone).toMatchObject({
      type: 'arc',
      arcStartAngle: 351,
      arcEndAngle: 45,
      stroke: '#ff0000',
    });
    expect(() =>
      createGaugeScale(
        { ...options, warningZone: { ...options.warningZone, start: 110 } },
        () => 'id',
      ),
    ).toThrow('Warning zone');
  });
  it('rejects invalid or excessive scale geometry', () => {
    expect(() =>
      createGaugeScale(
        {
          x: 0,
          y: 0,
          size: 240,
          min: 0,
          max: 1,
          divisions: 0,
          startAngle: 0,
          endAngle: 360,
          tickColor: '#ffffff',
          labelColor: '#ffffff',
        },
        () => '',
      ),
    ).toThrow();
  });
});
