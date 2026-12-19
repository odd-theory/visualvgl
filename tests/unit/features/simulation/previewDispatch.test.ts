import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { useEditor } from '../../../../src/application/state/store';
import { dispatchPreviewInteraction } from '../../../../src/application/features/simulation/previewDispatch';

describe('preview interaction dispatch', () => {
  it('applies screen-loaded variable actions to transient state without changing the project', () => {
    const project = structuredClone(starterProject),
      element = project.screens[0].elements[0];
    element.interactions = [
      {
        id: 'load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 35 }],
      },
    ];
    useEditor.getState().setProject(project);
    const result = dispatchPreviewInteraction(
      project,
      project.screens[0].id,
      element.id,
      'screenLoaded',
    );
    expect(result.diagnostics).toEqual([]);
    expect(useEditor.getState().runtimeVariables.level).toBe(35);
    expect(useEditor.getState().project.variables[0].value).toBe(68);
  });
  it('dispatches only the requested timer flow', () => {
    const project = structuredClone(starterProject),
      element = project.screens[0].elements[0];
    element.interactions = [
      {
        id: 'first',
        trigger: 'timer',
        intervalMs: 100,
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 10 }],
      },
      {
        id: 'second',
        trigger: 'timer',
        intervalMs: 200,
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 20 }],
      },
    ];
    useEditor.getState().setProject(project);
    dispatchPreviewInteraction(project, project.screens[0].id, element.id, 'timer', 'first');
    expect(useEditor.getState().runtimeVariables.level).toBe(10);
  });
});
