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
  it('refuses holes and dangling interaction references', () => {
    const project = setup();
    project.screens[0].elements[1] = {
      ...project.screens[0].elements[1],
      x: 20,
      y: 20,
      w: 20,
      h: 20,
    };
    expect(() =>
      applyBooleanOperation(project, 'screen-1', ['a', 'b'], 'subtract', () => 'result'),
    ).toThrow('holes');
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
});
