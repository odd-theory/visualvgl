import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { starterProject } from '../../../src/application/project/schema';
import { useEditor } from '../../../src/application/state/store';
import { SvgArtboard } from '../../../src/ui/components/canvas/SvgArtboard';
import {
  createComponentFromSelection,
  instantiateComponent,
} from '../../../src/application/features/components/componentLibrary';

vi.mock('@/application/state/store', async (importOriginal) => {
  const original = await importOriginal<typeof import('../../../src/application/state/store')>();
  return { useEditor: Object.assign(() => original.useEditor.getState(), original.useEditor) };
});

const initialState = useEditor.getState();
afterEach(() => {
  vi.restoreAllMocks();
  useEditor.setState(initialState, true);
});

describe('canvas design token fills', () => {
  it('renders nested component definitions and per-instance overrides', () => {
    const project = structuredClone(starterProject),
      base = project.screens[0].elements[0];
    const inner = {
      id: 'inner',
      name: 'Inner',
      element: { ...base, id: 'inner-root', type: 'text' as const, text: 'Shared caption' },
      properties: {},
    };
    project.components = [inner];
    let index = 0;
    const uid = () => `nested-${++index}`;
    const [original] = instantiateComponent(inner, 0, 0, uid, 'Nested');
    const outer = createComponentFromSelection(
      [original],
      [original.id],
      'Outer',
      uid,
      project.components,
    );
    project.components.push(outer);
    const first = instantiateComponent(outer, 0, 0, uid, 'First');
    const second = instantiateComponent(outer, 160, 0, uid, 'Second');
    second[1].overrides = { text: 'Custom caption' };
    project.screens[0].elements = [...first, ...second];
    useEditor.setState({
      project,
      screenId: project.screens[0].id,
      selected: null,
      selectedIds: [],
      preview: false,
    });
    const markup = renderToStaticMarkup(createElement(SvgArtboard));
    expect(markup).toContain('Shared caption');
    expect(markup).toContain('Custom caption');
  });
  it('renders the authored outline width of primitives', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.screens[0].elements = [
      { ...base, id: 'outlined', type: 'rect', stroke: '#abcdef', strokeWidth: 7 },
    ];
    useEditor.setState({
      project,
      screenId: project.screens[0].id,
      selected: null,
      selectedIds: [],
      preview: false,
    });
    const markup = renderToStaticMarkup(createElement(SvgArtboard));
    expect(markup).toContain('stroke="#abcdef" stroke-width="7"');
  });
  it('renders the current inherited component gradient after its definition changes', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    const component = {
      id: 'component',
      name: 'Gradient component',
      element: { ...base, id: 'source', type: 'rect' as const },
      properties: {},
    };
    const [instance] = instantiateComponent(component, 0, 0, () => 'instance', 'Instance');
    project.components = [
      {
        ...component,
        element: {
          ...component.element,
          fillGradient: {
            type: 'linear',
            angle: 0,
            stops: [
              { offset: 0, color: '#123456' },
              { offset: 1, color: '#abcdef' },
            ],
          },
        },
      },
    ];
    project.screens[0].elements = [instance];
    useEditor.setState({
      project,
      screenId: project.screens[0].id,
      selected: null,
      selectedIds: [],
      preview: false,
    });
    const markup = renderToStaticMarkup(createElement(SvgArtboard));
    expect(markup).toContain('id="gradient-instance"');
    expect(markup).toContain('fill="url(#gradient-instance)"');
    expect(markup).toContain('stop-color="#123456"');
  });
  it('renders the resolved fill on paths, polygons, sliders and switches', () => {
    const project = structuredClone(starterProject);
    const base = project.screens[0].elements[0];
    project.variables.push({
      name: 'accent',
      type: 'string',
      category: 'token',
      tokenType: 'color',
      value: '#123456',
    });
    project.screens[0].elements = [
      {
        ...base,
        id: 'path',
        type: 'path',
        closed: true,
        fill: '#00000000',
        fillVariable: 'accent',
        pathNodes: [
          { x: 0, y: 0, inX: 0, inY: 0, outX: 0, outY: 0, smooth: false },
          { x: 20, y: 0, inX: 20, inY: 0, outX: 20, outY: 0, smooth: false },
          { x: 10, y: 20, inX: 10, inY: 20, outX: 10, outY: 20, smooth: false },
        ],
      },
      {
        ...base,
        id: 'polygon',
        type: 'polygon',
        fill: '#00000000',
        fillVariable: 'accent',
        strokeStyle: 'dashed',
        strokeWidth: 3,
      },
      { ...base, id: 'slider', type: 'slider', fillVariable: 'accent' },
      { ...base, id: 'switch', type: 'switch', fillVariable: 'accent' },
    ];
    useEditor.setState({
      project,
      screenId: project.screens[0].id,
      selected: null,
      selectedIds: [],
      preview: false,
    });
    const markup = renderToStaticMarkup(createElement(SvgArtboard));
    expect((markup.match(/fill="#123456"/g) || []).length).toBe(5);
    expect(markup).toContain('stroke-dasharray="12 6"');
  });
});
