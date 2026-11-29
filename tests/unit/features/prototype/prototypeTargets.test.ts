import { describe, expect, it } from 'vitest';
import { parseProject, starterProject } from '../../../../src/application/project/schema';
import { executeInteractions } from '../../../../src/application/features/simulation/interactionRuntime';
import { dispatchPreviewInteraction } from '../../../../src/application/features/simulation/previewDispatch';
import { useEditor } from '../../../../src/application/state/store';
import { generateLvgl } from '../../../../src/application/compiler/lvgl/exporter';
import {
  findPrototypeTarget,
  frameMembers,
  frameBehaviorMembers,
  lowerPrototypeProject,
  prototypeTargets,
} from '../../../../src/application/features/prototype/targets';

describe('prototype frame target model', () => {
  it('retains frame lifecycle behavior in preview and generated code', () => {
    const project = parseProject(structuredClone(starterProject));
    const page = project.screens[0];
    const frame = page.elements.find((item) => item.frameShape)!;
    frame.interactions = [
      {
        id: 'load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 23 }],
      },
    ];
    const target = prototypeTargets(project).find((item) => item.frameId === frame.id)!;
    expect(frameBehaviorMembers(project, target).map((item) => item.id)).toContain(frame.id);
    useEditor.getState().setProject(project);
    dispatchPreviewInteraction(project, page.id, frame.id, 'screenLoaded');
    expect(useEditor.getState().runtimeVariables.level).toBe(23);
    const lowered = lowerPrototypeProject(project);
    expect(lowered.screens[0].elements.find((item) => item.id === frame.id)?.interactions).toEqual(
      frame.interactions,
    );
    expect(lowered.screens[0].elements.some((item) => item.parentId === frame.id)).toBe(true);
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain('LV_EVENT_SCREEN_LOADED');
  });
  it('uses frame color tokens and reports unsupported frame gradients', () => {
    const project = parseProject(structuredClone(starterProject));
    const frame = project.screens[0].elements.find((item) => item.frameShape)!;
    project.variables.push({
      name: 'surface',
      type: 'string',
      category: 'token',
      tokenType: 'color',
      value: '#123456',
    });
    frame.fillVariable = 'surface';
    frame.fillGradient = {
      type: 'linear',
      stops: [
        { offset: 0, color: '#000000' },
        { offset: 1, color: '#ffffff' },
      ],
    };
    const result = generateLvgl(project);
    expect(result.files['visualvgl_ui.c']).toContain('lv_color_hex(0x123456)');
    expect(result.warnings.some((warning) => warning.includes('Frame gradient'))).toBe(true);
    frame.fillVariable = 'missing';
    expect(() => generateLvgl(project)).toThrow('color token missing is missing or invalid');
  });
  it('navigates and generates distinct screens for two frames on one page', () => {
    const project = parseProject(structuredClone(starterProject)),
      page = project.screens[0],
      first = page.elements.find((item) => item.frameShape)!,
      button = page.elements.find((item) => item.type === 'button')!;
    const second = { ...first, id: 'frame-two', name: 'Settings', x: 600 };
    page.elements.push(second);
    button.interactions = [
      {
        id: 'nav',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'navigate', screenId: page.id, frameId: second.id }],
      },
    ];
    const runtime = executeInteractions(project, page.id, button.id, 'tap');
    expect(runtime.navigateTo).toBe(page.id);
    expect(runtime.navigateFrameId).toBe(second.id);
    const lowered = lowerPrototypeProject(project);
    expect(lowered.screens).toHaveLength(2);
    const source = generateLvgl(project).files['visualvgl_ui.c'];
    expect(source).toContain('lv_screen_load(screen_home___settings___2)');
    expect(source.match(/lv_obj_create\(NULL\)/g)).toHaveLength(2);
  });
  it('lowers frame navigation inherited from a component instance', () => {
    const project = parseProject(structuredClone(starterProject)),
      page = project.screens[0],
      frame = page.elements.find((item) => item.frameShape)!,
      button = page.elements.find((item) => item.type === 'button')!;
    page.elements.push({ ...frame, id: 'frame-two', name: 'Settings', x: 600 });
    project.components.push({
      id: 'component',
      name: 'Navigation button',
      properties: {},
      element: {
        ...button,
        id: 'definition',
        parentId: undefined,
        interactions: [
          {
            id: 'nav',
            trigger: 'tap',
            conditions: [],
            actions: [{ type: 'navigate', screenId: page.id, frameId: 'frame-two' }],
          },
        ],
      },
    });
    button.componentId = 'component';
    button.interactions = undefined;
    const runtime = executeInteractions(project, page.id, button.id, 'tap');
    expect(runtime.navigateFrameId).toBe('frame-two');
    const lowered = lowerPrototypeProject(project),
      action = lowered.screens[0].elements.find((item) => item.id === button.id)?.interactions?.[0]
        .actions[0];
    expect(action).toMatchObject({ type: 'navigate', screenId: lowered.screens[1].id });
    expect(generateLvgl(project).files['visualvgl_ui.c']).toContain(
      'lv_screen_load(screen_home___settings___2)',
    );
  });
  it('keeps nested device screens independent and refuses unsupported frame sizes', () => {
    const project = parseProject(structuredClone(starterProject)),
      page = project.screens[0],
      first = page.elements.find((item) => item.frameShape)!;
    const nested = { ...first, id: 'nested', name: 'Nested', parentId: first.id };
    const child = {
      ...page.elements.find((item) => item.type === 'text')!,
      id: 'nested-child',
      parentId: nested.id,
    };
    page.elements.push(nested, child);
    const firstTarget = prototypeTargets(project).find((target) => target.frameId === first.id)!;
    expect(frameMembers(project, firstTarget).some((item) => item.id === child.id)).toBe(false);
    nested.w = 320;
    expect(() => lowerPrototypeProject(project)).toThrow('must match the project display size');
  });
  it('rejects deleted frame targets instead of navigating to a page', () => {
    const project = parseProject(structuredClone(starterProject)),
      page = project.screens[0],
      button = page.elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'missing',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'navigate', screenId: page.id, frameId: 'deleted' }],
      },
    ];
    expect(executeInteractions(project, page.id, button.id, 'tap').navigateTo).toBeNull();
    expect(() => generateLvgl(project)).toThrow('missing or ambiguous');
  });
  it('distinguishes screen frames from design frames on the same page', () => {
    const project = parseProject(structuredClone(starterProject)),
      page = project.screens[0],
      frame = page.elements.find((item) => item.frameShape)!;
    page.elements.push({ ...frame, id: 'design-frame', name: 'Notes', frameRole: 'design' });
    const targets = prototypeTargets(project);
    expect(targets).toHaveLength(1);
    expect(targets[0].frameId).toBe(frame.id);
    expect(findPrototypeTarget(project, page.id, frame.id)).toBeDefined();
    expect(findPrototypeTarget(project, page.id, 'design-frame')).toBeUndefined();
    expect(frameMembers(project, targets[0]).some((item) => item.id === 'el-title')).toBe(true);
  });
});
