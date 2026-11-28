import { describe, expect, it } from 'vitest';
import { parseProject, starterProject } from '../../../../src/application/project/schema';
import {
  instantiateComponent,
  updateComponentFromInstance,
} from '../../../../src/application/features/components/componentLibrary';
import {
  exposeComponentProperty,
  readComponentProperty,
  resetComponentProperty,
  setComponentProperty,
} from '../../../../src/application/features/components/componentProperties';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';

describe('exposed component properties', () => {
  it('exposes a child label and preserves an instance override during definition updates', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'Control',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [{ ...base, id: 'label', parentId: 'root', text: 'Original' }],
      properties: {},
    };
    project.components = [component];
    let id = 0;
    const makeId = () => `instance-${++id}`;
    const source = instantiateComponent(component, 0, 0, makeId, 'Source');
    const peer = instantiateComponent(component, 200, 0, makeId, 'Peer');
    const inherited = instantiateComponent(component, 300, 0, makeId, 'Inherited');
    project.screens[0].elements = [...source, ...peer, ...inherited];
    project = exposeComponentProperty(project, 'c', 'Caption', 'label', 'text');
    project = setComponentProperty(project, 'screen-1', peer[0].id, 'Caption', 'Custom');
    expect(readComponentProperty(project, 'screen-1', peer[0].id, 'Caption')).toBe('Custom');
    const sourceChild = project.screens[0].elements.find((item) => item.id === source[1].id)!;
    sourceChild.text = 'New default';
    project = updateComponentFromInstance(project, 'screen-1', source[0].id, makeId);
    expect(project.components[0].properties.Caption.default).toBe('New default');
    expect(readComponentProperty(project, 'screen-1', peer[0].id, 'Caption')).toBe('Custom');
    expect(readComponentProperty(project, 'screen-1', inherited[0].id, 'Caption')).toBe(
      'New default',
    );
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('"Custom"');
    expect(
      parseProject(JSON.parse(JSON.stringify(project))).components[0].properties.Caption.target,
    ).toEqual({ elementId: 'label', field: 'text' });
    project = resetComponentProperty(project, 'screen-1', peer[0].id, 'Caption');
    expect(readComponentProperty(project, 'screen-1', peer[0].id, 'Caption')).toBe('New default');
    project.screens[0].elements.find((item) => item.id === source[1].id)!.text = 'Latest';
    project = updateComponentFromInstance(project, 'screen-1', source[0].id, makeId);
    expect(readComponentProperty(project, 'screen-1', peer[0].id, 'Caption')).toBe('Latest');
  });
  it('stores root fill overrides independently of inherited tokens and survives JSON', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', fillVariable: 'accent' },
      properties: {},
    };
    project.variables.push({
      name: 'accent',
      type: 'string',
      category: 'token',
      tokenType: 'color',
      value: '#112233',
    });
    project.components = [component];
    const [root] = instantiateComponent(component, 150, 150, () => 'instance', 'Instance');
    project.screens[0].elements = [root];
    project = exposeComponentProperty(project, 'c', 'Color', 'root', 'fill');
    expect(readComponentProperty(project, 'screen-1', root.id, 'Color')).toBe('#112233');
    project = setComponentProperty(project, 'screen-1', root.id, 'Color', '#abcdef');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    expect(readComponentProperty(project, 'screen-1', root.id, 'Color')).toBe('#abcdef');
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('0xABCDEF');
    project = resetComponentProperty(project, 'screen-1', root.id, 'Color');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    expect(readComponentProperty(project, 'screen-1', root.id, 'Color')).toBe('#112233');
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('0x112233');
  });
  it('rejects missing or incompatible targets and protects exposed targets during updates', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'c',
      name: 'C',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [{ ...base, id: 'child', parentId: 'root' }],
      properties: {},
    };
    project.components = [component];
    expect(() => exposeComponentProperty(project, 'c', 'Text', 'root', 'text')).toThrow(
      'label or button',
    );
    expect(() =>
      exposeComponentProperty(
        {
          ...project,
          components: [
            {
              ...component,
              element: {
                ...component.element,
                fillGradient: {
                  type: 'linear',
                  stops: [
                    { offset: 0, color: '#000000' },
                    { offset: 1, color: '#ffffff' },
                  ],
                },
              },
            },
          ],
        },
        'c',
        'Color',
        'root',
        'fill',
      ),
    ).toThrow('gradient');
    project = exposeComponentProperty(project, 'c', 'Caption', 'child', 'text');
    let id = 0;
    const makeId = () => `instance-${++id}`;
    const instance = instantiateComponent(project.components[0], 0, 0, makeId, 'Source');
    project.screens[0].elements = [instance[0]];
    expect(() => updateComponentFromInstance(project, 'screen-1', instance[0].id, makeId)).toThrow(
      'Remove the exposed property Caption',
    );
  });
});
