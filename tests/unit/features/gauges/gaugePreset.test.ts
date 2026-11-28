import { describe, expect, it } from 'vitest';
import { createGaugeScale } from '../../../../src/application/features/gauges/gaugePreset';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import { starterProject } from '../../../../src/application/project/schema';

describe('editable gauge scale preset', () => {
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
