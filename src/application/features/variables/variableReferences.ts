import {
  InteractionSchema,
  type Element,
  type Interaction,
  type Project,
} from '../../project/schema';

function rewriteFlows(flows: Interaction[], from: string, to?: string): Interaction[] {
  return flows.flatMap((flow) => {
    if (!to && flow.conditions.some((condition) => condition.variable === from)) return [];
    return [
      {
        ...flow,
        conditions: flow.conditions.map((condition) =>
          condition.variable === from ? { ...condition, variable: to! } : condition,
        ),
        actions: flow.actions.flatMap((action) => {
          if (
            (action.type === 'setVariable' || action.type === 'toggleVariable') &&
            action.variable === from
          )
            return to ? [{ ...action, variable: to }] : [];
          return [action];
        }),
      },
    ];
  });
}

/** Rewrite only explicitly present fields, including component-instance overrides. */
function rewriteProperties<T extends Record<string, unknown>>(
  properties: T,
  from: string,
  to?: string,
): T {
  const result: Record<string, unknown> = { ...properties };
  if (properties.variable === from) {
    result.variable = to;
    if (!to) {
      result.bindingMap = undefined;
      result.numberFormat = undefined;
      result.valueThreshold = undefined;
    }
  }
  if (properties.fillVariable === from) result.fillVariable = to;
  const flows = InteractionSchema.array().safeParse(properties.interactions);
  if (flows.success) result.interactions = rewriteFlows(flows.data, from, to);
  return result as T;
}

function rewriteElement(element: Element, from: string, to?: string): Element {
  const result = rewriteProperties(element, from, to);
  return element.overrides
    ? { ...result, overrides: rewriteProperties(element.overrides, from, to) }
    : result;
}

/** Rename or remove references atomically throughout pages and component definitions. */
export function rewriteProjectVariable(project: Project, from: string, to?: string): Project {
  if (!project.variables.some((variable) => variable.name === from)) return project;
  if (to && project.variables.some((variable) => variable.name === to && variable.name !== from))
    throw new Error('Choose a different variable name.');
  return {
    ...project,
    variables: to
      ? project.variables.map((variable) =>
          variable.name === from ? { ...variable, name: to } : variable,
        )
      : project.variables.filter((variable) => variable.name !== from),
    screens: project.screens.map((screen) => ({
      ...screen,
      elements: screen.elements.map((element) => rewriteElement(element, from, to)),
    })),
    components: project.components.map((component) => ({
      ...component,
      element: rewriteElement(component.element, from, to),
      elements: component.elements?.map((element) => rewriteElement(element, from, to)),
    })),
  };
}
