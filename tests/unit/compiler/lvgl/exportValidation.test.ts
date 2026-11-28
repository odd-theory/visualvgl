import { describe, it, expect } from 'vitest';
import { starterProject, parseProject } from '../../../../src/application/project/schema';
import { validateExport } from '../../../../src/application/compiler/lvgl/exportValidation';

describe('export preflight', () => {
  it('rejects wheel options and spacing that cannot be safely represented in LVGL', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements.push({
      ...base,
      id: 'wheel',
      type: 'carousel',
      carouselItems: ['good', 'bad\0hidden'],
      carouselItemSpacing: 40000,
    });
    expect(validateExport(project).map((item) => item.code)).toEqual(
      expect.arrayContaining(['invalid-wheel-spacing', 'invalid-wheel-item']),
    );
  });
  it('blocks actions for explicitly unavailable capabilities while allowing unknown targets', () => {
    const project = structuredClone(starterProject);
    const button = project.screens[0].elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'audio',
        trigger: 'tap',
        conditions: [],
        actions: [
          { type: 'playSound', assetId: 'confirm' },
          { type: 'gpio', pin: 2, value: true },
        ],
      },
      { id: 'input', trigger: 'hardwareEvent', eventName: 'button_a', conditions: [], actions: [] },
    ];
    expect(validateExport(project).some((item) => item.code === 'unavailable-hardware')).toBe(
      false,
    );
    project.display.capabilities = { audio: false, gpio: false, hardwareInput: false };
    expect(parseProject(JSON.parse(JSON.stringify(project))).display.capabilities).toEqual(
      project.display.capabilities,
    );
    expect(
      validateExport(project).filter((item) => item.code === 'unavailable-hardware'),
    ).toHaveLength(3);
    project.display.capabilities = { audio: true, gpio: true, hardwareInput: true };
    expect(validateExport(project).some((item) => item.code === 'unavailable-hardware')).toBe(
      false,
    );
  });
  it('rejects hardware arguments that the integration interface cannot represent', () => {
    const project = structuredClone(starterProject);
    const button = project.screens[0].elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'hardware',
        trigger: 'tap',
        conditions: [],
        actions: [
          { type: 'gpio', pin: 4294967296, value: true },
          { type: 'playSound', assetId: 'tone\0hidden' },
        ],
      },
    ];
    expect(
      validateExport(project).filter((diagnostic) => diagnostic.code === 'invalid-hardware-action'),
    ).toHaveLength(2);
  });
  it('rejects arc ranges that LVGL cannot represent safely', () => {
    const project = structuredClone(starterProject);
    const arc = project.screens[0].elements.find((item) => item.type === 'arc')!;
    for (const [min, max] of [
      [0.5, 100],
      [10, 10],
      [-2147483648, 1],
      [0, 2147483648],
    ]) {
      arc.arcRangeMin = min;
      arc.arcRangeMax = max;
      expect(validateExport(project)).toContainEqual(
        expect.objectContaining({ code: 'invalid-arc-range', elementId: arc.id }),
      );
    }
    arc.arcRangeMin = -100;
    arc.arcRangeMax = 100;
    expect(validateExport(project).some((item) => item.code === 'invalid-arc-range')).toBe(false);
  });
  it('identifies missing bindings and unsupported triggers at the affected layer', () => {
    const project = structuredClone(starterProject),
      arc = project.screens[0].elements.find((item) => item.type === 'arc')!;
    arc.variable = 'missing';
    arc.interactions = [{ id: 'f', trigger: 'variableChanged', conditions: [], actions: [] }];
    const diagnostics = validateExport(project);
    expect(diagnostics.map((item) => item.code)).toEqual(
      expect.arrayContaining(['missing-binding', 'unsupported-trigger']),
    );
    expect(diagnostics.every((item) => item.elementId === arc.id)).toBe(true);
  });
  it('accepts interactions on exportable groups', () => {
    const project = structuredClone(starterProject),
      element = project.screens[0].elements[0];
    element.type = 'group';
    element.interactions = [
      {
        id: 'tap',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'callback', name: 'activate' }],
      },
    ];
    expect(validateExport(project)).toEqual([]);
  });
  it('accepts screen-loaded flows below hidden groups', () => {
    const project = structuredClone(starterProject),
      label = project.screens[0].elements[0];
    const parent = { ...label, id: 'hidden-group', type: 'group' as const, visible: false };
    label.parentId = parent.id;
    label.interactions = [
      {
        id: 'load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'callback', name: 'init' }],
      },
    ];
    project.screens[0].elements.push(parent);
    expect(validateExport(project)).toEqual([]);
  });
  it('preserves prototype positions through the project parser', () => {
    const project = structuredClone(starterProject);
    project.screens[0].prototypePosition = { x: 300, y: 250 };
    expect(parseProject(JSON.parse(JSON.stringify(project))).screens[0].prototypePosition).toEqual({
      x: 300,
      y: 250,
    });
  });
});
