import { describe, expect, it } from 'vitest';
import { ProjectSchema, starterProject } from '../../../../src/application/project/schema';
import { instantiateComponent } from '../../../../src/application/features/components/componentLibrary';
import {
  exposeComponentProperty,
  readComponentProperty,
  setComponentProperty,
} from '../../../../src/application/features/components/componentProperties';
import {
  applyComponentVariant,
  removeComponentProperty,
  saveComponentVariant,
} from '../../../../src/application/features/components/componentVariants';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';

describe('component design variants', () => {
  function setup() {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'Control',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [{ ...base, id: 'label', parentId: 'root', text: 'Default' }],
      properties: {},
    };
    project.components = [component];
    let n = 0;
    const makeId = () => `instance-${++n}`;
    const a = instantiateComponent(component, 0, 0, makeId, 'A');
    const b = instantiateComponent(component, 200, 0, makeId, 'B');
    project.screens[0].elements = [...a, ...b];
    project = exposeComponentProperty(project, 'c', 'Caption', 'label', 'text');
    project = exposeComponentProperty(project, 'c', 'Shown', 'label', 'visible');
    return { project, a, b };
  }
  it('saves and applies exposed values to one instance and exports them', () => {
    const { project: initial, a, b } = setup();
    let project = initial;
    project = setComponentProperty(project, 'screen-1', a[0].id, 'Caption', 'Sport');
    project = setComponentProperty(project, 'screen-1', a[0].id, 'Shown', false);
    project = saveComponentVariant(project, 'screen-1', a[0].id, 'Sport', 'sport');
    project = setComponentProperty(project, 'screen-1', a[0].id, 'Caption', 'Other');
    project = setComponentProperty(project, 'screen-1', a[0].id, 'Shown', true);
    project = applyComponentVariant(project, 'screen-1', a[0].id, 'sport');
    expect(readComponentProperty(project, 'screen-1', a[0].id, 'Caption')).toBe('Sport');
    expect(readComponentProperty(project, 'screen-1', a[0].id, 'Shown')).toBe(false);
    expect(readComponentProperty(project, 'screen-1', b[0].id, 'Caption')).toBe('Default');
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('"Sport"');
    expect(
      ProjectSchema.parse(JSON.parse(JSON.stringify(project))).components[0].variants?.[0].name,
    ).toBe('Sport');
  });
  it('removes deleted property values from variants while retaining instance edits', () => {
    const { project: initial, a } = setup();
    let project = initial;
    project = setComponentProperty(project, 'screen-1', a[0].id, 'Caption', 'Custom');
    project = saveComponentVariant(project, 'screen-1', a[0].id, 'Custom', 'custom');
    project = removeComponentProperty(project, 'c', 'Caption');
    expect(project.components[0].variants?.[0].values).toEqual({ Shown: true });
    expect(project.screens[0].elements.find((item) => item.id === a[1].id)?.text).toBe('Custom');
    expect(ProjectSchema.safeParse(project).success).toBe(true);
  });
  it('rejects duplicate names and invalid snapshot values', () => {
    const { project: initial, a } = setup();
    let project = initial;
    project = saveComponentVariant(project, 'screen-1', a[0].id, 'Sport', 'one');
    expect(() => saveComponentVariant(project, 'screen-1', a[0].id, 'sport', 'two')).toThrow(
      'already exists',
    );
    project.components[0].variants![0].values.Shown = 'not a boolean';
    expect(ProjectSchema.safeParse(project).success).toBe(false);
    const before = structuredClone(project);
    expect(() => applyComponentVariant(project, 'screen-1', a[0].id, 'one')).toThrow('invalid');
    expect(project).toEqual(before);
  });
});
