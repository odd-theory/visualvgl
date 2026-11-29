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
import {
  applyComponentVariant,
  saveComponentVariant,
} from '../../../../src/application/features/components/componentVariants';

describe('exposed component properties', () => {
  it('supports reusable wheel spacing, falloff, and colors through variants and LVGL export', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'wheel-component',
      name: 'Wheel',
      element: {
        ...base,
        id: 'wheel-root',
        type: 'carousel' as const,
        variable: undefined,
        carouselItems: ['One', 'Two', 'Three'],
      },
      properties: {},
    };
    project.components = [component];
    const [root] = instantiateComponent(component, 0, 0, () => 'wheel-instance', 'Wheel instance');
    project.screens[0].frameMode = 'implicit';
    project.screens[0].elements = [root];
    project = exposeComponentProperty(
      project,
      component.id,
      'Spacing',
      'wheel-root',
      'carouselItemSpacing',
    );
    project = exposeComponentProperty(
      project,
      component.id,
      'Scale',
      'wheel-root',
      'carouselScaleFalloff',
    );
    project = exposeComponentProperty(
      project,
      component.id,
      'Fade',
      'wheel-root',
      'carouselOpacityFalloff',
    );
    project = exposeComponentProperty(
      project,
      component.id,
      'Selected',
      'wheel-root',
      'carouselSelectedColor',
    );
    project = exposeComponentProperty(
      project,
      component.id,
      'Other',
      'wheel-root',
      'carouselTextColor',
    );
    expect(readComponentProperty(project, 'screen-1', root.id, 'Spacing')).toBe(38);
    project = setComponentProperty(project, 'screen-1', root.id, 'Spacing', 54);
    project = setComponentProperty(project, 'screen-1', root.id, 'Scale', 0.25);
    project = setComponentProperty(project, 'screen-1', root.id, 'Fade', 0.4);
    project = setComponentProperty(project, 'screen-1', root.id, 'Selected', '#123456');
    project = setComponentProperty(project, 'screen-1', root.id, 'Other', '#abcdef');
    project = saveComponentVariant(project, 'screen-1', root.id, 'Large', 'large');
    project = resetComponentProperty(project, 'screen-1', root.id, 'Spacing');
    project = applyComponentVariant(project, 'screen-1', root.id, 'large');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('distance * 54');
    expect(source).toContain('magnitude * 250');
    expect(source).toContain('magnitude * 400');
    expect(source).toContain('0x123456');
    expect(source).toContain('0xABCDEF');
    expect(() => setComponentProperty(project, 'screen-1', root.id, 'Fade', 1.1)).toThrow(
      'invalid',
    );
  });
  it('exposes state colors on button and switch instances with LVGL output', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const button = {
      id: 'button-component',
      name: 'Button',
      element: { ...base, id: 'button-root', type: 'button' as const, pressedFill: undefined },
      properties: {},
    };
    const toggle = {
      id: 'switch-component',
      name: 'Switch',
      element: {
        ...base,
        id: 'switch-root',
        type: 'switch' as const,
        onFill: undefined,
        knobFill: undefined,
        activeKnobFill: undefined,
      },
      properties: {},
    };
    project.components = [button, toggle];
    const [buttonInstance] = instantiateComponent(
      button,
      0,
      0,
      () => 'button-instance',
      'Button instance',
    );
    const [switchInstance] = instantiateComponent(
      toggle,
      100,
      0,
      () => 'switch-instance',
      'Switch instance',
    );
    project.screens[0].frameMode = 'implicit';
    project.screens[0].elements = [buttonInstance, switchInstance];
    project = exposeComponentProperty(project, button.id, 'Pressed', 'button-root', 'pressedFill');
    project = exposeComponentProperty(project, toggle.id, 'On', 'switch-root', 'onFill');
    project = exposeComponentProperty(project, toggle.id, 'Knob', 'switch-root', 'knobFill');
    project = exposeComponentProperty(
      project,
      toggle.id,
      'Active knob',
      'switch-root',
      'activeKnobFill',
    );
    expect(readComponentProperty(project, 'screen-1', buttonInstance.id, 'Pressed')).toBe(
      '#95ca4c',
    );
    project = setComponentProperty(project, 'screen-1', buttonInstance.id, 'Pressed', '#123456');
    project = setComponentProperty(project, 'screen-1', switchInstance.id, 'On', '#654321');
    project = setComponentProperty(project, 'screen-1', switchInstance.id, 'Knob', '#abcdef');
    project = setComponentProperty(
      project,
      'screen-1',
      switchInstance.id,
      'Active knob',
      '#fedcba',
    );
    project = saveComponentVariant(project, 'screen-1', switchInstance.id, 'Colors', 'colors');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    for (const value of ['0x123456', '0x654321', '0xABCDEF', '0xFEDCBA'])
      expect(source).toContain(value);
    project = resetComponentProperty(project, 'screen-1', switchInstance.id, 'On');
    expect(readComponentProperty(project, 'screen-1', switchInstance.id, 'On')).toBe('#b5ec64');
    project = applyComponentVariant(project, 'screen-1', switchInstance.id, 'colors');
    expect(readComponentProperty(project, 'screen-1', switchInstance.id, 'On')).toBe('#654321');
  });
  it('exposes arc geometry defaults and persists per-instance variants into LVGL', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'arc-component',
      name: 'Arc',
      element: {
        ...base,
        id: 'arc-root',
        type: 'arc' as const,
        arcStartAngle: undefined,
        arcEndAngle: undefined,
        arcLineWidth: undefined,
      },
      properties: {},
    };
    project.components = [component];
    const [root] = instantiateComponent(component, 0, 0, () => 'arc-instance', 'Arc instance');
    project.screens[0].frameMode = 'implicit';
    project.screens[0].elements = [root];
    project = exposeComponentProperty(project, component.id, 'Start', 'arc-root', 'arcStartAngle');
    project = exposeComponentProperty(project, component.id, 'End', 'arc-root', 'arcEndAngle');
    project = exposeComponentProperty(project, component.id, 'Width', 'arc-root', 'arcLineWidth');
    expect(readComponentProperty(project, 'screen-1', root.id, 'Start')).toBe(135);
    expect(readComponentProperty(project, 'screen-1', root.id, 'End')).toBe(45);
    expect(readComponentProperty(project, 'screen-1', root.id, 'Width')).toBe(12);
    project = setComponentProperty(project, 'screen-1', root.id, 'Start', 110);
    project = setComponentProperty(project, 'screen-1', root.id, 'Width', 18);
    project = saveComponentVariant(project, 'screen-1', root.id, 'Wide', 'wide');
    project = resetComponentProperty(project, 'screen-1', root.id, 'Width');
    expect(readComponentProperty(project, 'screen-1', root.id, 'Width')).toBe(12);
    project = applyComponentVariant(project, 'screen-1', root.id, 'wide');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_arc_set_bg_angles(arc_instance, 110, 45)');
    expect(source).toContain('lv_obj_set_style_arc_width(arc_instance, 18, LV_PART_MAIN)');
    expect(() => setComponentProperty(project, 'screen-1', root.id, 'End', 361)).toThrow('invalid');
  });
  it('supports font size and stroke width in overrides, variants, JSON, and LVGL output', () => {
    let project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'sizes',
      name: 'Sizes',
      element: { ...base, id: 'root', type: 'group' as const },
      elements: [
        { ...base, id: 'line', type: 'line' as const, parentId: 'root', strokeWidth: 2 },
        { ...base, id: 'label', type: 'text' as const, parentId: 'root', strokeWidth: 1 },
      ],
      properties: {},
    };
    project.components = [component];
    let id = 0;
    const layers = instantiateComponent(component, 0, 0, () => `part-${++id}`, 'Control');
    const root = layers[0];
    project.screens[0].elements = layers;
    project.screens[0].frameMode = 'implicit';
    project = exposeComponentProperty(project, 'sizes', 'Font', 'label', 'fontSize');
    project = exposeComponentProperty(project, 'sizes', 'Weight', 'line', 'strokeWidth');
    project = setComponentProperty(project, 'screen-1', root.id, 'Font', 28);
    project = setComponentProperty(project, 'screen-1', root.id, 'Weight', 7);
    project = saveComponentVariant(project, 'screen-1', root.id, 'Large', 'large');
    project = setComponentProperty(project, 'screen-1', root.id, 'Weight', 2);
    project = applyComponentVariant(project, 'screen-1', root.id, 'large');
    project = parseProject(JSON.parse(JSON.stringify(project)));
    expect(readComponentProperty(project, 'screen-1', root.id, 'Font')).toBe(28);
    expect(readComponentProperty(project, 'screen-1', root.id, 'Weight')).toBe(7);
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('LV_FONT_MONTSERRAT_28');
    expect(source).toMatch(/lv_obj_set_style_line_width\([^,]+, 7, LV_PART_MAIN\)/);
    expect(() => setComponentProperty(project, 'screen-1', root.id, 'Font', 0)).toThrow('invalid');
  });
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
