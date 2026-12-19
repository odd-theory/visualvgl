import {
  isDeviceScreen,
  type Element,
  type Project,
  type InteractionAction,
} from '../../project/schema';
import { subtreeIds } from '../../project/layerTree';
import { resolveComponentElement } from '../components/componentLibrary';

export type PrototypeTarget = { pageId: string; frameId?: string; name: string; frame?: Element };
/** Enumerate explicit device frames and legacy page screens independently of editor pages. */
export function prototypeTargets(project: Project): PrototypeTarget[] {
  return project.screens.flatMap((page) => {
    const frames = page.elements.filter(
      (element) => element.frameShape && element.frameRole === 'screen',
    );
    const explicit = frames.map((frame) => ({
      pageId: page.id,
      frameId: frame.id,
      name: `${page.name} / ${frame.name}`,
      frame,
    }));
    // Only pre-frame documents retain a page-level screen target.
    return [
      ...(isDeviceScreen(page) && page.frameMode !== 'none'
        ? [{ pageId: page.id, name: page.name }]
        : []),
      ...explicit,
    ];
  });
}
export function findPrototypeTarget(
  project: Project,
  pageId: string,
  frameId?: string,
): PrototypeTarget | undefined {
  const targets = prototypeTargets(project).filter((target) => target.pageId === pageId);
  return (
    targets.find((target) => target.frameId === frameId) ||
    (!frameId && targets.length === 1 ? targets[0] : undefined)
  );
}
export function frameMembers(project: Project, target: PrototypeTarget): Element[] {
  const page = project.screens.find((item) => item.id === target.pageId);
  if (!page) return [];
  if (!target.frameId) return page.elements.filter((item) => !item.designOnly);
  const ids = subtreeIds(page.elements, [target.frameId]),
    byId = new Map(page.elements.map((item) => [item.id, item]));
  return page.elements.filter((item) => {
    if (item.id === target.frameId || !ids.has(item.id) || item.designOnly) return false;
    let parent = item.parentId;
    while (parent && parent !== target.frameId) {
      const ancestor = byId.get(parent);
      if (ancestor?.frameRole === 'screen') return false;
      parent = ancestor?.parentId;
    }
    return parent === target.frameId;
  });
}

/** Include the device frame itself when dispatching its lifecycle and hardware behavior. */
export function frameBehaviorMembers(project: Project, target: PrototypeTarget): Element[] {
  return [...(target.frame ? [target.frame] : []), ...frameMembers(project, target)];
}

/** Keep legacy name-based links consistent while documents are migrated to ID-based interactions. */
export function renamePage(project: Project, id: string, name: string): Project {
  const normalized = name.trim(),
    target = project.screens.find((page) => page.id === id);
  if (
    !target ||
    !normalized ||
    project.screens.some(
      (page) => page.id !== id && page.name.toLowerCase() === normalized.toLowerCase(),
    )
  )
    return project;
  const update = (element: Element): Element => {
    const overrides =
      element.overrides?.action === target.name
        ? { ...element.overrides, action: normalized }
        : element.overrides;
    return {
      ...element,
      action: element.action === target.name ? normalized : element.action,
      overrides,
    };
  };
  return {
    ...project,
    screens: project.screens.map((page) => ({
      ...page,
      name: page.id === id ? normalized : page.name,
      elements: page.elements.map(update),
    })),
    components: project.components.map((component) => ({
      ...component,
      element: update(component.element),
      elements: component.elements?.map(update),
    })),
  };
}

/** Lower frame screens into the existing LVGL screen representation. */
export function lowerPrototypeProject(project: Project, strict = true): Project {
  const targets = prototypeTargets(project);
  if (!targets.length)
    throw new Error('Mark at least one frame as a device screen before preview or export.');
  const key = (pageId: string, frameId?: string) => JSON.stringify([pageId, frameId || null]);
  const ids = new Map<string, string>();
  const occupied = new Set(project.screens.map((page) => page.id));
  targets.forEach((target, index) => {
    let id = target.frameId ? `__visualvgl_frame_${index}` : target.pageId;
    while (target.frameId && occupied.has(id)) id += '_';
    occupied.add(id);
    ids.set(key(target.pageId, target.frameId), id);
  });
  const lowerAction = (action: InteractionAction): InteractionAction => {
    if (action.type !== 'navigate') return action;
    const target = findPrototypeTarget(project, action.screenId, action.frameId);
    if (!target) {
      if (strict)
        throw new Error(
          `Navigation target ${action.screenId}${action.frameId ? ` / ${action.frameId}` : ''} is missing or ambiguous.`,
        );
      return action;
    }
    return {
      ...action,
      screenId: ids.get(key(target.pageId, target.frameId))!,
      frameId: undefined,
    };
  };
  const screens = targets.map((target, index) => {
    const page = project.screens.find((item) => item.id === target.pageId)!;
    if (!target.frame) return { ...page, id: ids.get(key(target.pageId))! };
    const frame = target.frame;
    const frameToken = frame.fillVariable
      ? project.variables.find((variable) => variable.name === frame.fillVariable)
      : undefined;
    if (
      strict &&
      frame.fillVariable &&
      (!frameToken ||
        frameToken.category !== 'token' ||
        frameToken.tokenType !== 'color' ||
        typeof frameToken.value !== 'string')
    )
      throw new Error(`${target.name}: color token ${frame.fillVariable} is missing or invalid.`);
    if (strict && frame.rotation !== 0)
      throw new Error(`${target.name}: rotate device frames to 0° before export.`);
    if (strict && (frame.w !== project.display.width || frame.h !== project.display.height))
      throw new Error(
        `${target.name}: device frame must match the project display size before export.`,
      );
    const members = frameMembers(project, target),
      memberIds = new Set(members.map((item) => item.id));
    const needsFrameObject =
      !!(frame.interactions?.length || frame.action) ||
      members.some((item) =>
        resolveComponentElement(project, item).interactions?.some((flow) =>
          flow.actions.some(
            (action) => action.type === 'setVisibility' && action.elementId === frame.id,
          ),
        ),
      );
    return {
      id: ids.get(key(target.pageId, target.frameId))!,
      name: `${target.name} · ${index + 1}`,
      background:
        frameToken?.category === 'token' &&
        frameToken.tokenType === 'color' &&
        typeof frameToken.value === 'string'
          ? frameToken.value
          : frame.fill,
      prototypeWidth: frame.w,
      prototypeHeight: frame.h,
      prototypeShape: frame.frameShape,
      prototypePosition: frame.prototypePosition,
      elements: [
        ...(needsFrameObject
          ? [
              {
                ...frame,
                type: 'group' as const,
                x: 0,
                y: 0,
                parentId: undefined,
                frameShape: undefined,
                frameRole: undefined,
                fill: '#00000000',
                stroke: '#00000000',
                opacity: 1,
                designOnly: false,
              },
            ]
          : []),
        ...members.map((item) => ({
          ...item,
          x: item.x - frame.x,
          y: item.y - frame.y,
          parentId:
            item.parentId && memberIds.has(item.parentId)
              ? item.parentId
              : needsFrameObject && item.parentId === frame.id
                ? frame.id
                : undefined,
        })),
      ],
    };
  });
  const loweredScreens = screens.map((page) => ({
    ...page,
    elements: page.elements.map((item) => {
      if (
        strict &&
        item.componentId &&
        !project.components.some((component) => component.id === item.componentId)
      )
        throw new Error(`Component definition ${item.componentId} does not exist.`);
      // Resolve before lowering so actions inherited from a component are translated too.
      const resolved = resolveComponentElement(project, item);
      const original =
        resolved.action && !(resolved.interactions || []).some((flow) => flow.trigger === 'tap')
          ? project.screens.find((candidate) => candidate.name === resolved.action)
          : undefined;
      const target = original ? findPrototypeTarget(project, original.id) : undefined;
      if (strict && original && !target)
        throw new Error(`Navigation target ${resolved.action} is missing or ambiguous.`);
      const loweredName = target
        ? screens.find((candidate) => candidate.id === ids.get(key(target.pageId, target.frameId)))
            ?.name
        : undefined;
      return {
        ...resolved,
        designOnly: item.designOnly,
        componentSourceId: item.componentSourceId,
        componentInstanceId: item.componentInstanceId,
        componentId: undefined,
        overrides: undefined,
        action: loweredName || resolved.action,
        interactions: resolved.interactions?.map((flow) => ({
          ...flow,
          actions: flow.actions.map(lowerAction),
        })),
      };
    }),
  }));
  const first = project.startScreenId
    ? findPrototypeTarget(project, project.startScreenId, project.startFrameId)
    : undefined;
  if (strict && project.startFrameId && !first)
    throw new Error('The starting frame is missing or no longer a device screen.');
  return {
    ...project,
    screens: loweredScreens,
    startFrameId: undefined,
    startScreenId: first ? ids.get(key(first.pageId, first.frameId)) : loweredScreens[0]?.id,
  };
}
