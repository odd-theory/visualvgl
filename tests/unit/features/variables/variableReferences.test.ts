import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { rewriteProjectVariable } from '../../../../src/application/features/variables/variableReferences';

describe('variable reference rewriting', () => {
  it('renames references in pages, component definitions and instance overrides', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const flow = {
      id: 'flow',
      trigger: 'tap' as const,
      conditions: [{ variable: 'level', operator: 'gt' as const, value: 3 }],
      actions: [{ type: 'setVariable' as const, variable: 'level', value: 4 }],
    };
    base.variable = 'level';
    base.interactions = [flow];
    base.overrides = { variable: 'level', interactions: [flow] };
    project.components = [
      { id: 'c', name: 'C', element: { ...base, id: 'definition' }, properties: {} },
    ];
    const next = rewriteProjectVariable(project, 'level', 'speed');
    expect(next.variables[0].name).toBe('speed');
    expect(next.screens[0].elements[0].variable).toBe('speed');
    expect(next.components[0].element.interactions?.[0].conditions[0].variable).toBe('speed');
    expect(next.screens[0].elements[0].overrides).toMatchObject({
      variable: 'speed',
      interactions: [{ conditions: [{ variable: 'speed' }], actions: [{ variable: 'speed' }] }],
    });
    expect(project.variables[0].name).toBe('level');
  });
  it('removes conditional flows rather than making them unconditional and clears binding settings', () => {
    const project = structuredClone(starterProject);
    const element = project.screens[0].elements[0];
    element.variable = 'level';
    element.bindingMap = { inputMin: 0, inputMax: 100, outputMin: 0, outputMax: 1, clamp: true };
    element.numberFormat = { decimals: 1, prefix: '', suffix: '' };
    element.valueThreshold = { at: 50, color: '#ff0000' };
    element.interactions = [
      {
        id: 'conditional',
        trigger: 'tap',
        conditions: [{ variable: 'level', operator: 'gt', value: 3 }],
        actions: [{ type: 'callback', name: 'danger' }],
      },
      {
        id: 'other',
        trigger: 'tap',
        conditions: [],
        actions: [
          { type: 'setVariable', variable: 'level', value: 4 },
          { type: 'callback', name: 'keep' },
        ],
      },
    ];
    element.overrides = {
      variable: 'level',
      bindingMap: element.bindingMap,
      interactions: element.interactions,
    };
    const next = rewriteProjectVariable(project, 'level');
    const result = next.screens[0].elements[0];
    expect(result.variable).toBeUndefined();
    expect(result.bindingMap).toBeUndefined();
    expect(result.numberFormat).toBeUndefined();
    expect(result.valueThreshold).toBeUndefined();
    expect(result.interactions).toEqual([
      {
        id: 'other',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'callback', name: 'keep' }],
      },
    ]);
    expect(result.overrides).toMatchObject({
      variable: undefined,
      bindingMap: undefined,
      interactions: [{ id: 'other', actions: [{ type: 'callback', name: 'keep' }] }],
    });
  });
});
