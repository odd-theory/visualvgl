import { describe, expect, it } from 'vitest';
import {
  executeInteractions,
  projectRuntimeState,
} from '../../../../src/application/features/simulation/interactionRuntime';
import { starterProject } from '../../../../src/application/project/schema';
import { instantiateComponent } from '../../../../src/application/features/components/componentLibrary';
import { swipeDirectionFromDelta } from '../../../../src/application/features/simulation/gestures';

describe('typed interaction runtime', () => {
  it('executes a wheel item action only when its bound selection matches', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.variables.push({ name: 'choice', type: 'integer', value: 1, min: 0, max: 2 });
    const wheel = {
      ...base,
      id: 'wheel',
      type: 'carousel' as const,
      variable: 'choice',
      interactions: [
        {
          id: 'open',
          trigger: 'tap' as const,
          conditions: [{ variable: 'choice', operator: 'eq' as const, value: 2 }],
          actions: [{ type: 'setVariable' as const, variable: 'level', value: 42 }],
        },
      ],
    };
    project.screens[0].elements.push(wheel);
    expect(
      executeInteractions(project, 'screen-1', 'wheel', 'tap').project.variables.find(
        (item) => item.name === 'level',
      )!.value,
    ).toBe(68);
    const selected = projectRuntimeState(project, { choice: 2 }, {});
    expect(
      executeInteractions(selected, 'screen-1', 'wheel', 'tap').project.variables.find(
        (item) => item.name === 'level',
      )!.value,
    ).toBe(42);
  });
  it('dispatches only matching directional and any-direction swipe flows', () => {
    const project = structuredClone(starterProject);
    const button = project.screens[0].elements.find((item) => item.type === 'button')!;
    button.interactions = [
      {
        id: 'left',
        trigger: 'swipe',
        swipeDirection: 'left',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 20 }],
      },
      {
        id: 'right',
        trigger: 'swipe',
        swipeDirection: 'right',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 80 }],
      },
    ];
    expect(
      executeInteractions(project, 'screen-1', button.id, 'swipe', undefined, 'left').project
        .variables[0].value,
    ).toBe(20);
    expect(
      executeInteractions(project, 'screen-1', button.id, 'swipe', undefined, 'right').project
        .variables[0].value,
    ).toBe(80);
    expect(
      executeInteractions(project, 'screen-1', button.id, 'swipe', undefined, 'up').project
        .variables[0].value,
    ).toBe(project.variables[0].value);
    expect(swipeDirectionFromDelta(-100, 20)).toBe('left');
    expect(swipeDirectionFromDelta(10, -10)).toBe('up');
  });
  it('executes component interactions against each instance’s own layers', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const root = {
      ...base,
      id: 'root',
      type: 'group' as const,
      interactions: [
        {
          id: 'tap',
          trigger: 'tap' as const,
          conditions: [],
          actions: [{ type: 'setVisibility' as const, elementId: 'child', visible: false }],
        },
      ],
    };
    const component = {
      id: 'component',
      name: 'Example',
      element: root,
      elements: [{ ...base, id: 'child', parentId: 'root' }],
      properties: {},
    };
    project.components = [component];
    let index = 0;
    const first = instantiateComponent(component, 0, 0, () => `id-${++index}`, 'First'),
      second = instantiateComponent(component, 100, 0, () => `id-${++index}`, 'Second');
    project.screens[0].elements = [...first, ...second];
    const result = executeInteractions(project, project.screens[0].id, first[0].id, 'tap');
    expect(result.diagnostics).toEqual([]);
    expect(
      result.project.screens[0].elements.find((item) => item.id === first[1].id)?.visible,
    ).toBe(false);
    expect(
      result.project.screens[0].elements.find((item) => item.id === second[1].id)?.visible,
    ).toBe(true);
  });
  it('applies actions against current preview visibility without changing the saved project', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements[2];
    button.interactions = [
      {
        id: 'show',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: 'el-title', visible: true }],
      },
    ];
    const runtime = projectRuntimeState(project, { level: 12 }, { 'screen-1:el-title': false });
    const result = executeInteractions(runtime, 'screen-1', button.id, 'tap');
    expect(runtime.variables[0].value).toBe(12);
    expect(runtime.screens[0].elements[0].visible).toBe(false);
    expect(result.project.screens[0].elements[0].visible).toBe(true);
    expect(project.variables[0].value).toBe(68);
  });
  it('reports visibility actions that reference deleted layers', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: 'deleted', visible: true }],
      },
    ];
    const result = executeInteractions(project, 'screen-1', button.id, 'tap');
    expect(result.diagnostics).toEqual(['Visibility target deleted does not exist.']);
  });
  it('clamps interaction updates to the declared variable range', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 900 }],
      },
    ];
    expect(
      executeInteractions(project, 'screen-1', button.id, 'tap').project.variables[0].value,
    ).toBe(100);
  });
  it('evaluates later flow conditions against changes made by earlier flows', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    button.interactions = [
      {
        id: 'first',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 5 }],
      },
      {
        id: 'second',
        trigger: 'tap',
        conditions: [{ variable: 'level', operator: 'eq', value: 5 }],
        actions: [{ type: 'setVariable', variable: 'level', value: 7 }],
      },
    ];
    expect(
      executeInteractions(project, 'screen-1', button.id, 'tap').project.variables[0].value,
    ).toBe(7);
  });
  it('does not navigate to an editor workspace', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    project.screens.push({ id: 'assets', name: 'Components', kind: 'workspace', elements: [] });
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'navigate', screenId: 'assets' }],
      },
    ];
    const result = executeInteractions(project, 'screen-1', button.id, 'tap');
    expect(result.navigateTo).toBeNull();
    expect(result.diagnostics).toHaveLength(1);
  });
  it('evaluates conditions and executes ordered variable/navigation actions', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements.find((element) => element.type === 'button')!;
    project.screens.push({ id: 'screen-settings', name: 'Settings', elements: [] });
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [{ variable: 'level', operator: 'gte', value: 60 }],
        actions: [
          { type: 'setVariable', variable: 'level', value: 42 },
          { type: 'navigate', screenId: 'screen-settings' },
        ],
      },
    ];
    const result = executeInteractions(project, 'screen-1', button.id, 'tap');
    expect(result.project.variables[0].value).toBe(42);
    expect(result.navigateTo).toBe('screen-settings');
  });
  it('supports toggle, local visibility, and declared hardware effects', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements[2];
    project.variables.push({ name: 'connected', type: 'boolean', value: false });
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [],
        actions: [
          { type: 'toggleVariable', variable: 'connected' },
          { type: 'setVisibility', elementId: 'el-title', visible: false },
          { type: 'playSound', assetId: 'confirm' },
        ],
      },
    ];
    const result = executeInteractions(project, 'screen-1', button.id, 'tap');
    expect(result.project.variables.at(-1)?.value).toBe(true);
    expect(result.project.screens[0].elements[0].visible).toBe(false);
    expect(result.effects).toEqual([{ type: 'playSound', assetId: 'confirm' }]);
  });
  it('does not evaluate conditions against values of incompatible types', () => {
    const project = structuredClone(starterProject),
      button = project.screens[0].elements[2];
    button.interactions = [
      {
        id: 'flow',
        trigger: 'tap',
        conditions: [{ variable: 'level', operator: 'gt', value: '100' }],
        actions: [{ type: 'toggleVariable', variable: 'missing' }],
      },
    ];
    expect(executeInteractions(project, 'screen-1', button.id, 'tap').diagnostics).toEqual([]);
    expect(project.variables[0].value).toBe(68);
  });
});
