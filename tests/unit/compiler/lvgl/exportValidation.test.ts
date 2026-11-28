import { describe, it, expect } from 'vitest';
import { starterProject, parseProject } from '../../../../src/application/project/schema';
import { validateExport } from '../../../../src/application/compiler/lvgl/exportValidation';

describe('export preflight', () => {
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
  it('blocks group interactions that the LVGL generator cannot emit', () => {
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
    expect(validateExport(project)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          code: 'unsupported-group-interaction',
          elementId: element.id,
          severity: 'error',
        }),
      ]),
    );
  });
  it('blocks screen-loaded flows below hidden groups that cannot be emitted', () => {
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
    expect(validateExport(project)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'unsupported-lifecycle-parent', elementId: label.id }),
      ]),
    );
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
