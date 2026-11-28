import { describe, expect, it } from 'vitest';
import { starterProject } from '../../../../src/application/project/schema';
import { useEditor } from '../../../../src/application/state/store';
import { dispatchPreviewHardwareEvent } from '../../../../src/application/features/simulation/hardwareEvents';

describe('preview hardware input', () => {
  it('dispatches only matching named flows on the active screen', () => {
    const project = structuredClone(starterProject),
      element = project.screens[0].elements[0];
    element.interactions = [
      {
        id: 'event',
        trigger: 'hardwareEvent',
        eventName: 'button_a',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'level', value: 30 }],
      },
    ];
    useEditor.getState().setProject(project);
    expect(dispatchPreviewHardwareEvent(project, project.screens[0].id, null, 'other')).toBe(0);
    expect(dispatchPreviewHardwareEvent(project, project.screens[0].id, null, 'button_a')).toBe(1);
    expect(useEditor.getState().runtimeVariables.level).toBe(30);
  });
});
