import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { applyBooleanOperation } from '../../../../src/application/features/canvas/booleanOperations';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';

describe('vector boolean operations', () => {
  const setup = () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    project.screens[0].elements = [
      { ...base, id: 'a', name: 'A', type: 'rect', x: 0, y: 0, w: 100, h: 100, radius: 0 },
      { ...base, id: 'b', name: 'B', type: 'rect', x: 50, y: 0, w: 100, h: 100, radius: 0 },
    ];
    return project;
  };
  it('intersects shapes into an editable exportable polygon', () => {
    const project = setup(),
      result = applyBooleanOperation(project, 'screen-1', ['a', 'b'], 'intersect', () => 'result');
    expect(result.elements).toHaveLength(1);
    expect(result.elements[0]).toMatchObject({ type: 'polygon', x: 50, y: 0, w: 50, h: 100 });
    project.screens[0].elements = result.elements;
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('lv_draw_triangle');
  });
  it('unions and subtracts with deterministic bounds', () => {
    const project = setup();
    expect(
      applyBooleanOperation(project, 'screen-1', ['a', 'b'], 'union', () => 'result').elements[0].w,
    ).toBe(150);
    expect(
      applyBooleanOperation(project, 'screen-1', ['a', 'b'], 'subtract', () => 'result').elements[0]
        .w,
    ).toBe(50);
  });
  it('decomposes holes into editable fills with boundary-only outlines', () => {
    const project = setup();
    project.screens[0].elements[0].stroke = '#ffffff';
    project.screens[0].elements[1] = {
      ...project.screens[0].elements[1],
      x: 20,
      y: 20,
      w: 20,
      h: 20,
    };
    let id = 0;
    const result = applyBooleanOperation(
      project,
      'screen-1',
      ['a', 'b'],
      'subtract',
      () => `result-${++id}`,
    );
    const group = result.elements[0];
    const fills = result.elements.filter((item) => item.name.startsWith('Fill '));
    const outlines = result.elements.filter((item) => item.name.startsWith('Outline '));
    expect(group.type).toBe('group');
    expect(fills.length).toBeGreaterThan(1);
    expect(outlines).toHaveLength(2);
    expect(fills.every((item) => item.stroke === '#00000000' && item.parentId === group.id)).toBe(
      true,
    );
    const area = fills.reduce((sum, item) => {
      const points = item.polygonPoints!;
      return (
        sum +
        Math.abs(
          points.reduce((total, point, index) => {
            const next = points[(index + 1) % points.length];
            return total + point.x * next.y - next.x * point.y;
          }, 0),
        ) /
          2
      );
    }, 0);
    expect(area).toBeCloseTo(9600);
    project.screens[0].elements = result.elements;
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('lv_draw_triangle');
  });
  it('refuses dangling interaction references', () => {
    const project = setup();
    const ref = {
      ...project.screens[0].elements[0],
      id: 'ref',
      interactions: [
        {
          id: 'flow',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'setVisibility' as const, elementId: 'a', visible: false }],
        },
      ],
    };
    project.screens[0].elements.push(ref);
    expect(() =>
      applyBooleanOperation(project, 'screen-1', ['a', 'b'], 'union', () => 'result'),
    ).toThrow('referenced');
  });
  it('preserves color-token fills while decomposing multiple holes', () => {
    const project = setup();
    const [outer, hole] = project.screens[0].elements;
    outer.fill = '#00000000';
    outer.fillVariable = 'surface';
    project.variables.push({
      name: 'surface',
      type: 'string',
      category: 'token',
      tokenType: 'color',
      value: '#ff0000',
    });
    Object.assign(hole, { x: 10, y: 10, w: 20, h: 20 });
    project.screens[0].elements.push({ ...hole, id: 'c', x: 60, y: 60 });
    let id = 0;
    const result = applyBooleanOperation(
      project,
      'screen-1',
      ['a', 'b', 'c'],
      'subtract',
      () => `part-${++id}`,
    );
    project.screens[0].elements = result.elements;
    const output = generateLvgl(project);
    expect(
      result.elements
        .filter((item) => item.name.startsWith('Fill '))
        .every((item) => item.fillVariable === 'surface'),
    ).toBe(true);
    expect(output.files['visualvgl_ui.c']).toContain(
      'VISUALVGL_TRIANGLE_COLOR(triangle, lv_color_hex(0xFF0000)',
    );
    expect(output.warnings.some((warning) => warning.includes('visible seams'))).toBe(true);
  });
});
