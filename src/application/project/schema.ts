import { z } from 'zod';
import { reparentToFrames } from './layerTree';
import { validComponentNumber } from './componentProperty';
export const PathNodeSchema = z.object({
  x: z.number(),
  y: z.number(),
  inX: z.number(),
  inY: z.number(),
  outX: z.number(),
  outY: z.number(),
  smooth: z.boolean().default(true),
  handleMode: z.enum(['corner', 'aligned', 'mirrored']).optional(),
});
export type PathNode = z.infer<typeof PathNodeSchema>;
export const InteractionTriggerSchema = z.enum([
  'tap',
  'press',
  'release',
  'longPress',
  'swipe',
  'valueChanged',
  'focus',
  'screenLoaded',
  'timer',
  'variableChanged',
  'hardwareEvent',
]);
const InteractionValueSchema = z.union([z.number(), z.boolean(), z.string()]);
export const InteractionConditionSchema = z.object({
  variable: z.string(),
  operator: z.enum(['eq', 'neq', 'gt', 'gte', 'lt', 'lte']),
  value: InteractionValueSchema,
});
export const InteractionActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('navigate'), screenId: z.string(), frameId: z.string().optional() }),
  z.object({ type: z.literal('setVariable'), variable: z.string(), value: InteractionValueSchema }),
  z.object({ type: z.literal('toggleVariable'), variable: z.string() }),
  z.object({ type: z.literal('setVisibility'), elementId: z.string(), visible: z.boolean() }),
  z.object({ type: z.literal('callback'), name: z.string() }),
  z.object({ type: z.literal('playSound'), assetId: z.string() }),
  z.object({ type: z.literal('gpio'), pin: z.number().int().nonnegative(), value: z.boolean() }),
  z.object({ type: z.literal('hardwareEvent'), name: z.string() }),
]);
export const InteractionSchema = z.object({
  id: z.string(),
  trigger: InteractionTriggerSchema,
  intervalMs: z.number().int().min(10).max(86400000).optional(),
  eventName: z.string().min(1).max(128).optional(),
  swipeDirection: z.enum(['left', 'right', 'up', 'down']).optional(),
  conditions: z.array(InteractionConditionSchema).default([]),
  actions: z.array(InteractionActionSchema).default([]),
});
export type Interaction = z.infer<typeof InteractionSchema>;
export type InteractionAction = z.infer<typeof InteractionActionSchema>;
export type InteractionTrigger = z.infer<typeof InteractionTriggerSchema>;
const GradientSchema = z.object({
  type: z.enum(['linear', 'radial']),
  angle: z.number().optional(),
  stops: z
    .array(
      z.object({
        offset: z.number().min(0).max(1),
        color: z.string(),
        opacity: z.number().min(0).max(1).optional(),
      }),
    )
    .min(2)
    .max(8),
});
export const ElementSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    type: z.enum([
      'rect',
      'text',
      'arc',
      'button',
      'circle',
      'line',
      'path',
      'polygon',
      'group',
      'slider',
      'switch',
      'carousel',
    ]),
    parentId: z.string().optional(),
    frameShape: z.enum(['rectangular', 'rounded', 'circular']).optional(),
    frameRole: z.enum(['design', 'screen']).optional(),
    prototypePosition: z.object({ x: z.number().min(0), y: z.number().min(0) }).optional(),
    locked: z.boolean().default(false),
    x: z.number(),
    y: z.number(),
    w: z.number(),
    h: z.number(),
    rotation: z.number().default(0),
    scaleX: z.number().default(1),
    scaleY: z.number().default(1),
    fill: z.string().default('#2a3338'),
    fillGradient: GradientSchema.optional(),
    fillVariable: z.string().optional(),
    stroke: z.string().default('#00000000'),
    strokeWidth: z.number().default(1),
    lineStartX: z.number().optional(),
    lineStartY: z.number().optional(),
    lineEndX: z.number().optional(),
    lineEndY: z.number().optional(),
    lineCurve: z.number().optional(),
    lineCap: z.enum(['butt', 'round', 'square']).optional(),
    strokeStyle: z.enum(['solid', 'dashed', 'dotted']).optional(),
    pathData: z.string().optional(),
    pathNodes: z.array(PathNodeSchema).max(2000).optional(),
    polygonPoints: z
      .array(z.object({ x: z.number(), y: z.number() }))
      .max(2000)
      .optional(),
    closed: z.boolean().optional(),
    arcStartAngle: z.number().min(0).max(360).optional(),
    arcEndAngle: z.number().min(0).max(360).optional(),
    arcRangeMin: z.number().optional(),
    arcRangeMax: z.number().optional(),
    arcLineWidth: z.number().positive().optional(),
    arcShowValue: z.boolean().optional(),
    arcCap: z.enum(['butt', 'round']).optional(),
    carouselItems: z.array(z.string()).max(100).optional(),
    carouselItemSpacing: z.number().positive().optional(),
    carouselScaleFalloff: z.number().min(0).max(1).optional(),
    carouselOpacityFalloff: z.number().min(0).max(1).optional(),
    carouselSelectedColor: z.string().optional(),
    carouselTextColor: z.string().optional(),
    pressedFill: z.string().optional(),
    onFill: z.string().optional(),
    knobFill: z.string().optional(),
    activeKnobFill: z.string().optional(),
    switchVariant: z.enum(['pill', 'square', 'outline']).optional(),
    opacity: z.number().default(1),
    text: z.string().default(''),
    fontSize: z.number().default(16),
    radius: z.number().default(4),
    variable: z.string().optional(),
    valueThreshold: z.object({ at: z.number(), color: z.string() }).optional(),
    bindingMap: z
      .object({
        inputMin: z.number(),
        inputMax: z.number(),
        outputMin: z.number(),
        outputMax: z.number(),
        clamp: z.boolean().default(true),
      })
      .optional(),
    numberFormat: z
      .object({
        decimals: z.number().int().min(0).max(6),
        prefix: z.string().max(32).default(''),
        suffix: z.string().max(32).default(''),
      })
      .optional(),
    action: z.string().optional(),
    interactions: z.array(InteractionSchema).optional(),
    visible: z.boolean().default(true),
    componentId: z.string().optional(),
    designOnly: z.boolean().optional(),
    componentSourceId: z.string().optional(),
    componentInstanceId: z.string().optional(),
    overrides: z.record(z.string(), z.unknown()).optional(),
  })
  .superRefine((element, ctx) => {
    const ids = new Set<string>();
    for (const [index, flow] of (element.interactions || []).entries()) {
      if (ids.has(flow.id))
        ctx.addIssue({
          code: 'custom',
          path: ['interactions', index, 'id'],
          message: 'Interaction IDs must be unique within a layer.',
        });
      ids.add(flow.id);
    }
  });
export const VariableSchema = z.object({
  name: z.string(),
  type: z.enum(['integer', 'float', 'boolean', 'string', 'enum']),
  value: z.union([z.number(), z.boolean(), z.string()]),
  category: z.enum(['data', 'state', 'token']).optional(),
  tokenType: z.enum(['color', 'font', 'number', 'string']).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  options: z.array(z.string()).optional(),
});
export const ComponentSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    element: ElementSchema,
    elements: z.array(ElementSchema).max(1000).optional(),
    properties: z
      .record(
        z.string(),
        z.object({
          type: z.enum(['number', 'boolean', 'string', 'color']),
          default: z.union([z.number(), z.boolean(), z.string()]),
          target: z
            .object({
              elementId: z.string(),
              field: z.enum([
                'text',
                'fill',
                'stroke',
                'opacity',
                'visible',
                'fontSize',
                'strokeWidth',
                'arcStartAngle',
                'arcEndAngle',
                'arcLineWidth',
                'pressedFill',
                'onFill',
                'knobFill',
                'activeKnobFill',
                'carouselItemSpacing',
                'carouselScaleFalloff',
                'carouselOpacityFalloff',
                'carouselSelectedColor',
                'carouselTextColor',
              ]),
            })
            .optional(),
        }),
      )
      .default({}),
    variants: z
      .array(
        z.object({
          id: z.string().min(1),
          name: z.string().min(1),
          values: z.record(z.string(), z.union([z.number(), z.boolean(), z.string()])),
        }),
      )
      .optional(),
  })
  .superRefine((component, ctx) => {
    const all = [component.element, ...(component.elements || [])],
      byId = new Map(all.map((item) => [item.id, item]));
    if (component.element.componentId)
      ctx.addIssue({
        code: 'custom',
        path: ['element', 'componentId'],
        message: 'A component definition root cannot itself be an instance; wrap it in a group.',
      });
    if (byId.size !== all.length)
      ctx.addIssue({
        code: 'custom',
        path: ['elements'],
        message: 'Component layer IDs must be unique.',
      });
    for (const [name, property] of Object.entries(component.properties)) {
      if (!property.target) continue;
      const target = byId.get(property.target.elementId);
      const fieldType = {
        text: 'string',
        fill: 'color',
        stroke: 'color',
        opacity: 'number',
        visible: 'boolean',
        fontSize: 'number',
        strokeWidth: 'number',
        arcStartAngle: 'number',
        arcEndAngle: 'number',
        arcLineWidth: 'number',
        pressedFill: 'color',
        onFill: 'color',
        knobFill: 'color',
        activeKnobFill: 'color',
        carouselItemSpacing: 'number',
        carouselScaleFalloff: 'number',
        carouselOpacityFalloff: 'number',
        carouselSelectedColor: 'color',
        carouselTextColor: 'color',
      } as const;
      if (
        !target ||
        property.type !== fieldType[property.target.field] ||
        typeof property.default !== (property.type === 'color' ? 'string' : property.type) ||
        (property.type === 'number' &&
          !validComponentNumber(property.target.field, property.default)) ||
        (['text', 'fontSize'].includes(property.target.field) &&
          !['text', 'button'].includes(target.type)) ||
        (property.target.field === 'strokeWidth' &&
          !['rect', 'circle', 'line', 'path', 'polygon'].includes(target.type)) ||
        (['arcStartAngle', 'arcEndAngle', 'arcLineWidth'].includes(property.target.field) &&
          target.type !== 'arc') ||
        (property.target.field === 'pressedFill' && target.type !== 'button') ||
        (['onFill', 'knobFill', 'activeKnobFill'].includes(property.target.field) &&
          target.type !== 'switch') ||
        (property.target.field.startsWith('carousel') && target.type !== 'carousel')
      )
        ctx.addIssue({
          code: 'custom',
          path: ['properties', name],
          message: 'Component property target or type is invalid.',
        });
    }
    const variantIds = new Set<string>();
    const variantNames = new Set<string>();
    for (const [index, variant] of (component.variants || []).entries()) {
      if (variantIds.has(variant.id) || variantNames.has(variant.name.toLowerCase()))
        ctx.addIssue({
          code: 'custom',
          path: ['variants', index],
          message: 'Variant IDs and names must be unique.',
        });
      variantIds.add(variant.id);
      variantNames.add(variant.name.toLowerCase());
      for (const [name, value] of Object.entries(variant.values)) {
        const property = component.properties[name];
        if (
          !property?.target ||
          typeof value !== (property.type === 'color' ? 'string' : property.type) ||
          (property.type === 'number' && !validComponentNumber(property.target.field, value))
        )
          ctx.addIssue({
            code: 'custom',
            path: ['variants', index, 'values', name],
            message: 'Variant value does not match an exposed property.',
          });
      }
    }
    for (const [index, element] of (component.elements || []).entries()) {
      const parent = element.parentId ? byId.get(element.parentId) : undefined;
      if (!parent || parent.type !== 'group')
        ctx.addIssue({
          code: 'custom',
          path: ['elements', index, 'parentId'],
          message: 'Component children must reference a group in the definition.',
        });
      const seen = new Set<string>([element.id]);
      let current = parent;
      while (current) {
        if (seen.has(current.id)) {
          ctx.addIssue({
            code: 'custom',
            path: ['elements', index, 'parentId'],
            message: 'Component parent relationships cannot contain cycles.',
          });
          break;
        }
        seen.add(current.id);
        current = current.parentId ? byId.get(current.parentId) : undefined;
      }
    }
  });
const DisplaySchema = z.object({
  width: z.number().int().positive().max(8192),
  height: z.number().int().positive().max(8192),
  shape: z.enum(['rectangular', 'rounded', 'circular']),
  colorDepth: z.number().int().positive(),
  orientation: z.enum(['landscape', 'portrait']),
  touch: z.boolean(),
  capabilities: z
    .object({
      audio: z.boolean().optional(),
      gpio: z.boolean().optional(),
      hardwareInput: z.boolean().optional(),
    })
    .optional(),
});
const ProjectBaseSchema = z.object({
  schemaVersion: z.literal(2),
  name: z.string().min(1),
  startScreenId: z.string().optional(),
  startFrameId: z.string().optional(),
  display: DisplaySchema,
  screens: z
    .array(
      z.object({
        id: z.string(),
        name: z.string(),
        kind: z.enum(['screen', 'workspace']).optional(),
        background: z.string().optional(),
        prototypeWidth: z.number().positive().optional(),
        prototypeHeight: z.number().positive().optional(),
        prototypeShape: z.enum(['rectangular', 'rounded', 'circular']).optional(),
        frameMode: z.enum(['implicit', 'none']).optional(),
        prototypePosition: z.object({ x: z.number().min(0), y: z.number().min(0) }).optional(),
        elements: z.array(ElementSchema),
      }),
    )
    .min(1),
  variables: z.array(VariableSchema),
  components: z.array(ComponentSchema).default([]),
});
export const ProjectSchema = ProjectBaseSchema.superRefine((project, ctx) => {
  const screenIds = new Set<string>();
  for (const screen of project.screens) {
    if (screenIds.has(screen.id))
      ctx.addIssue({
        code: 'custom',
        path: ['screens', screen.id],
        message: 'Screen IDs must be unique.',
      });
    screenIds.add(screen.id);
    const byId = new Map(screen.elements.map((element) => [element.id, element]));
    if (byId.size !== screen.elements.length)
      ctx.addIssue({
        code: 'custom',
        path: ['screens', screen.id, 'elements'],
        message: 'Element IDs must be unique within a screen.',
      });
    for (const element of screen.elements) {
      if (element.parentId) {
        const parent = byId.get(element.parentId);
        if (!parent || parent.type !== 'group')
          ctx.addIssue({
            code: 'custom',
            path: ['screens', screen.id, 'elements', element.id, 'parentId'],
            message: 'Parent must reference a group in this screen.',
          });
        const visited = new Set([element.id]);
        let current = parent;
        while (current?.parentId) {
          if (visited.has(current.id)) {
            ctx.addIssue({
              code: 'custom',
              path: ['screens', screen.id, 'elements', element.id, 'parentId'],
              message: 'Group parent relationships cannot contain cycles.',
            });
            break;
          }
          visited.add(current.id);
          current = byId.get(current.parentId);
        }
      }
    }
  }
  const componentIds = new Set<string>();
  for (const component of project.components) {
    if (componentIds.has(component.id))
      ctx.addIssue({
        code: 'custom',
        path: ['components', component.id],
        message: 'Component IDs must be unique.',
      });
    componentIds.add(component.id);
  }
  const definitions = new Map(project.components.map((component) => [component.id, component]));
  for (const component of project.components) {
    for (const child of component.elements || []) {
      if (!child.componentId) continue;
      const nested = definitions.get(child.componentId);
      if (
        !nested ||
        nested.id === component.id ||
        (nested.elements?.length ?? 0) > 0 ||
        (component.elements || []).some((item) => item.parentId === child.id)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['components', component.id, 'elements', child.id],
          message: 'Nested components must reference an existing single-layer component.',
        });
    }
  }
  const variableNames = new Set<string>();
  for (const variable of project.variables) {
    if (variableNames.has(variable.name))
      ctx.addIssue({
        code: 'custom',
        path: ['variables', variable.name],
        message: 'Variable names must be unique.',
      });
    variableNames.add(variable.name);
  }
});
export const isDeviceScreen = (screen: { kind?: 'screen' | 'workspace' }) =>
  screen.kind !== 'workspace';
export type Element = z.infer<typeof ElementSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Variable = z.infer<typeof VariableSchema>;
export type ComponentDefinition = z.infer<typeof ComponentSchema>;
export const starterProject: Project = {
  schemaVersion: 2,
  name: 'Untitled Project',
  display: {
    width: 480,
    height: 480,
    shape: 'circular',
    colorDepth: 16,
    orientation: 'portrait',
    touch: true,
  },
  screens: [
    {
      id: 'screen-1',
      name: 'Home',
      elements: [
        {
          id: 'el-title',
          name: 'Welcome',
          type: 'text',
          x: 145,
          y: 80,
          w: 190,
          h: 38,
          rotation: 0,
          locked: false,
          scaleX: 1,
          scaleY: 1,
          strokeWidth: 1,
          fill: '#eaf0ee',
          stroke: '#00000000',
          opacity: 1,
          text: 'Welcome',
          fontSize: 26,
          radius: 0,
          visible: true,
        },
        {
          id: 'el-arc',
          name: 'Progress Arc',
          type: 'arc',
          x: 165,
          y: 150,
          w: 150,
          h: 150,
          rotation: 0,
          locked: false,
          scaleX: 1,
          scaleY: 1,
          strokeWidth: 1,
          fill: '#b5ec64',
          stroke: '#30393b',
          opacity: 1,
          text: '',
          fontSize: 16,
          radius: 75,
          variable: 'level',
          visible: true,
        },
        {
          id: 'el-btn',
          name: 'Open Settings',
          type: 'button',
          x: 160,
          y: 340,
          w: 160,
          h: 44,
          rotation: 0,
          locked: false,
          scaleX: 1,
          scaleY: 1,
          strokeWidth: 1,
          fill: '#b5ec64',
          stroke: '#b5ec64',
          opacity: 1,
          text: 'Settings',
          fontSize: 15,
          radius: 8,
          action: 'Settings',
          visible: true,
        },
      ],
    },
  ],
  variables: [{ name: 'level', type: 'integer', value: 68, min: 0, max: 100 }],
  components: [],
};

const LegacyElementSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(['rect', 'text', 'arc', 'button', 'circle', 'line', 'slider', 'switch']),
  x: z.number(),
  y: z.number(),
  w: z.number(),
  h: z.number(),
  rotation: z.number().default(0),
  fill: z.string().default('#2a3338'),
  pressedFill: z.string().optional(),
  onFill: z.string().optional(),
  knobFill: z.string().optional(),
  activeKnobFill: z.string().optional(),
  switchVariant: z.enum(['pill', 'square', 'outline']).optional(),
  stroke: z.string().default('#00000000'),
  opacity: z.number().default(1),
  text: z.string().default(''),
  fontSize: z.number().default(16),
  radius: z.number().default(4),
  variable: z.string().optional(),
  action: z.string().optional(),
  visible: z.boolean().default(true),
  componentId: z.string().optional(),
  overrides: z.record(z.string(), z.unknown()).optional(),
});
const ProjectV1Schema = z.object({
  schemaVersion: z.literal(1),
  name: z.string(),
  display: DisplaySchema,
  screens: z.array(
    z.object({ id: z.string(), name: z.string(), elements: z.array(LegacyElementSchema) }),
  ),
  variables: z.array(VariableSchema),
  components: z
    .array(z.object({ id: z.string(), name: z.string(), element: LegacyElementSchema }))
    .default([]),
});
/** Convert pre-frame-editor screen backgrounds into editable design layers. */
export function migrateImplicitFrames(project: Project): Project {
  return {
    ...project,
    screens: project.screens.map((screen) => {
      if (screen.kind === 'workspace') return screen;
      if (screen.frameMode !== undefined) {
        return {
          ...screen,
          elements: screen.elements.map((element) =>
            element.id === `frame-${screen.id}` &&
            element.frameShape &&
            element.designOnly &&
            element.frameRole === undefined
              ? { ...element, frameRole: 'screen' as const }
              : element,
          ),
        };
      }
      const used = new Set(screen.elements.map((element) => element.id));
      let id = `frame-${screen.id}`,
        suffix = 1;
      while (used.has(id)) id = `frame-${screen.id}-${suffix++}`;
      const frame: Element = {
        id,
        name: 'Display frame',
        type: 'group',
        frameShape: project.display.shape,
        frameRole: 'screen',
        x: 0,
        y: 0,
        w: project.display.width,
        h: project.display.height,
        rotation: 0,
        locked: false,
        scaleX: 1,
        scaleY: 1,
        strokeWidth: 1,
        fill: screen.background ?? '#11161a',
        stroke: '#50595c',
        opacity: 1,
        text: '',
        fontSize: 16,
        radius: 0,
        visible: true,
        designOnly: true,
      };
      return {
        ...screen,
        frameMode: 'none' as const,
        elements: reparentToFrames(
          [frame, ...screen.elements],
          screen.elements.filter((element) => !element.parentId).map((element) => element.id),
        ),
      };
    }),
  };
}
export function parseProject(input: unknown): Project {
  const current = ProjectSchema.safeParse(input);
  if (current.success) return migrateImplicitFrames(current.data);
  const legacy = ProjectV1Schema.safeParse(input);
  if (legacy.success) {
    const migrated = {
      ...legacy.data,
      schemaVersion: 2 as const,
      screens: legacy.data.screens.map((screen) => ({
        ...screen,
        elements: screen.elements.map((element) =>
          ElementSchema.parse({ ...element, locked: false, scaleX: 1, scaleY: 1, strokeWidth: 1 }),
        ),
      })),
      components: legacy.data.components.map((component) => ({
        ...component,
        element: ElementSchema.parse({
          ...component.element,
          locked: false,
          scaleX: 1,
          scaleY: 1,
          strokeWidth: 1,
        }),
      })),
    };
    return migrateImplicitFrames(ProjectSchema.parse(migrated));
  }
  throw new Error(
    [...current.error.issues, ...legacy.error.issues]
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('\n'),
  );
}
