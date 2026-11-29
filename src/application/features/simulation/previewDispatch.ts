import type { Interaction, InteractionTrigger, Project } from '../../project/schema';
import { useEditor } from '../../state/store';
import { executeInteractions, projectRuntimeState } from './interactionRuntime';

/** Execute a preview interaction against the latest transient state. */
export function dispatchPreviewInteraction(
  project: Project,
  screenId: string,
  elementId: string,
  trigger: InteractionTrigger,
  flowId?: string,
  swipeDirection?: Interaction['swipeDirection'],
) {
  const editor = useEditor.getState();
  const runtimeProject = projectRuntimeState(
    project,
    editor.runtimeVariables,
    editor.runtimeVisibility,
  );
  const result = executeInteractions(
    runtimeProject,
    screenId,
    elementId,
    trigger,
    flowId,
    swipeDirection,
  );
  if (result.diagnostics.length) editor.reportRuntimeDiagnostics(result.diagnostics);
  for (const variable of result.project.variables) {
    const before = runtimeProject.variables.find((item) => item.name === variable.name);
    if (before && before.value !== variable.value)
      editor.setVariable(variable.name, variable.value);
  }
  for (const screen of result.project.screens)
    for (const target of screen.elements) {
      const before = runtimeProject.screens
        .find((item) => item.id === screen.id)
        ?.elements.find((item) => item.id === target.id);
      if (before && before.visible !== target.visible)
        editor.setRuntimeVisibility(screen.id, target.id, target.visible);
    }
  if (result.navigateTo) editor.setPreviewTarget(result.navigateTo, result.navigateFrameId);
  return result;
}
