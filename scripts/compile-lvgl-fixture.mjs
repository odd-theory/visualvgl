import { existsSync, mkdtempSync, rmSync, writeFileSync, readdirSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import exporter from '../src/application/compiler/lvgl/exporter.ts';
import model from '../src/application/project/schema.ts';
import gaugePreset from '../src/application/features/gauges/gaugePreset.ts';
import booleanOps from '../src/application/features/canvas/booleanOperations.ts';
import componentLibrary from '../src/application/features/components/componentLibrary.ts';
import componentProperties from '../src/application/features/components/componentProperties.ts';
import componentVariants from '../src/application/features/components/componentVariants.ts';

const lvglRoot = resolve(process.env.LVGL_ROOT || '.deps/lvgl');
const publicVersion = join(lvglRoot, 'include/lvgl/lv_version.h');
const version = readFileSync(
  existsSync(publicVersion) ? publicVersion : join(lvglRoot, 'lv_version.h'),
  'utf8',
);
const versionParts = ['MAJOR', 'MINOR', 'PATCH'].map(
  (part) => version.match(new RegExp(`#define\\s+LVGL_VERSION_${part}\\s+(\\d+)`))?.[1],
);
const versionLabel = versionParts.join('.');
if (!['9.6.0', '9.2.2'].includes(versionLabel))
  throw new Error(
    'LVGL_ROOT must point to LVGL 9.6.0 or the supported 9.2.2 compatibility baseline.',
  );
const fixture = mkdtempSync(join(tmpdir(), 'visualvgl-lvgl-fixture-'));
try {
  const project = structuredClone(model.starterProject);
  project.screens.push({ id: 'settings', name: 'Settings', elements: [] });
  project.screens[0].elements.push({
    id: 'compile-path',
    name: 'Compile path',
    type: 'path',
    x: 30,
    y: 40,
    w: 120,
    h: 60,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    strokeWidth: 2,
    fill: '#aa5522',
    closed: true,
    stroke: '#b5ec64',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
    pathNodes: [
      { x: 0, y: 0, inX: 0, inY: 0, outX: 18, outY: 0, smooth: true },
      { x: 60, y: 55, inX: 40, inY: 55, outX: 75, outY: 55, smooth: true },
      { x: 120, y: 10, inX: 100, inY: 10, outX: 120, outY: 10, smooth: true },
    ],
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'rotated-rectangle',
    name: 'Rotated rectangle',
    type: 'rect',
    x: 230,
    y: 400,
    w: 60,
    h: 20,
    radius: 0,
    rotation: 90,
    fill: '#00ffff',
    stroke: '#00000000',
    visible: true,
  });
  project.screens[0].elements.push({
    id: 'compile-line',
    name: 'Compile line',
    type: 'line',
    x: 160,
    y: 80,
    w: 100,
    h: 40,
    lineStartX: 0,
    lineStartY: 0,
    lineEndX: 100,
    lineEndY: 40,
    lineCurve: 18,
    lineCap: 'round',
    strokeStyle: 'dashed',
    strokeWidth: 3,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    fill: '#00000000',
    stroke: '#ff5050',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'square-cap',
    name: 'Square cap line',
    type: 'line',
    x: 10,
    y: 350,
    w: 70,
    h: 8,
    lineStartX: 0,
    lineStartY: 4,
    lineEndX: 70,
    lineEndY: 4,
    lineCap: 'square',
    strokeWidth: 8,
    stroke: '#ff00ff',
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'rotated-line',
    name: 'Rotated line',
    type: 'line',
    x: 100,
    y: 350,
    w: 60,
    h: 8,
    lineStartX: 0,
    lineStartY: 4,
    lineEndX: 60,
    lineEndY: 4,
    lineCap: 'butt',
    strokeWidth: 6,
    stroke: '#00ff00',
    rotation: 90,
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'nested-gradient-frame',
    name: 'Nested gradient frame',
    type: 'group',
    frameShape: 'rectangular',
    frameRole: 'design',
    x: 150,
    y: 400,
    w: 60,
    h: 30,
    opacity: 1,
    fill: '#ff0000',
    fillGradient: {
      type: 'linear',
      angle: 0,
      stops: [
        { offset: 0, color: '#ff0000' },
        { offset: 1, color: '#0000ff' },
      ],
    },
    stroke: '#00000000',
    visible: true,
  });
  project.screens[0].elements.push({
    id: 'compile-polygon',
    name: 'Compile polygon',
    type: 'polygon',
    x: 20,
    y: 160,
    w: 80,
    h: 70,
    polygonPoints: [
      { x: 40, y: 0 },
      { x: 80, y: 70 },
      { x: 0, y: 70 },
    ],
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    strokeWidth: 2,
    fill: '#0088ff',
    stroke: '#87c8ff',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'rotated-polygon',
    name: 'Rotated polygon',
    type: 'polygon',
    x: 10,
    y: 300,
    w: 60,
    h: 20,
    rotation: 90,
    fill: '#00ffff',
    stroke: '#00000000',
    polygonPoints: [
      { x: 0, y: 0 },
      { x: 60, y: 0 },
      { x: 0, y: 20 },
    ],
    visible: true,
  });
  project.screens[0].elements.push({
    id: 'compile-carousel',
    name: 'Compile wheel',
    type: 'carousel',
    x: 280,
    y: 100,
    w: 150,
    h: 180,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    strokeWidth: 1,
    fill: '#20272b',
    stroke: '#454e52',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 8,
    visible: true,
    carouselItems: ['Drive', 'Comfort', 'Display', 'Sound'],
    carouselItemSpacing: 38,
    carouselScaleFalloff: 0.16,
    carouselOpacityFalloff: 0.28,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'compile-rect',
    name: 'Rounded rectangle',
    type: 'rect',
    x: 380,
    y: 300,
    w: 70,
    h: 60,
    radius: 20,
    fill: '#ff0080',
    stroke: '#00000000',
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'compile-slider',
    name: 'Compile slider',
    type: 'slider',
    variable: 'level',
  });
  project.screens[0].elements[0].visible = false;
  const compileArc = project.screens[0].elements.find((element) => element.type === 'arc');
  Object.assign(compileArc, {
    opacity: 0.5,
    fill: '#b5ec6480',
    valueThreshold: { at: 75, color: '#ff000040' },
    bindingMap: { inputMin: 0, inputMax: 100, outputMin: 0, outputMax: 8000, clamp: true },
    numberFormat: { decimals: 1, prefix: '', suffix: ' rpm' },
    arcStartAngle: 200,
    arcEndAngle: 35,
    arcRangeMin: 0,
    arcRangeMax: 8000,
    arcLineWidth: 14,
    arcShowValue: true,
    arcCap: 'round',
  });
  const button = project.screens[0].elements.find((element) => element.type === 'button');
  button.interactions = [
    {
      id: 'compile-flow',
      trigger: 'tap',
      conditions: [{ variable: 'level', operator: 'gte', value: 10 }],
      actions: [
        { type: 'setVariable', variable: 'level', value: 75 },
        { type: 'navigate', screenId: 'settings' },
        { type: 'gpio', pin: 4, value: true },
        { type: 'setVisibility', elementId: 'el-title', visible: true },
      ],
    },
  ];
  button.interactions.push({
    id: 'swipe-flow',
    trigger: 'swipe',
    conditions: [],
    actions: [{ type: 'setVariable', variable: 'level', value: 55 }],
  });
  button.interactions.push({
    id: 'swipe-left-flow',
    trigger: 'swipe',
    swipeDirection: 'left',
    conditions: [],
    actions: [{ type: 'setVariable', variable: 'direction_value', value: 7 }],
  });
  project.variables.push(
    { name: 'mode', type: 'enum', value: 'Drive', options: ['Drive', 'Park'] },
    { name: 'message', type: 'string', value: 'Ready' },
    { name: 'enabled', type: 'boolean', value: true },
    { name: 'loaded', type: 'boolean', value: false },
    { name: 'needle_angle', type: 'integer', value: 50, min: 0, max: 100 },
    { name: 'timer_value', type: 'integer', value: 0, min: 0, max: 100 },
    { name: 'direction_value', type: 'integer', value: 0, min: 0, max: 100 },
    { name: 'focus_value', type: 'integer', value: 0, min: 0, max: 100 },
    { name: 'wheel_choice', type: 'integer', value: 0, min: 0, max: 3 },
    { name: 'wheel_changed', type: 'boolean', value: false },
    { name: 'wheel_tapped', type: 'boolean', value: false },
    { name: 'wheel_swiped', type: 'boolean', value: false },
    { name: 'wheel_selected_action', type: 'boolean', value: false },
    { name: 'wheel_limited', type: 'integer', value: 0, min: 0, max: 0 },
    { name: 'wheel_limited_event', type: 'boolean', value: false },
  );
  const wheel = project.screens[0].elements.find((element) => element.type === 'carousel');
  wheel.variable = 'wheel_choice';
  wheel.carouselSelectedColor = '#ff880080';
  wheel.carouselTextColor = '#abcdef40';
  wheel.interactions = [
    {
      id: 'wheel-change',
      trigger: 'valueChanged',
      conditions: [],
      actions: [{ type: 'setVariable', variable: 'wheel_changed', value: true }],
    },
    {
      id: 'wheel-tap',
      trigger: 'tap',
      conditions: [],
      actions: [{ type: 'setVariable', variable: 'wheel_tapped', value: true }],
    },
    {
      id: 'wheel-swipe',
      trigger: 'swipe',
      conditions: [],
      actions: [{ type: 'setVariable', variable: 'wheel_swiped', value: true }],
    },
    {
      id: 'wheel-item-action',
      trigger: 'tap',
      conditions: [{ variable: 'wheel_choice', operator: 'eq', value: 2 }],
      actions: [{ type: 'setVariable', variable: 'wheel_selected_action', value: true }],
    },
  ];
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'limited-wheel',
    name: 'Limited wheel',
    type: 'carousel',
    x: 10,
    y: 240,
    w: 100,
    h: 40,
    visible: true,
    variable: 'wheel_limited',
    carouselItems: ['L0', 'L1'],
    carouselItemSpacing: 20,
    interactions: [
      {
        id: 'limited-change',
        trigger: 'valueChanged',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'wheel_limited_event', value: true }],
      },
    ],
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'message-label',
    name: 'Message label',
    type: 'text',
    fontSize: 16,
    variable: 'message',
    visible: true,
    interactions: [
      {
        id: 'focus-flow',
        trigger: 'focus',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'focus_value', value: 17 }],
      },
      {
        id: 'timer-flow',
        trigger: 'timer',
        intervalMs: 1000,
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'timer_value', value: 42 }],
      },
      {
        id: 'hardware-flow',
        trigger: 'hardwareEvent',
        eventName: 'button_a',
        conditions: [],
        actions: [{ type: 'toggleVariable', variable: 'enabled' }],
      },
      {
        id: 'show-group',
        trigger: 'hardwareEvent',
        eventName: 'show_group',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: 'hidden-group', visible: true }],
      },
      {
        id: 'label-tap',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'enabled', value: false }],
      },
    ],
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'threshold-label',
    name: 'Threshold label',
    type: 'text',
    x: 620,
    y: 180,
    variable: 'level',
    valueThreshold: { at: 75, color: '#ff0000' },
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'hidden-lifecycle',
    name: 'Hidden lifecycle',
    visible: false,
    interactions: [
      {
        id: 'screen-load',
        trigger: 'screenLoaded',
        conditions: [],
        actions: [{ type: 'setVariable', variable: 'loaded', value: true }],
      },
    ],
  });
  project.screens[0].elements.push(
    {
      ...project.screens[0].elements[0],
      id: 'hidden-group',
      name: 'Hidden group',
      type: 'group',
      x: 40,
      y: 270,
      w: 120,
      h: 60,
      visible: false,
      opacity: 0.5,
    },
    {
      ...project.screens[0].elements[0],
      id: 'group-label',
      name: 'Group label',
      type: 'text',
      parentId: 'hidden-group',
      x: 50,
      y: 280,
      w: 90,
      h: 20,
      text: 'Inside',
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'group-hidden-label',
      name: 'Individually hidden',
      type: 'text',
      parentId: 'hidden-group',
      x: 50,
      y: 300,
      w: 90,
      h: 20,
      text: 'Hidden child',
      visible: false,
    },
  );
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'nested-design-frame',
    name: 'Nested design frame',
    type: 'group',
    frameShape: 'rectangular',
    frameRole: 'design',
    x: 110,
    y: 400,
    w: 30,
    h: 30,
    opacity: 1,
    fill: '#0000ff',
    stroke: '#00000000',
    visible: true,
  });
  button.interactions[0].actions.push({
    type: 'setVisibility',
    elementId: 'hidden-group',
    visible: true,
  });
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'needle',
    name: 'Needle',
    type: 'line',
    x: 350,
    y: 300,
    w: 100,
    h: 10,
    lineStartX: 0,
    lineStartY: 5,
    lineEndX: 100,
    lineEndY: 5,
    lineCurve: 0,
    stroke: '#ffffff',
    strokeWidth: 3,
    visible: true,
    variable: 'needle_angle',
    valueThreshold: { at: 75, color: '#ff0000' },
    bindingMap: { inputMin: 0, inputMax: 100, outputMin: -90, outputMax: 90, clamp: true },
  });
  button.interactions[0].conditions.push({ variable: 'mode', operator: 'eq', value: 'Drive' });
  button.interactions[0].actions.push(
    { type: 'setVariable', variable: 'mode', value: 'Park' },
    { type: 'setVariable', variable: 'message', value: 'Parked' },
  );
  project.screens[0].elements.push(
    {
      ...project.screens[0].elements[0],
      id: 'collision-a',
      name: 'lv_label_create',
      type: 'text',
      text: 'Collision A',
      x: 620,
      y: 10,
      visible: true,
      interactions: [
        {
          id: 'tap-a',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVariable', variable: 'level', value: 1 }],
        },
      ],
    },
    {
      ...project.screens[0].elements[0],
      id: 'collision_a',
      name: 'return',
      type: 'text',
      text: 'Collision B',
      x: 620,
      y: 30,
      visible: true,
      interactions: [
        {
          id: 'tap-b',
          trigger: 'tap',
          conditions: [],
          actions: [{ type: 'setVariable', variable: 'level', value: 2 }],
        },
      ],
    },
  );
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'gradient-rect',
    name: 'Gradient rectangle',
    type: 'rect',
    x: 380,
    y: 20,
    w: 80,
    h: 40,
    radius: 0,
    fill: '#00000000',
    stroke: '#00000000',
    visible: true,
    fillGradient: {
      type: 'linear',
      angle: 0,
      stops: [
        { offset: 0, color: '#ff0000' },
        { offset: 1, color: '#0000ff' },
      ],
    },
  });
  project.screens[0].elements.push(
    {
      ...project.screens[0].elements[0],
      id: 'boolean-a',
      name: 'Boolean A',
      type: 'rect',
      x: 380,
      y: 390,
      w: 50,
      h: 50,
      radius: 0,
      fill: '#00ff00',
      stroke: '#00000000',
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'boolean-b',
      name: 'Boolean B',
      type: 'rect',
      x: 410,
      y: 390,
      w: 50,
      h: 50,
      radius: 0,
      fill: '#00ff00',
      stroke: '#00000000',
      visible: true,
    },
  );
  let booleanId = 0;
  project.screens[0].elements = booleanOps.applyBooleanOperation(
    project,
    project.screens[0].id,
    ['boolean-a', 'boolean-b'],
    'union',
    () => `boolean-result-${++booleanId}`,
  ).elements;
  project.screens[0].elements.push(
    {
      ...project.screens[0].elements[0],
      id: 'hole-outer',
      name: 'Outer',
      type: 'rect',
      x: 310,
      y: 400,
      w: 50,
      h: 50,
      radius: 0,
      fill: '#ffff00',
      stroke: '#00000000',
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'hole-inner',
      name: 'Inner',
      type: 'rect',
      x: 325,
      y: 415,
      w: 20,
      h: 20,
      radius: 0,
      fill: '#000000',
      stroke: '#00000000',
      visible: true,
    },
  );
  let holeId = 0;
  project.screens[0].elements = booleanOps.applyBooleanOperation(
    project,
    project.screens[0].id,
    ['hole-outer', 'hole-inner'],
    'subtract',
    () => `hole-result-${++holeId}`,
  ).elements;
  project.screens[0].elements.push({
    ...project.screens[0].elements[0],
    id: 'fraction',
    name: 'Fraction',
    type: 'rect',
    x: 600.3,
    y: 20.7,
    w: 30.6,
    h: 40.2,
    visible: true,
  });
  project.screens[0].elements.push(
    {
      ...project.screens[0].elements[0],
      id: 'alpha-group',
      name: 'Alpha group',
      type: 'group',
      x: 10,
      y: 400,
      w: 30,
      h: 30,
      opacity: 0.5,
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'alpha-rect',
      name: 'Alpha rectangle',
      type: 'rect',
      parentId: 'alpha-group',
      x: 10,
      y: 400,
      w: 30,
      h: 30,
      radius: 0,
      opacity: 1,
      fill: '#ff000080',
      stroke: '#00000000',
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'alpha-polygon-group',
      name: 'Alpha polygon group',
      type: 'group',
      x: 60,
      y: 400,
      w: 30,
      h: 30,
      opacity: 0.5,
      visible: true,
    },
    {
      ...project.screens[0].elements[0],
      id: 'alpha-polygon',
      name: 'Alpha polygon',
      type: 'polygon',
      parentId: 'alpha-polygon-group',
      x: 60,
      y: 400,
      w: 30,
      h: 30,
      opacity: 1,
      fill: '#ff000040',
      stroke: '#00000000',
      polygonPoints: [
        { x: 0, y: 0 },
        { x: 30, y: 0 },
        { x: 0, y: 30 },
      ],
      visible: true,
    },
  );
  let gaugeId = 0;
  project.screens[0].elements.push(
    ...gaugePreset.createGaugeScale(
      {
        x: 550,
        y: 20,
        size: 180,
        min: 0,
        max: 100,
        divisions: 4,
        minorTicks: 1,
        unit: 'rpm',
        warningZone: { start: 80.1, end: 100, color: '#ff0000' },
        needle: { variable: 'needle_angle', color: '#ffffff', useWarningZone: true },
        startAngle: 135,
        endAngle: 405,
        tickColor: '#ffffff',
        labelColor: '#ffffff',
      },
      () => `fixture-gauge-${++gaugeId}`,
    ),
  );
  const initialPage = project.screens[0];
  initialPage.frameMode = 'none';
  initialPage.kind = 'workspace';
  const frame = {
    id: 'frame-home',
    name: 'Home frame',
    type: 'group',
    frameShape: 'circular',
    frameRole: 'screen',
    designOnly: true,
    x: 0,
    y: 0,
    w: 480,
    h: 480,
    rotation: 0,
    locked: false,
    scaleX: 1,
    scaleY: 1,
    strokeWidth: 1,
    fill: '#11161a',
    stroke: '#50595c',
    opacity: 1,
    text: '',
    fontSize: 16,
    radius: 0,
    visible: true,
  };
  const nextFrame = { ...frame, id: 'frame-next', name: 'Next frame', x: 600 };
  initialPage.elements = initialPage.elements.map((element) => ({
    ...element,
    parentId: element.parentId ?? frame.id,
  }));
  initialPage.elements.unshift(frame, nextFrame);
  button.interactions[0].actions.push({
    type: 'navigate',
    screenId: initialPage.id,
    frameId: nextFrame.id,
  });
  project.startScreenId = initialPage.id;
  project.startFrameId = frame.id;
  const componentBase = initialPage.elements.find((item) => item.id === 'el-title');
  const fixtureComponent = {
    id: 'fixture-component',
    name: 'Fixture component',
    element: {
      ...componentBase,
      id: 'fixture-component-root',
      type: 'group',
      parentId: undefined,
      visible: true,
    },
    elements: [
      {
        ...componentBase,
        id: 'fixture-component-label',
        parentId: 'fixture-component-root',
        text: 'Default component text',
        visible: true,
      },
    ],
    properties: {},
  };
  project.components.push(fixtureComponent);
  let componentId = 0;
  const instance = componentLibrary.instantiateComponent(
    fixtureComponent,
    620,
    220,
    () => `fixture-instance-${++componentId}`,
    'Fixture instance',
  );
  instance[0].parentId = frame.id;
  initialPage.elements.push(...instance);
  Object.assign(
    project,
    componentProperties.exposeComponentProperty(
      project,
      fixtureComponent.id,
      'Caption',
      'fixture-component-label',
      'text',
    ),
  );
  Object.assign(
    project,
    componentProperties.setComponentProperty(
      project,
      initialPage.id,
      instance[0].id,
      'Caption',
      'Property override',
    ),
  );
  Object.assign(
    project,
    componentVariants.saveComponentVariant(
      project,
      initialPage.id,
      instance[0].id,
      'Fixture variant',
      'fixture-variant',
    ),
  );
  Object.assign(
    project,
    componentProperties.setComponentProperty(
      project,
      initialPage.id,
      instance[0].id,
      'Caption',
      'Temporary value',
    ),
  );
  Object.assign(
    project,
    componentVariants.applyComponentVariant(
      project,
      initialPage.id,
      instance[0].id,
      'fixture-variant',
    ),
  );
  const nestedLeaf = {
    id: 'nested-fixture-leaf',
    name: 'Nested fixture leaf',
    element: {
      ...model.starterProject.screens[0].elements[0],
      id: 'nested-fixture-leaf-root',
      type: 'button',
      text: 'Nested default',
      visible: true,
    },
    properties: {},
  };
  project.components.push(nestedLeaf);
  let nestedId = 0;
  const nestedUid = () => `nested-fixture-${++nestedId}`;
  const [nestedOriginal] = componentLibrary.instantiateComponent(
    nestedLeaf,
    0,
    0,
    nestedUid,
    'Nested original',
  );
  const nestedTarget = {
    ...model.starterProject.screens[0].elements[0],
    id: 'nested-target',
    name: 'Nested target',
    x: 150,
    y: 0,
    text: 'Nested target',
    visible: true,
  };
  nestedOriginal.overrides = {
    text: 'Nested runtime',
    interactions: [
      {
        id: 'nested-hide',
        trigger: 'tap',
        conditions: [],
        actions: [{ type: 'setVisibility', elementId: nestedTarget.id, visible: false }],
      },
    ],
  };
  const nestedOuter = componentLibrary.createComponentFromSelection(
    [nestedOriginal, nestedTarget],
    [nestedOriginal.id, nestedTarget.id],
    'Nested fixture outer',
    nestedUid,
    project.components,
  );
  project.components.push(nestedOuter);
  const nestedLayers = componentLibrary.instantiateComponent(
    nestedOuter,
    620,
    300,
    nestedUid,
    'Nested fixture instance',
  );
  nestedLayers[0].parentId = frame.id;
  project.screens[0].elements.push(...nestedLayers);
  project.screens[0].elements.push({
    ...model.starterProject.screens[0].elements[0],
    id: 'alpha-switch',
    name: 'Alpha switch',
    type: 'switch',
    parentId: frame.id,
    x: 600,
    y: 270,
    w: 64,
    h: 32,
    fill: '#11223380',
    stroke: '#00000000',
    onFill: '#22334440',
    knobFill: '#33445520',
    activeKnobFill: '#44556610',
    opacity: 1,
    visible: true,
  });
  project.screens[0].elements.push({
    ...model.starterProject.screens[0].elements[0],
    id: 'compile-ellipse',
    name: 'Compile ellipse',
    type: 'circle',
    parentId: frame.id,
    x: 350,
    y: 200,
    w: 80,
    h: 30,
    fill: '#00ffff',
    stroke: '#00000000',
    opacity: 1,
    visible: true,
  });
  for (const [name, contents] of Object.entries(exporter.generateLvgl(project).files))
    writeFileSync(join(fixture, name), contents);
  const compile = spawnSync(
    'clang',
    [
      '-fsyntax-only',
      '-std=c99',
      '-Wall',
      '-Wextra',
      '-Werror',
      '-DLV_CONF_SKIP',
      '-DLV_FONT_MONTSERRAT_16=1',
      '-I',
      join(lvglRoot, 'src'),
      join(fixture, 'visualvgl_ui.c'),
      join(fixture, 'visualvgl_integration.c'),
    ],
    { encoding: 'utf8' },
  );
  if (compile.error) throw compile.error;
  if (compile.status !== 0) throw new Error(`${compile.stdout}${compile.stderr}`);
  writeFileSync(
    join(fixture, 'runtime.c'),
    `#include "visualvgl_ui.h"
#include <assert.h>
#include <string.h>
static unsigned gpio_calls;
static lv_indev_state_t touch_state = LV_INDEV_STATE_RELEASED;
static int32_t touch_x, touch_y;
static void read_touch(lv_indev_t * indev, lv_indev_data_t * data) {
    (void)indev;
    data->point.x = touch_x;
    data->point.y = touch_y;
    data->state = touch_state;
}
static uint16_t draw_buffer[480 * 40];
static uint16_t pixels[480 * 480];
static void flush_display(lv_display_t * display, const lv_area_t * area, uint8_t * data) {
    const uint16_t * source = (const uint16_t *)data;
    for (int32_t y = area->y1; y <= area->y2; y++) for (int32_t x = area->x1; x <= area->x2; x++) pixels[y * 480 + x] = *source++;
    lv_display_flush_ready(display);
}

void visualvgl_invoke_callback(const char * name) { (void)name; }
void visualvgl_play_sound(const char * asset) { (void)asset; }
void visualvgl_gpio_write(uint32_t pin, bool value) { assert(pin == 4 && value); gpio_calls++; }
void visualvgl_emit_hardware_event(const char * name) { (void)name; }
static lv_obj_t * find_class(lv_obj_t * root, const lv_obj_class_t * type) {
    if (lv_obj_check_type(root, type)) return root;
    for (uint32_t i = 0; i < lv_obj_get_child_count(root); i++) {
        lv_obj_t * found = find_class(lv_obj_get_child(root, (int32_t)i), type);
        if (found) return found;
    }
    return NULL;
}
static lv_obj_t * find_line_at(lv_obj_t * root, int32_t x, int32_t y) {
    if (lv_obj_check_type(root, &lv_line_class) && lv_obj_get_x(root) == x && lv_obj_get_y(root) == y) return root;
    for (uint32_t i = 0; i < lv_obj_get_child_count(root); i++) {
        lv_obj_t * found = find_line_at(lv_obj_get_child(root, (int32_t)i), x, y);
        if (found) return found;
    }
    return NULL;
}
static lv_obj_t * find_label(lv_obj_t * root, const char * text) {
    if (lv_obj_check_type(root, &lv_label_class) && strcmp(lv_label_get_text(root), text) == 0) return root;
    for (uint32_t i = 0; i < lv_obj_get_child_count(root); i++) {
        lv_obj_t * found = find_label(lv_obj_get_child(root, (int32_t)i), text);
        if (found) return found;
    }
    return NULL;
}
int main(void) {
    lv_init();
    lv_display_t * display = lv_display_create(480, 480);
    assert(display);
    lv_display_set_color_format(display, LV_COLOR_FORMAT_RGB565);
    lv_display_set_buffers(display, draw_buffer, NULL, sizeof(draw_buffer), LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(display, flush_display);
    visualvgl_init();
    assert(visualvgl_get_loaded());
    lv_refr_now(display);
    assert(pixels[200 * 480 + 60] == lv_color_to_u16(lv_color_hex(0x0088FF)));
    assert(pixels[215 * 480 + 370] == lv_color_to_u16(lv_color_hex(0x00FFFF)));
    assert(pixels[201 * 480 + 351] != lv_color_to_u16(lv_color_hex(0x00FFFF)));
    assert(pixels[65 * 480 + 75] == lv_color_to_u16(lv_color_hex(0xAA5522)));
    assert(pixels[330 * 480 + 415] == lv_color_to_u16(lv_color_hex(0xFF0080)));
    assert(pixels[300 * 480 + 380] != lv_color_to_u16(lv_color_hex(0xFF0080)));
    uint16_t gradient_left = pixels[40 * 480 + 385];
    uint16_t gradient_right = pixels[40 * 480 + 454];
    assert((gradient_left & 0xF800) > (gradient_right & 0xF800));
    assert((gradient_right & 0x001F) > (gradient_left & 0x001F));
    assert(pixels[415 * 480 + 420] == lv_color_to_u16(lv_color_hex(0x00FF00)));
    uint16_t translucent_red = pixels[410 * 480 + 20];
    assert((translucent_red & 0xF800) > (pixels[440 * 480 + 20] & 0xF800));
    assert((translucent_red & 0xF800) < (lv_color_to_u16(lv_color_hex(0xFF0000)) & 0xF800));
    uint16_t translucent_polygon = pixels[405 * 480 + 65];
    assert((translucent_polygon & 0xF800) > (pixels[440 * 480 + 65] & 0xF800));
    assert((translucent_polygon & 0xF800) < (lv_color_to_u16(lv_color_hex(0xFF0000)) & 0xF800));
    assert((translucent_polygon & 0xF800) < (translucent_red & 0xF800));
    assert(pixels[410 * 480 + 120] == lv_color_to_u16(lv_color_hex(0x0000FF)));
    assert((pixels[410 * 480 + 155] & 0xF800) > (pixels[410 * 480 + 205] & 0xF800));
    assert((pixels[410 * 480 + 205] & 0x001F) > (pixels[410 * 480 + 155] & 0x001F));
    assert(pixels[430 * 480 + 260] == lv_color_to_u16(lv_color_hex(0x00FFFF)));
    assert(pixels[405 * 480 + 312] == lv_color_to_u16(lv_color_hex(0xFFFF00)));
    assert(pixels[354 * 480 + 8] == lv_color_to_u16(lv_color_hex(0xFF00FF)));
    assert(pixels[370 * 480 + 130] == lv_color_to_u16(lv_color_hex(0x00FF00)));
    assert(pixels[290 * 480 + 45] == lv_color_to_u16(lv_color_hex(0x00FFFF)));
    assert(pixels[425 * 480 + 335] == lv_color_to_u16(lv_color_hex(0x11161A)));
    lv_obj_t * initial = lv_screen_active();
    lv_obj_t * arc = find_class(initial, &lv_arc_class);
    lv_obj_t * slider = find_class(initial, &lv_slider_class);
    lv_obj_t * alpha_switch = find_class(initial, &lv_switch_class);
    assert(alpha_switch);
    assert(lv_obj_get_style_bg_opa(alpha_switch, LV_PART_MAIN) == 128);
    assert(lv_obj_get_style_bg_opa(alpha_switch, LV_PART_KNOB) == 32);
    lv_style_value_t switch_style;
    assert(lv_obj_get_local_style_prop(alpha_switch, LV_STYLE_BG_OPA, &switch_style, LV_PART_INDICATOR | LV_STATE_CHECKED) == LV_STYLE_RES_FOUND);
    assert(switch_style.num == 64);
    assert(lv_obj_get_local_style_prop(alpha_switch, LV_STYLE_BG_OPA, &switch_style, LV_PART_KNOB | LV_STATE_CHECKED) == LV_STYLE_RES_FOUND);
    assert(switch_style.num == 16);
    lv_obj_t * button = find_class(initial, &lv_button_class);
    assert(arc && slider && button);
    assert(!lv_obj_has_flag(arc, LV_OBJ_FLAG_CLICKABLE));
    assert(lv_obj_get_style_opa(arc, LV_PART_MAIN) == 128);
    assert(lv_obj_get_style_bg_opa(arc, LV_PART_KNOB) == LV_OPA_TRANSP);
    lv_obj_t * needle = find_line_at(initial, 347, 302);
    assert(needle);
    assert(lv_obj_get_style_transform_rotation(needle, LV_PART_MAIN) == 0);
    assert(lv_color_eq(lv_obj_get_style_line_color(needle, LV_PART_MAIN), lv_color_hex(0xFFFFFF)));
    visualvgl_set_needle_angle(100);
    assert(lv_obj_get_style_transform_rotation(needle, LV_PART_MAIN) == 900);
    assert(lv_color_eq(lv_obj_get_style_line_color(needle, LV_PART_MAIN), lv_color_hex(0xFF0000)));
    lv_refr_now(display);
    assert(pixels[380 * 480 + 350] == lv_color_to_u16(lv_color_hex(0xFF0000)));
    visualvgl_set_needle_angle(50);
    assert(lv_color_eq(lv_obj_get_style_line_color(needle, LV_PART_MAIN), lv_color_hex(0xFFFFFF)));
    assert(find_label(initial, "100"));
    assert(find_label(initial, "rpm"));
    assert(find_label(initial, "Property override"));
    lv_obj_t * nested_caption = find_label(initial, "Nested runtime");
    lv_obj_t * nested_target = find_label(initial, "Nested target");
    assert(nested_caption && nested_target);
    assert(lv_obj_send_event(lv_obj_get_parent(nested_caption), LV_EVENT_CLICKED, NULL) == LV_RESULT_OK);
    assert(lv_obj_has_flag(nested_target, LV_OBJ_FLAG_HIDDEN));
    assert(lv_obj_get_style_radius(button, LV_PART_MAIN) == 8);
    lv_obj_t * title = find_label(initial, "Welcome");
    lv_obj_t * message = find_label(initial, "Ready");
    lv_obj_t * threshold_label = find_label(initial, "68");
    assert(threshold_label);
    assert(lv_color_eq(lv_obj_get_style_text_color(threshold_label, LV_PART_MAIN), lv_color_hex(0xEAF0EE)));
    assert(lv_color_eq(lv_obj_get_style_arc_color(arc, LV_PART_INDICATOR), lv_color_hex(0xB5EC64)));
    assert(lv_obj_get_style_arc_opa(arc, LV_PART_INDICATOR) == 128);
    assert(title && message && lv_obj_has_flag(title, LV_OBJ_FLAG_HIDDEN));
    assert(lv_obj_get_style_text_font(message, LV_PART_MAIN) == &lv_font_montserrat_16);
    lv_obj_t * group_label = find_label(initial, "Inside");
    lv_obj_t * hidden_child = find_label(initial, "Hidden child");
    assert(group_label && hidden_child);
    lv_obj_t * group = lv_obj_get_parent(group_label);
    assert(group == lv_obj_get_parent(hidden_child));
    assert(lv_obj_get_style_opa(group, LV_PART_MAIN) == 128);
    assert(lv_obj_get_style_opa_recursive(group_label, LV_PART_MAIN) < 129);
    assert(lv_obj_has_flag(group, LV_OBJ_FLAG_HIDDEN));
    assert(lv_obj_has_flag(hidden_child, LV_OBJ_FLAG_HIDDEN));
    visualvgl_dispatch_hardware_event("show_group");
    assert(!lv_obj_has_flag(group, LV_OBJ_FLAG_HIDDEN));
    assert(lv_obj_is_visible(group_label));
    assert(!lv_obj_is_visible(hidden_child));
    lv_obj_add_flag(group, LV_OBJ_FLAG_HIDDEN);
    assert(lv_obj_has_flag(message, LV_OBJ_FLAG_CLICKABLE));
    assert(visualvgl_get_enabled());
    lv_indev_t * touch = lv_indev_create();
    assert(touch);
    lv_indev_set_type(touch, LV_INDEV_TYPE_POINTER);
    lv_indev_set_display(touch, display);
    lv_indev_set_read_cb(touch, read_touch);
    lv_obj_update_layout(initial);
    lv_obj_t * wheel_label = find_label(initial, "Drive");
    assert(wheel_label);
    assert(lv_obj_get_style_transform_scale_x(wheel_label, LV_PART_MAIN) == 256);
    assert(lv_color_eq(lv_obj_get_style_text_color(wheel_label, LV_PART_MAIN), lv_color_hex(0xFF8800)));
    assert(lv_obj_get_style_text_opa(wheel_label, LV_PART_MAIN) == 128);
    lv_obj_t * wheel = lv_obj_get_parent(wheel_label);
    lv_area_t wheel_area;
    lv_obj_get_coords(wheel, &wheel_area);
    touch_x = wheel_area.x1 + 10;
    touch_y = (wheel_area.y1 + wheel_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    lv_tick_inc(30);
    touch_y -= 52;
    lv_indev_read(touch);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(visualvgl_get_wheel_choice() == 1);
    assert(lv_obj_get_style_transform_scale_x(wheel_label, LV_PART_MAIN) == 215);
    assert(visualvgl_get_wheel_changed());
    assert(visualvgl_get_wheel_swiped());
    assert(!visualvgl_get_wheel_tapped());
    assert(!visualvgl_get_wheel_selected_action());
    assert(lv_color_eq(lv_obj_get_style_text_color(wheel_label, LV_PART_MAIN), lv_color_hex(0xABCDEF)));
    assert(lv_obj_get_style_text_opa(wheel_label, LV_PART_MAIN) == 46);
    visualvgl_set_wheel_choice(2);
    assert(visualvgl_get_wheel_choice() == 2);
    assert(lv_obj_get_style_transform_scale_x(wheel_label, LV_PART_MAIN) == 174);
    lv_obj_update_layout(initial);
    assert(lv_obj_get_y(find_label(initial, "Display")) == lv_obj_get_y(wheel_label) + 76);
    visualvgl_set_wheel_changed(false);
    touch_x = wheel_area.x1 + 10;
    touch_y = (wheel_area.y1 + wheel_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    lv_tick_inc(30);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(visualvgl_get_wheel_tapped());
    assert(visualvgl_get_wheel_selected_action());
    assert(!visualvgl_get_wheel_changed());
    visualvgl_set_wheel_tapped(false);
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    touch_y -= 10;
    lv_indev_read(touch);
    touch_y += 10;
    lv_indev_read(touch);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(!visualvgl_get_wheel_tapped());
    assert(!visualvgl_get_wheel_changed());
    lv_obj_t * limited_label = find_label(initial, "L0");
    assert(limited_label);
    lv_area_t limited_area;
    lv_obj_get_coords(lv_obj_get_parent(limited_label), &limited_area);
    touch_x = limited_area.x1 + 5;
    touch_y = (limited_area.y1 + limited_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    touch_y -= 15;
    lv_indev_read(touch);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(visualvgl_get_wheel_limited() == 0);
    assert(!visualvgl_get_wheel_limited_event());
    lv_area_t message_area;
    lv_obj_get_coords(message, &message_area);
    touch_x = (message_area.x1 + message_area.x2) / 2;
    touch_y = (message_area.y1 + message_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    assert(visualvgl_get_focus_value() == 17);
    lv_tick_inc(30);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(!visualvgl_get_enabled());
    visualvgl_dispatch_hardware_event("other");
    assert(!visualvgl_get_enabled());
    visualvgl_dispatch_hardware_event("button_a");
    assert(visualvgl_get_enabled());
    assert(visualvgl_get_timer_value() == 0);
    lv_tick_inc(1000);
    lv_timer_handler();
    assert(visualvgl_get_timer_value() == 42);
    visualvgl_set_level(200);
    assert(visualvgl_get_level() == 100);
    assert(lv_arc_get_value(arc) == 8000);
    assert(lv_slider_get_value(slider) == 100);
    assert(lv_color_eq(lv_obj_get_style_text_color(threshold_label, LV_PART_MAIN), lv_color_hex(0xFF0000)));
    assert(lv_color_eq(lv_obj_get_style_arc_color(arc, LV_PART_INDICATOR), lv_color_hex(0xFF0000)));
    assert(lv_obj_get_style_arc_opa(arc, LV_PART_INDICATOR) == 64);
    assert(!lv_obj_has_flag(button, LV_OBJ_FLAG_GESTURE_BUBBLE));
    assert(lv_obj_send_event(button, LV_EVENT_GESTURE, NULL) == LV_RESULT_OK);
    assert(visualvgl_get_level() == 55);
    assert(lv_color_eq(lv_obj_get_style_text_color(threshold_label, LV_PART_MAIN), lv_color_hex(0xEAF0EE)));
    assert(lv_color_eq(lv_obj_get_style_arc_color(arc, LV_PART_INDICATOR), lv_color_hex(0xB5EC64)));
    assert(lv_obj_get_style_arc_opa(arc, LV_PART_INDICATOR) == 128);
    assert(visualvgl_get_direction_value() == 0);
    lv_area_t button_area;
    lv_obj_get_coords(button, &button_area);
    touch_x = button_area.x1 + 5;
    touch_y = (button_area.y1 + button_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    lv_tick_inc(30);
    touch_x += 80;
    lv_indev_read(touch);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(visualvgl_get_direction_value() == 0);
    assert(strcmp(visualvgl_get_mode(), "Drive") == 0);
    touch_x = button_area.x2 - 5;
    touch_y = (button_area.y1 + button_area.y2) / 2;
    touch_state = LV_INDEV_STATE_PRESSED;
    lv_indev_read(touch);
    lv_tick_inc(30);
    touch_x -= 80;
    lv_indev_read(touch);
    touch_state = LV_INDEV_STATE_RELEASED;
    lv_indev_read(touch);
    assert(visualvgl_get_direction_value() == 7);
    assert(!visualvgl_set_mode("invalid"));
    assert(strcmp(visualvgl_get_mode(), "Drive") == 0);
    assert(lv_obj_send_event(button, LV_EVENT_CLICKED, NULL) == LV_RESULT_OK);
    assert(gpio_calls == 1);
    assert(visualvgl_get_level() == 75);
    assert(strcmp(visualvgl_get_mode(), "Park") == 0);
    assert(strcmp(visualvgl_get_message(), "Parked") == 0);
    assert(strcmp(lv_label_get_text(message), "Parked") == 0);
    assert(!lv_obj_has_flag(title, LV_OBJ_FLAG_HIDDEN));
    assert(!lv_obj_has_flag(group, LV_OBJ_FLAG_HIDDEN));
    assert(!lv_obj_has_flag(group_label, LV_OBJ_FLAG_HIDDEN));
    assert(lv_obj_has_flag(hidden_child, LV_OBJ_FLAG_HIDDEN));
    assert(lv_screen_active() != initial);
    visualvgl_dispatch_hardware_event("button_a");
    assert(visualvgl_get_enabled());
    visualvgl_set_timer_value(0);
    lv_tick_inc(2000);
    lv_timer_handler();
    assert(visualvgl_get_timer_value() == 0);
    return 0;
}
`,
  );
  const sourceFiles = [];
  const collect = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) collect(path);
      else if (entry.name.endsWith('.c')) sourceFiles.push(path);
    }
  };
  collect(join(lvglRoot, 'src'));
  sourceFiles.sort();
  const executable = join(fixture, 'runtime-fixture');
  const link = spawnSync(
    'clang',
    [
      '-std=c99',
      '-O0',
      '-w',
      '-DLV_CONF_SKIP',
      '-DLV_FONT_MONTSERRAT_16=1',
      '-I',
      lvglRoot,
      '-I',
      join(lvglRoot, 'src'),
      '-I',
      fixture,
      ...sourceFiles,
      join(fixture, 'visualvgl_ui.c'),
      join(fixture, 'visualvgl_integration.c'),
      join(fixture, 'runtime.c'),
      '-lm',
      '-o',
      executable,
    ],
    { encoding: 'utf8' },
  );
  if (link.error) throw link.error;
  if (link.status !== 0) throw new Error(`LVGL link failed:\n${link.stdout}${link.stderr}`);
  const run = spawnSync(executable, [], { encoding: 'utf8', timeout: 30000 });
  if (run.error) throw run.error;
  if (run.status !== 0)
    throw new Error(`LVGL runtime fixture failed (${run.status}):\n${run.stdout}${run.stderr}`);
  process.stdout.write(
    `Generated fixture syntax-checks, links, and passes runtime assertions against LVGL ${versionLabel}.\n`,
  );
} finally {
  rmSync(fixture, { recursive: true, force: true });
}
