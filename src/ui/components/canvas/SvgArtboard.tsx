'use client';
import { sliderValueAtPoint } from '@/application/features/simulation/sliderPreview';
import { clamp } from '@/application/common/numbers';
import type { DrawTool } from '@/application/types/editor';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Element } from '@/application/project/schema';
import {
  componentEditPatch,
  resolveComponentElement,
} from '@/application/features/components/componentLibrary';
import { findPrototypeTarget } from '@/application/features/prototype/targets';
import { layersInRenderOrder, reparentToFrames, subtreeIds } from '@/application/project/layerTree';
import { mapNumeric, formatNumeric } from '@/application/features/simulation/numericBinding';
import { useEditor } from '@/application/state/store';
import { dispatchPreviewInteraction } from '@/application/features/simulation/previewDispatch';
import { swipeDirectionFromDelta } from '@/application/features/simulation/gestures';
import { thresholdColor } from '@/application/features/gauges/threshold';
import {
  wheelIndexFromDrag,
  wheelIndexFromValue,
} from '@/application/features/widgets/wheelSelection';
import { createOpacityResolver } from '@/application/features/canvas/effectiveOpacity';
import { Interaction, InteractionTrigger } from '@/application/project/schema';
import {
  AlignmentGuide,
  CanvasTransform,
  insertPathNode,
  insertPolygonPoint,
  lineGeometryPatch,
  lineMetrics,
  movePathHandle,
  straightenPathSegment,
  setNodeHandleMode,
  moveSelectionMembers,
  pathFromNodes,
  snapTranslation,
  transformElement,
} from '@/application/features/canvas/geometry';
import { PathNode } from '@/application/project/schema';

type Drag = CanvasTransform & { id: string; members: Element[]; moved: boolean };
const edgeHandles = [
  ['nw', 0, 0, 'nwse-resize'],
  ['n', 0.5, 0, 'ns-resize'],
  ['ne', 1, 0, 'nesw-resize'],
  ['e', 1, 0.5, 'ew-resize'],
  ['se', 1, 1, 'nwse-resize'],
  ['s', 0.5, 1, 'ns-resize'],
  ['sw', 0, 1, 'nesw-resize'],
  ['w', 0, 0.5, 'ew-resize'],
] as const;
const arcPath = (cx: number, cy: number, r: number, start: number, end: number) => {
  const rad = (a: number) => (a * Math.PI) / 180,
    delta = (end - start + 360) % 360 || 359.99,
    x1 = cx + r * Math.cos(rad(start)),
    y1 = cy + r * Math.sin(rad(start)),
    x2 = cx + r * Math.cos(rad(end)),
    y2 = cy + r * Math.sin(rad(end));
  return `M ${x1} ${y1} A ${r} ${r} 0 ${delta > 180 ? 1 : 0} 1 ${x2} ${y2}`;
};
const descendants = (elements: Element[], parentId: string): Element[] =>
  elements.flatMap((element) =>
    element.parentId === parentId
      ? [element, ...(element.type === 'group' ? descendants(elements, element.id) : [])]
      : [],
  );

export function SvgArtboard({
  tool = 'select',
  onToolChange,
  onContextMenu,
  hasContextMenu = false,
}: {
  tool?: DrawTool;
  onToolChange?: (tool: DrawTool) => void;
  onContextMenu?: (event: React.MouseEvent, id: string | null) => void;
  hasContextMenu?: boolean;
}) {
  const editor = useEditor(),
    { project, screenId, selected, selectedIds, preview, zoom, pan } = editor;
  const screen = project.screens.find((s) => s.id === screenId) || project.screens[0];
  const activeFrame =
    preview && editor.previewFrameId
      ? screen?.elements.find((item) => item.id === editor.previewFrameId)
      : undefined;
  const previewMembers = activeFrame ? subtreeIds(screen?.elements || [], [activeFrame.id]) : null;
  const workspace = !preview && (screen?.kind === 'workspace' || screen?.frameMode === 'none');
  const renderElements = layersInRenderOrder(screen?.elements || []);
  const effectivelyVisible = (element: Element) => {
    if (preview && (element.designOnly || (previewMembers && !previewMembers.has(element.id))))
      return false;
    let node: Element | undefined = element;
    while (node) {
      if (
        (preview && editor.runtimeVisibility[`${screenId}:${node.id}`] !== undefined
          ? editor.runtimeVisibility[`${screenId}:${node.id}`]
          : node.visible) === false
      )
        return false;
      node = node.parentId ? screen?.elements.find((e) => e.id === node?.parentId) : undefined;
    }
    return true;
  };
  const effectiveOpacity = createOpacityResolver(project, screenId);
  const effectivelyLocked = useCallback(
    (element: Element) => {
      let node: Element | undefined = element;
      while (node) {
        if (node.locked) return true;
        node = node.parentId ? screen?.elements.find((e) => e.id === node?.parentId) : undefined;
      }
      return false;
    },
    [screen],
  );
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<Drag | null>(null);
  const nodeDrag = useRef<{
    id: string;
    index: number;
    handle: 'anchor' | 'in' | 'out';
    node: PathNode;
    broken?: boolean;
  } | null>(null);
  const polygonDrag = useRef<{ id: string; index: number } | null>(null);
  const arcDrag = useRef<{ id: string; handle: 'start' | 'end'; base: Element } | null>(null);
  const lineDrag = useRef<{ id: string; handle: 'start' | 'end' | 'curve'; base: Element } | null>(
    null,
  );
  const drawing = useRef<{
    tool: Exclude<DrawTool, 'select' | 'pan' | 'text' | 'path' | 'polygon'>;
    start: { x: number; y: number };
    current: { x: number; y: number };
    points: { x: number; y: number }[];
  } | null>(null);
  const penDraftRef = useRef<PathNode[] | null>(null),
    penDrag = useRef<{ index: number; start: { x: number; y: number } } | null>(null);
  const polygonDraftRef = useRef<{ x: number; y: number }[] | null>(null);
  const [penDraft, setPenDraft] = useState<PathNode[] | null>(null),
    [penCursor, setPenCursor] = useState<{ x: number; y: number } | null>(null),
    [polygonDraft, setPolygonDraft] = useState<{ x: number; y: number }[] | null>(null);
  const slider = useRef<string | null>(null);
  const carouselDrag = useRef<{
    id: string;
    y: number;
    index: number;
    lastIndex: number;
    moved: boolean;
  } | null>(null);
  const [carouselIndex, setCarouselIndex] = useState<Record<string, number>>({});
  const activePress = useRef<Element | null>(null);
  const swipe = useRef<{
    element: Element;
    x: number;
    y: number;
    moved: boolean;
    direction?: Interaction['swipeDirection'];
  } | null>(null);
  const suppressClick = useRef(false);
  const longPressTimer = useRef<number | null>(null);
  const panning = useRef<{ x: number; y: number; pan: { x: number; y: number } } | null>(null);
  const spaceHeld = useRef(false);
  const [drawPreview, setDrawPreview] = useState<typeof drawing.current>(null);
  const currentLayer = (id: string) => {
    const state = useEditor.getState();
    const raw = state.project.screens
      .find((page) => page.id === state.screenId)
      ?.elements.find((item) => item.id === id);
    return raw ? resolveComponentElement(state.project, raw) : undefined;
  };
  const updateVector = (id: string, patch: Partial<Element>) => {
    const state = useEditor.getState();
    const raw = state.project.screens
      .find((page) => page.id === state.screenId)
      ?.elements.find((item) => item.id === id);
    if (raw) state.updateElement(id, componentEditPatch(raw, patch));
  };
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const [pressed, setPressed] = useState<string | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<{
    id: string;
    index: number;
    kind: 'path' | 'polygon';
  } | null>(null);
  const clipId = `display-${useId().replaceAll(':', '')}`;
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (
        e.code === 'Space' &&
        !(e.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]')
      ) {
        e.preventDefault();
        spaceHeld.current = true;
      }
    };
    const up = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeld.current = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', () => {
      spaceHeld.current = false;
    });
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);
  useEffect(() => {
    setSelectedPoint(null);
  }, [screenId, selected, tool]);
  useEffect(() => {
    if (!selectedPoint || tool !== 'nodes' || preview) return;
    const key = (event: KeyboardEvent) => {
      if (!['Delete', 'Backspace', '1', '2', '3', '4'].includes(event.key)) return;
      if (
        event.target instanceof HTMLElement &&
        event.target.matches('input,textarea,select,[contenteditable="true"]')
      )
        return;
      const raw = screen?.elements.find((item) => item.id === selectedPoint.id);
      if (!raw || effectivelyLocked(raw)) return;
      const element = resolveComponentElement(project, raw);
      if (event.key === '4') {
        if (selectedPoint.kind !== 'path' || !element.pathNodes) return;
        const nodes = straightenPathSegment(
          element.pathNodes,
          selectedPoint.index,
          !!element.closed,
        );
        if (nodes !== element.pathNodes) {
          event.preventDefault();
          event.stopImmediatePropagation();
          updateVector(element.id, {
            pathNodes: nodes,
            pathData: pathFromNodes(nodes, element.closed),
          });
        }
        return;
      }
      if (['1', '2', '3'].includes(event.key)) {
        if (selectedPoint.kind !== 'path' || !element.pathNodes?.[selectedPoint.index]) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        const mode = event.key === '1' ? 'corner' : event.key === '2' ? 'aligned' : 'mirrored';
        const nodes = element.pathNodes.map((node, index) =>
          index === selectedPoint.index ? setNodeHandleMode(node, mode) : node,
        );
        updateVector(element.id, {
          pathNodes: nodes,
          pathData: pathFromNodes(nodes, element.closed),
        });
        return;
      }
      event.preventDefault();
      event.stopImmediatePropagation();
      if (
        selectedPoint.kind === 'path' &&
        element.pathNodes &&
        element.pathNodes.length > (element.closed ? 3 : 2)
      ) {
        const nodes = element.pathNodes.filter((_, i) => i !== selectedPoint.index);
        updateVector(element.id, {
          pathNodes: nodes,
          pathData: pathFromNodes(nodes, element.closed),
        });
        setSelectedPoint(null);
      } else if (
        selectedPoint.kind === 'polygon' &&
        element.polygonPoints &&
        element.polygonPoints.length > 3
      ) {
        updateVector(element.id, {
          polygonPoints: element.polygonPoints.filter((_, i) => i !== selectedPoint.index),
        });
        setSelectedPoint(null);
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [selectedPoint, tool, preview, screen, editor, effectivelyLocked, project]);
  const toDesign = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current,
      ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return { x: point.x, y: point.y };
  };
  const addAt = useCallback(
    (
      type: Element['type'],
      x: number,
      y: number,
      w: number,
      h: number,
      pathData?: string,
      pathNodes?: PathNode[],
      polygonPoints?: { x: number; y: number }[],
    ) => {
      const n = (screen?.elements.length || 0) + 1;
      const element: Element = {
        id: crypto.randomUUID(),
        name: `${type === 'rect' ? 'Rectangle' : type === 'circle' ? 'Ellipse' : type === 'line' ? 'Line' : type === 'path' ? 'Path' : type === 'polygon' ? 'Polygon' : 'Text'} ${n}`,
        type,
        x: Math.round(x),
        y: Math.round(y),
        w: Math.max(1, Math.round(w)),
        h: Math.max(1, Math.round(h)),
        rotation: 0,
        locked: false,
        scaleX: 1,
        scaleY: 1,
        strokeWidth: type === 'line' ? 3 : 1,
        lineStartX: type === 'line' ? 0 : undefined,
        lineStartY: type === 'line' ? 0 : undefined,
        lineEndX: type === 'line' ? Math.max(1, w) : undefined,
        lineEndY: type === 'line' ? Math.max(1, h) : undefined,
        lineCurve: 0,
        lineCap: 'round',
        strokeStyle: 'solid',
        polygonPoints,
        pathNodes,
        pathData: pathNodes ? pathFromNodes(pathNodes) : pathData,
        fill:
          type === 'text'
            ? '#eaf0ee'
            : type === 'path' || type === 'line'
              ? '#00000000'
              : '#95ca4c',
        stroke: type === 'line' || type === 'path' || type === 'polygon' ? '#eaf0ee' : '#00000000',
        opacity: 1,
        text: type === 'text' ? 'Text' : '',
        fontSize: 18,
        radius: 4,
        visible: true,
      };
      editor.mutate((p) => ({
        ...p,
        screens: p.screens.map((s) =>
          s.id === screenId
            ? { ...s, elements: reparentToFrames([...s.elements, element], [element.id]) }
            : s,
        ),
      }));
      editor.select(element.id);
      return element.id;
    },
    [screen, screenId, editor],
  );
  const finishPen = useCallback(
    (close = false) => {
      let nodes = penDraftRef.current;
      if (
        nodes &&
        nodes.length > 2 &&
        Math.hypot(nodes.at(-1)!.x - nodes.at(-2)!.x, nodes.at(-1)!.y - nodes.at(-2)!.y) < 1 / zoom
      )
        nodes = nodes.slice(0, -1);
      if (!nodes || nodes.length < 2) {
        penDraftRef.current = null;
        setPenDraft(null);
        setPenCursor(null);
        return;
      }
      const points = nodes.flatMap((node) => [
          { x: node.x, y: node.y },
          { x: node.inX, y: node.inY },
          { x: node.outX, y: node.outY },
        ]),
        minX = Math.min(...points.map((point) => point.x)),
        minY = Math.min(...points.map((point) => point.y)),
        maxX = Math.max(...points.map((point) => point.x)),
        maxY = Math.max(...points.map((point) => point.y)),
        local = nodes.map((node) => ({
          ...node,
          x: node.x - minX,
          y: node.y - minY,
          inX: node.inX - minX,
          inY: node.inY - minY,
          outX: node.outX - minX,
          outY: node.outY - minY,
        })),
        id = addAt(
          'path',
          minX,
          minY,
          Math.max(1, maxX - minX),
          Math.max(1, maxY - minY),
          undefined,
          local,
        );
      if (close && id)
        editor.updateElement(id, { closed: true, pathData: pathFromNodes(local, true) });
      penDraftRef.current = null;
      setPenDraft(null);
      setPenCursor(null);
      penDrag.current = null;
    },
    [zoom, addAt, editor],
  );
  const addPenPoint = (e: React.PointerEvent<SVGElement>, point: { x: number; y: number }) => {
    const current = penDraftRef.current || [],
      first = current[0],
      last = current.at(-1);
    if (
      first &&
      current.length > 2 &&
      Math.hypot(point.x - first.x, point.y - first.y) < 12 / zoom
    ) {
      finishPen(true);
      return;
    }
    if (last && current.length > 1 && Math.hypot(point.x - last.x, point.y - last.y) < 12 / zoom) {
      finishPen();
      return;
    }
    if (e.nativeEvent.detail >= 2) {
      finishPen();
      return;
    }
    const node: PathNode = {
        x: point.x,
        y: point.y,
        inX: point.x,
        inY: point.y,
        outX: point.x,
        outY: point.y,
        smooth: false,
      },
      next = [...current, node];
    penDraftRef.current = next;
    setPenDraft(next);
    penDrag.current = { index: next.length - 1, start: point };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const finishPolygon = useCallback(() => {
    let points = polygonDraftRef.current;
    if (
      points &&
      points.length > 3 &&
      Math.hypot(points.at(-1)!.x - points.at(-2)!.x, points.at(-1)!.y - points.at(-2)!.y) <
        1 / zoom
    )
      points = points.slice(0, -1);
    if (points && points.length >= 3) {
      const minX = Math.min(...points.map((p) => p.x)),
        minY = Math.min(...points.map((p) => p.y)),
        maxX = Math.max(...points.map((p) => p.x)),
        maxY = Math.max(...points.map((p) => p.y));
      addAt(
        'polygon',
        minX,
        minY,
        maxX - minX,
        maxY - minY,
        undefined,
        undefined,
        points.map((p) => ({ x: p.x - minX, y: p.y - minY })),
      );
    }
    polygonDraftRef.current = null;
    setPolygonDraft(null);
    setPenCursor(null);
  }, [zoom, addAt]);
  const addPolygonPoint = (e: React.PointerEvent<SVGElement>, point: { x: number; y: number }) => {
    const current = polygonDraftRef.current || [],
      first = current[0];
    if (
      first &&
      current.length > 2 &&
      Math.hypot(point.x - first.x, point.y - first.y) < 12 / zoom
    ) {
      finishPolygon();
      return;
    }
    const last = current.at(-1);
    if (last && current.length > 2 && Math.hypot(point.x - last.x, point.y - last.y) < 12 / zoom) {
      finishPolygon();
      return;
    }
    if (e.nativeEvent.detail >= 2) {
      finishPolygon();
      return;
    }
    const next = [...current, point];
    polygonDraftRef.current = next;
    setPolygonDraft(next);
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  useEffect(() => {
    const finish = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).matches('input,textarea,select,[contenteditable="true"]'))
        return;
      if (event.key === 'Enter' && penDraftRef.current) {
        event.preventDefault();
        finishPen();
      } else if (event.key === 'Enter' && polygonDraftRef.current) {
        event.preventDefault();
        finishPolygon();
      } else if (event.key === 'Escape' && !hasContextMenu) {
        let handled = false;
        if (penDraftRef.current) {
          finishPen();
          onToolChange?.('select');
          editor.select(null);
          handled = true;
        } else if (polygonDraftRef.current) {
          finishPolygon();
          onToolChange?.('select');
          editor.select(null);
          handled = true;
        } else if (drawing.current) {
          drawing.current = null;
          setDrawPreview(null);
          onToolChange?.('select');
          handled = true;
        } else if (drag.current || nodeDrag.current || polygonDrag.current || lineDrag.current) {
          editor.cancelTransaction();
          drag.current = null;
          nodeDrag.current = null;
          polygonDrag.current = null;
          lineDrag.current = null;
          setGuides([]);
          handled = true;
        } else if (preview) {
          editor.setPreview(false);
          handled = true;
        } else if (
          tool === 'nodes' ||
          tool === 'path' ||
          tool === 'polygon' ||
          tool === 'rect' ||
          tool === 'ellipse' ||
          tool === 'line' ||
          tool === 'text'
        ) {
          onToolChange?.('select');
          handled = true;
        } else if (selectedIds.length) {
          editor.select(null);
          handled = true;
        }
        if (handled) {
          event.preventDefault();
          event.stopImmediatePropagation();
        }
      }
    };
    window.addEventListener('keydown', finish);
    return () => window.removeEventListener('keydown', finish);
  }, [
    zoom,
    screenId,
    screen,
    tool,
    onToolChange,
    editor,
    selectedIds,
    preview,
    hasContextMenu,
    finishPen,
    finishPolygon,
  ]);
  const startDraw = (e: React.PointerEvent<SVGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const point = toDesign(e);
    if (!point) return;
    if (tool === 'text') {
      addAt('text', point.x, point.y, 120, 32);
      return;
    }
    if (tool === 'path') {
      addPenPoint(e, point);
      return;
    }
    if (tool === 'polygon') {
      addPolygonPoint(e, point);
      return;
    }
    if (tool !== 'rect' && tool !== 'ellipse' && tool !== 'line') return;
    drawing.current = { tool, start: point, current: point, points: [point] };
    setDrawPreview(drawing.current);
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const startNodeDrag = (
    e: React.PointerEvent<SVGElement>,
    element: Element,
    index: number,
    handle: 'anchor' | 'in' | 'out',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const node = element.pathNodes?.[index];
    if (!node || effectivelyLocked(element)) return;
    editor.beginTransaction();
    nodeDrag.current = { id: element.id, index, handle, node };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const startPolygonDrag = (e: React.PointerEvent<SVGElement>, element: Element, index: number) => {
    e.preventDefault();
    e.stopPropagation();
    if (!element.polygonPoints || effectivelyLocked(element)) return;
    editor.beginTransaction();
    polygonDrag.current = { id: element.id, index };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const startLineDrag = (
    e: React.PointerEvent<SVGElement>,
    element: Element,
    handle: 'start' | 'end' | 'curve',
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (effectivelyLocked(element)) return;
    editor.beginTransaction();
    lineDrag.current = { id: element.id, handle, base: element };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const nodeLocal = (client: { clientX: number; clientY: number }, element: Element) => {
    const point = toDesign(client);
    if (!point) return null;
    const angle = (-element.rotation * Math.PI) / 180,
      cx = element.w / 2,
      cy = element.h / 2,
      dx = point.x - element.x - cx,
      dy = point.y - element.y - cy,
      rx = dx * Math.cos(angle) - dy * Math.sin(angle),
      ry = dx * Math.sin(angle) + dy * Math.cos(angle);
    return {
      x: (rx + cx) / Math.max(0.0001, element.scaleX),
      y: (ry + cy) / Math.max(0.0001, element.scaleY),
    };
  };
  const polygonLocal = (client: { clientX: number; clientY: number }, element: Element) => {
    const point = toDesign(client);
    if (!point) return null;
    const angle = (-element.rotation * Math.PI) / 180,
      cx = element.w / 2,
      cy = element.h / 2,
      dx = point.x - element.x - cx,
      dy = point.y - element.y - cy;
    return {
      x: dx * Math.cos(angle) - dy * Math.sin(angle) + cx,
      y: dx * Math.sin(angle) + dy * Math.cos(angle) + cy,
    };
  };
  const resolve = (element: Element): Element => resolveComponentElement(project, element);
  const startPan = (e: React.PointerEvent<SVGElement>) => {
    e.preventDefault();
    e.stopPropagation();
    panning.current = { x: e.clientX, y: e.clientY, pan };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const startTransform = (
    e: React.PointerEvent<SVGElement>,
    element: Element,
    mode: Drag['mode'],
    handle?: string,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    if (preview || effectivelyLocked(element)) return;
    const p = toDesign(e);
    if (!p) return;
    const sourceMembers =
        mode === 'move'
          ? moveSelectionMembers(screen?.elements || [], selectedIds, element.id)
          : element.type === 'group'
            ? [element, ...descendants(screen?.elements || [], element.id)]
            : [element],
      members =
        mode === 'move'
          ? [
              ...new Map(
                sourceMembers
                  .flatMap((member) =>
                    member.type === 'group'
                      ? [member, ...descendants(screen?.elements || [], member.id)]
                      : [member],
                  )
                  .map((member) => [member.id, member]),
              ).values(),
            ]
          : sourceMembers;
    if (!selectedIds.includes(element.id)) editor.select(element.id);
    editor.beginTransaction();
    drag.current = {
      id: element.id,
      mode,
      start: p,
      element,
      handle,
      members,
      moved: false,
      startAngle: Math.atan2(p.y - (element.y + element.h / 2), p.x - (element.x + element.w / 2)),
    };
    svgRef.current?.setPointerCapture(e.pointerId);
  };
  const updateCarouselSelection = (
    drag: NonNullable<typeof carouselDrag.current>,
    clientY: number,
  ) => {
    const raw = screen?.elements.find((layer) => layer.id === drag.id);
    if (!raw) return;
    const item = resolve(raw);
    if (Math.abs(drag.y - clientY) > 4 * zoom) drag.moved = true;
    const step = item.carouselItemSpacing ?? 38;
    const count = item.carouselItems?.length || 5;
    if (item.variable) {
      const current = useEditor.getState().runtimeVariables[item.variable];
      if (typeof current !== 'number') return;
      drag.lastIndex = wheelIndexFromValue(current, count);
    }
    let next = wheelIndexFromDrag(drag.index, (clientY - drag.y) / zoom, step, count);
    if (next === drag.lastIndex) return;
    if (item.variable) {
      editor.setVariable(item.variable, next);
      const actual = useEditor.getState().runtimeVariables[item.variable];
      if (typeof actual !== 'number') return;
      next = wheelIndexFromValue(actual, count);
    } else setCarouselIndex((current) => ({ ...current, [drag.id]: next }));
    if (next !== drag.lastIndex) {
      drag.lastIndex = next;
      fireInteraction(item, 'valueChanged');
      if (item.variable)
        drag.lastIndex = wheelIndexFromValue(
          useEditor.getState().runtimeVariables[item.variable],
          count,
        );
    }
  };
  const onPointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (
      swipe.current &&
      Math.hypot(e.clientX - swipe.current.x, e.clientY - swipe.current.y) >= 30 * zoom
    ) {
      if (!swipe.current.moved)
        swipe.current.direction = swipeDirectionFromDelta(
          e.clientX - swipe.current.x,
          e.clientY - swipe.current.y,
        );
      swipe.current.moved = true;
      if (longPressTimer.current !== null) {
        window.clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    }
    if (panning.current) {
      editor.setPan({
        x: panning.current.pan.x + e.clientX - panning.current.x,
        y: panning.current.pan.y + e.clientY - panning.current.y,
      });
      return;
    }
    let p = toDesign(e);
    if (!p) return;
    if (penDraftRef.current || polygonDraftRef.current) setPenCursor(p);
    if (penDrag.current && penDraftRef.current) {
      const nodes = penDraftRef.current.map((node) => ({ ...node })),
        node = nodes[penDrag.current.index],
        dx = p.x - penDrag.current.start.x,
        dy = p.y - penDrag.current.start.y;
      if (Math.hypot(dx, dy) > 1 / zoom) {
        node.smooth = true;
        node.handleMode = 'mirrored';
        node.outX = p.x;
        node.outY = p.y;
        node.inX = node.x - dx;
        node.inY = node.y - dy;
        penDraftRef.current = nodes;
        setPenDraft(nodes);
      }
      return;
    }
    if (nodeDrag.current) {
      const drag = nodeDrag.current,
        element = currentLayer(drag.id);
      if (!element?.pathNodes) return;
      const local = nodeLocal(e, element);
      if (!local) return;
      const nodes = element.pathNodes.map((node) => ({ ...node })),
        node = nodes[drag.index],
        source = drag.node;
      if (drag.handle === 'anchor') {
        const dx = local.x - source.x,
          dy = local.y - source.y;
        node.x = local.x;
        node.y = local.y;
        node.inX = source.inX + dx;
        node.inY = source.inY + dy;
        node.outX = source.outX + dx;
        node.outY = source.outY + dy;
      } else {
        if (e.altKey) drag.broken = true;
        nodes[drag.index] = movePathHandle(source, drag.handle, local, {
          breakPair: drag.broken,
          snap: e.shiftKey,
        });
      }
      updateVector(element.id, {
        pathNodes: nodes,
        pathData: pathFromNodes(nodes, element.closed),
      });
      return;
    }
    if (arcDrag.current) {
      const drag = arcDrag.current,
        local = polygonLocal(e, drag.base);
      if (local) {
        const angle =
          ((Math.atan2(local.y - drag.base.h / 2, local.x - drag.base.w / 2) * 180) / Math.PI +
            360) %
          360;
        updateVector(
          drag.id,
          drag.handle === 'start'
            ? { arcStartAngle: Math.round(angle) }
            : { arcEndAngle: Math.round(angle) },
        );
      }
      return;
    }
    if (polygonDrag.current) {
      const drag = polygonDrag.current,
        element = currentLayer(drag.id),
        local = element && polygonLocal(e, element);
      if (element?.polygonPoints && local) {
        const points = element.polygonPoints.map((point) => ({ ...point }));
        points[drag.index] = local;
        updateVector(element.id, { polygonPoints: points });
      }
      return;
    }
    if (lineDrag.current) {
      const drag = lineDrag.current,
        local = polygonLocal(e, drag.base);
      if (local) {
        const metrics = lineMetrics(drag.base);
        const options =
          drag.handle === 'start'
            ? { start: local, end: { x: metrics.endX, y: metrics.endY } }
            : drag.handle === 'end'
              ? { start: { x: metrics.startX, y: metrics.startY }, end: local }
              : {
                  curve:
                    (local.x - (metrics.startX + metrics.endX) / 2) *
                      (-(metrics.endY - metrics.startY) / (metrics.length || 1)) +
                    (local.y - (metrics.startY + metrics.endY) / 2) *
                      ((metrics.endX - metrics.startX) / (metrics.length || 1)),
                };
        updateVector(drag.id, lineGeometryPatch(drag.base, options));
      }
      return;
    }
    if (drawing.current) {
      const d = drawing.current;
      drawing.current = { ...d, current: p, points: d.points };
      setDrawPreview(drawing.current);
      return;
    }
    if (preview && carouselDrag.current) {
      updateCarouselSelection(carouselDrag.current, e.clientY);
      return;
    }
    if (preview && slider.current) {
      const raw = screen?.elements.find((x) => x.id === slider.current);
      const element = raw ? resolve(raw) : undefined;
      if (element?.variable) {
        const variable = project.variables.find((item) => item.name === element.variable),
          min = variable?.min ?? 0,
          max = variable?.max ?? 100,
          rawValue = sliderValueAtPoint(element, p, min, max, variable?.type === 'integer');
        const before = useEditor.getState().runtimeVariables[element.variable];
        editor.setVariable(element.variable, rawValue);
        if (useEditor.getState().runtimeVariables[element.variable] !== before)
          fireInteraction(element, 'valueChanged');
      }
      return;
    }
    const d = drag.current;
    if (!d) return;
    let changed = false;
    if (d.mode === 'move' && !e.altKey) {
      const raw = { x: p.x - d.start.x, y: p.y - d.start.y };
      const peers = (screen?.elements || []).filter(
        (element) => !d.members.some((member) => member.id === element.id) && element.visible,
      );
      const snapped = snapTranslation(
        d.members,
        peers,
        raw,
        workspace ? null : { width: project.display.width, height: project.display.height },
        6 / zoom,
      );
      p = {
        x: d.start.x + (e.shiftKey ? Math.round(snapped.delta.x / 10) * 10 : snapped.delta.x),
        y: d.start.y + (e.shiftKey ? Math.round(snapped.delta.y / 10) * 10 : snapped.delta.y),
      };
      setGuides(snapped.guides);
    } else setGuides([]);
    const patches: { id: string; patch: Partial<Element> }[] = [];
    if (d.element.type === 'group' && d.mode === 'resize') {
      const groupPatch = transformElement(d, p, 4, e.shiftKey),
        next = { ...d.element, ...groupPatch },
        sx = next.w / d.element.w,
        sy = next.h / d.element.h;
      for (const member of d.members) {
        const patch =
          member.id === d.element.id
            ? groupPatch
            : {
                x: Math.round(next.x + (member.x - d.element.x) * sx),
                y: Math.round(next.y + (member.y - d.element.y) * sy),
                w: Math.round(member.w * sx),
                h: Math.round(member.h * sy),
                scaleX: member.scaleX * sx,
                scaleY: member.scaleY * sy,
                ...(member.type === 'line'
                  ? {
                      lineStartX: (member.lineStartX ?? 0) * sx,
                      lineEndX: (member.lineEndX ?? member.w) * sx,
                      lineStartY: (member.lineStartY ?? 0) * sy,
                      lineEndY: (member.lineEndY ?? member.h) * sy,
                    }
                  : {}),
                ...(member.type === 'polygon'
                  ? {
                      polygonPoints: (member.polygonPoints || []).map((point) => ({
                        x: point.x * sx,
                        y: point.y * sy,
                      })),
                    }
                  : {}),
              };
        patches.push({ id: member.id, patch });
        changed = true;
      }
    } else if (d.element.type === 'group' && d.mode === 'rotate') {
      const groupPatch = transformElement(d, p, 4, e.shiftKey),
        angle = Number(groupPatch.rotation) - d.element.rotation,
        radians = (angle * Math.PI) / 180,
        cx = d.element.x + d.element.w / 2,
        cy = d.element.y + d.element.h / 2;
      for (const member of d.members) {
        if (member.id === d.element.id) patches.push({ id: member.id, patch: groupPatch });
        else {
          const mx = member.x + member.w / 2 - cx,
            my = member.y + member.h / 2 - cy,
            rx = mx * Math.cos(radians) - my * Math.sin(radians),
            ry = mx * Math.sin(radians) + my * Math.cos(radians);
          patches.push({
            id: member.id,
            patch: {
              x: Math.round(cx + rx - member.w / 2),
              y: Math.round(cy + ry - member.h / 2),
              rotation: member.rotation + angle,
            },
          });
        }
        changed = true;
      }
    } else
      for (const element of d.members) {
        const gesture = { ...d, element };
        const patch = transformElement(gesture, p, 4, e.shiftKey);
        if (Object.entries(patch).some(([key, value]) => element[key as keyof Element] !== value)) {
          patches.push({ id: element.id, patch });
          changed = true;
        }
      }
    if (patches.length) editor.updateElements(patches);
    if (changed) d.moved = true;
  };
  const onPointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (swipe.current) {
      const gesture = swipe.current;
      swipe.current = null;
      if (gesture.moved || Math.hypot(e.clientX - gesture.x, e.clientY - gesture.y) >= 30 * zoom) {
        suppressClick.current = true;
        fireInteraction(
          gesture.element,
          'swipe',
          gesture.direction ??
            swipeDirectionFromDelta(e.clientX - gesture.x, e.clientY - gesture.y),
        );
      }
    }
    if (carouselDrag.current) {
      const drag = carouselDrag.current;
      carouselDrag.current = null;
      updateCarouselSelection(drag, e.clientY);
      if (drag.moved) suppressClick.current = true;
    }
    if (activePress.current) {
      if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
      fireInteraction(activePress.current, 'release');
      activePress.current = null;
    }
    if (nodeDrag.current) {
      nodeDrag.current = null;
      editor.commitTransaction();
    }
    if (arcDrag.current) {
      arcDrag.current = null;
      editor.commitTransaction();
    }
    if (polygonDrag.current) {
      polygonDrag.current = null;
      editor.commitTransaction();
    }
    if (lineDrag.current) {
      lineDrag.current = null;
      editor.commitTransaction();
    }
    penDrag.current = null;
    if (drawing.current) {
      const d = drawing.current;
      drawing.current = null;
      setDrawPreview(null);
      const x = Math.min(d.start.x, d.current.x),
        y = Math.min(d.start.y, d.current.y),
        w = Math.abs(d.current.x - d.start.x),
        h = Math.abs(d.current.y - d.start.y);
      if (d.tool === 'line' && Math.hypot(w, h) > 2) {
        const id = addAt('line', x, y, w, h);
        editor.updateElement(id, {
          lineStartX: d.start.x - x,
          lineStartY: d.start.y - y,
          lineEndX: d.current.x - x,
          lineEndY: d.current.y - y,
        });
      } else if (d.tool !== 'line' && w > 2 && h > 2)
        addAt(d.tool === 'rect' ? 'rect' : 'circle', x, y, w, h);
    }
    if (polygonDraftRef.current) {
      svgRef.current?.releasePointerCapture(e.pointerId);
    }
    if (drag.current) {
      if (drag.current.moved) {
        if (drag.current.mode === 'move') {
          const ids = drag.current.members.map((item) => item.id);
          editor.mutate((p) => ({
            ...p,
            screens: p.screens.map((page) =>
              page.id === screenId
                ? { ...page, elements: reparentToFrames(page.elements, ids) }
                : page,
            ),
          }));
        }
        editor.commitTransaction();
      } else editor.cancelTransaction();
    }
    drag.current = null;
    slider.current = null;
    panning.current = null;
    setGuides([]);
    setPressed(null);
    if (svgRef.current?.hasPointerCapture(e.pointerId))
      svgRef.current.releasePointerCapture(e.pointerId);
  };
  const onPointerCancel = (e: React.PointerEvent<SVGSVGElement>) => {
    swipe.current = null;
    suppressClick.current = false;
    if (activePress.current) {
      if (longPressTimer.current !== null) window.clearTimeout(longPressTimer.current);
      activePress.current = null;
    }
    if (nodeDrag.current) {
      nodeDrag.current = null;
      editor.cancelTransaction();
    }
    if (arcDrag.current) {
      arcDrag.current = null;
      editor.cancelTransaction();
    }
    if (polygonDrag.current) {
      polygonDrag.current = null;
      editor.cancelTransaction();
    }
    if (lineDrag.current) {
      lineDrag.current = null;
      editor.cancelTransaction();
    }
    if (drag.current) editor.cancelTransaction();
    drag.current = null;
    slider.current = null;
    carouselDrag.current = null;
    panning.current = null;
    setGuides([]);
    if (svgRef.current?.hasPointerCapture(e.pointerId))
      svgRef.current.releasePointerCapture(e.pointerId);
  };
  const variableValue = (e: Element) =>
    e.variable
      ? (editor.runtimeVariables[e.variable] ??
        project.variables.find((v) => v.name === e.variable)?.value)
      : undefined;
  const fireInteraction = (
    element: Element,
    trigger: InteractionTrigger,
    direction?: Interaction['swipeDirection'],
  ) => dispatchPreviewInteraction(project, screenId, element.id, trigger, undefined, direction);
  const activate = (element: Element) => {
    const explicit = (element.interactions || []).some((flow) => flow.trigger === 'tap');
    if (element.type === 'switch' && element.variable) {
      const current = variableValue(element);
      if (typeof current === 'boolean') {
        editor.setVariable(element.variable, !current);
        fireInteraction(element, 'valueChanged');
      }
    }
    if (explicit) fireInteraction(element, 'tap');
    if (!explicit && element.type === 'button' && element.action) {
      const destination = project.screens.find((s) => s.name === element.action);
      if (destination) {
        const target = findPrototypeTarget(project, destination.id);
        if (target) editor.setPreviewTarget(target.pageId, target.frameId);
        else
          editor.reportRuntimeDiagnostics([
            `Navigation target ${destination.name} is missing or ambiguous.`,
          ]);
      }
    }
  };
  const drawWidget = (element: Element) => {
    const e = resolve(element);
    const raw = variableValue(e),
      v =
        typeof raw === 'number' && ['text', 'arc'].includes(e.type)
          ? mapNumeric(raw, e.bindingMap)
          : raw;
    const token = e.fillVariable
        ? project.variables.find((item) => item.name === e.fillVariable)?.value
        : undefined,
      tokenFill = typeof token === 'string' ? token : e.fill;
    const fill =
      pressed === element.id && e.type === 'button'
        ? e.pressedFill || tokenFill
        : ['text', 'arc'].includes(e.type)
          ? thresholdColor(raw, e.valueThreshold, tokenFill)
          : tokenFill;
    const base = {
      fill: e.fillGradient ? `url(#gradient-${e.id.replace(/[^a-zA-Z0-9_-]/g, '')})` : fill,
      stroke: e.stroke === '#00000000' ? 'none' : e.stroke,
      strokeWidth: e.strokeWidth,
    };
    if (e.type === 'text')
      return (
        <text
          x={e.w / 2}
          y={e.h / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={fill}
          fontSize={e.fontSize}
          fontFamily="Montserrat,Inter,system-ui,sans-serif"
          fontWeight="550"
        >
          {e.variable
            ? typeof v === 'number'
              ? formatNumeric(v, e.numberFormat)
              : String(v ?? '')
            : e.text}
        </text>
      );
    if (e.type === 'arc') {
      const start = e.arcStartAngle ?? 135,
        end = e.arcEndAngle ?? 45,
        span = (end - start + 360) % 360 || 359.99,
        min = e.arcRangeMin ?? 0,
        max = e.arcRangeMax ?? 100,
        value = Number(v ?? min),
        fraction = clamp((value - min) / Math.max(0.0001, max - min), 0, 1),
        radius = Math.max(1, Math.min(e.w, e.h) / 2 - (e.arcLineWidth ?? 12) / 2),
        center = e.w / 2,
        cy = e.h / 2,
        progressEnd = (start + span * fraction) % 360;
      return (
        <>
          <path
            d={arcPath(center, cy, radius, start, end)}
            fill="none"
            stroke={e.stroke === '#00000000' ? '#30393b' : e.stroke}
            strokeWidth={e.arcLineWidth ?? 12}
            strokeLinecap={e.arcCap ?? 'round'}
          />
          {fraction > 0 && (
            <path
              d={arcPath(center, cy, radius, start, progressEnd)}
              fill="none"
              stroke={fill}
              strokeWidth={e.arcLineWidth ?? 12}
              strokeLinecap={e.arcCap ?? 'round'}
            />
          )}
          {e.arcShowValue && (
            <text
              x={center}
              y={cy}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#eaf0ee"
              fontSize={Math.max(13, Math.min(e.w, e.h) * 0.14)}
            >
              {typeof v === 'number' ? formatNumeric(v, e.numberFormat) : (v ?? min)}
            </text>
          )}
        </>
      );
    }
    if (e.type === 'button')
      return (
        <>
          <rect width={e.w} height={e.h} rx={e.radius} {...base} />
          <text
            x={e.w / 2}
            y={e.h / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill="#101414"
            fontSize={e.fontSize}
            fontFamily="Montserrat,Inter,system-ui,sans-serif"
            fontWeight="600"
          >
            {e.text}
          </text>
        </>
      );
    if (e.type === 'switch') {
      const on = typeof v === 'boolean' && v,
        radius = e.switchVariant === 'pill' ? e.h / 2 : e.radius,
        knob = Math.max(4, Math.min(e.w, e.h) * 0.72),
        knobX = on ? e.w - knob / 2 - 2 : knob / 2 + 2;
      return (
        <>
          <rect
            x="1"
            y="1"
            width={Math.max(0, e.w - 2)}
            height={Math.max(0, e.h - 2)}
            rx={radius}
            fill={
              on ? e.onFill || '#b5ec64' : e.switchVariant === 'outline' ? 'transparent' : tokenFill
            }
            stroke={e.stroke === '#00000000' ? (on ? e.onFill || '#b5ec64' : tokenFill) : e.stroke}
            strokeWidth={Math.max(1, e.stroke === '#00000000' ? 0 : 1.2)}
          />
          <circle
            cx={knobX}
            cy={e.h / 2}
            r={knob / 2}
            fill={on ? e.activeKnobFill || '#253314' : e.knobFill || '#dbe0e1'}
          />
        </>
      );
    }
    if (e.type === 'slider') {
      const n = Number(v ?? 0),
        variable = e.variable
          ? project.variables.find((item) => item.name === e.variable)
          : undefined,
        min = variable?.min ?? 0,
        max = variable?.max ?? 100,
        ratio = clamp((n - min) / Math.max(0.0001, max - min), 0, 1),
        r = e.h * 0.33;
      return (
        <>
          <rect
            x="0"
            y={e.h * 0.38}
            width={e.w}
            height={e.h * 0.24}
            rx={e.h * 0.12}
            fill={e.stroke === '#00000000' ? '#3b4248' : e.stroke}
          />
          <rect
            x="0"
            y={e.h * 0.38}
            width={e.w * ratio}
            height={e.h * 0.24}
            rx={e.h * 0.12}
            fill={tokenFill}
          />
          <circle
            cx={e.w * ratio}
            cy={e.h / 2}
            r={r}
            fill={tokenFill}
            stroke="#f5f7f1"
            strokeWidth="1"
          />
        </>
      );
    }
    if (e.type === 'carousel') {
      const items = e.carouselItems?.length
          ? e.carouselItems
          : ['Drive', 'Comfort', 'Display', 'Sound', 'System'],
        index = wheelIndexFromValue(v ?? carouselIndex[e.id] ?? 0, items.length),
        spacing = e.carouselItemSpacing ?? 38,
        scaleFalloff = e.carouselScaleFalloff ?? 0.16,
        opacityFalloff = e.carouselOpacityFalloff ?? 0.28;
      return (
        <>
          <defs>
            <clipPath id={`carousel-${e.id.replace(/[^a-zA-Z0-9_-]/g, '')}`}>
              <rect width={e.w} height={e.h} rx={e.radius} />
            </clipPath>
          </defs>
          <rect
            width={e.w}
            height={e.h}
            rx={e.radius}
            fill={tokenFill === 'transparent' ? '#151a1d' : tokenFill}
            stroke={e.stroke === '#00000000' ? '#343c40' : e.stroke}
          />
          <g clipPath={`url(#carousel-${e.id.replace(/[^a-zA-Z0-9_-]/g, '')})`}>
            {items.map((item, i) => {
              const distance = i - index,
                scale = Math.max(0.55, 1 - Math.abs(distance) * scaleFalloff),
                alpha = Math.max(0.16, 1 - Math.abs(distance) * opacityFalloff);
              return (
                <text
                  key={`${i}-${item}`}
                  x={e.w / 2}
                  y={e.h / 2 + distance * spacing}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={
                    i === index
                      ? (e.carouselSelectedColor ?? '#b5ec64')
                      : (e.carouselTextColor ?? '#e8ece7')
                  }
                  fontSize={(e.fontSize || 18) * scale}
                  fontWeight={i === index ? 650 : 450}
                  opacity={alpha}
                >
                  {item}
                </text>
              );
            })}
          </g>
        </>
      );
    }
    if (e.type === 'group')
      return (
        <rect
          width={e.w}
          height={e.h}
          rx={
            e.frameShape === 'circular'
              ? Math.min(e.w, e.h) / 2
              : e.frameShape === 'rounded'
                ? Math.min(e.w, e.h) * 0.08
                : 0
          }
          fill={e.frameShape ? base.fill : 'transparent'}
          stroke={e.frameShape ? e.stroke : 'none'}
          strokeWidth={e.strokeWidth}
          pointerEvents="all"
        />
      );
    if (e.type === 'path') {
      const d = e.pathNodes?.length
        ? pathFromNodes(e.pathNodes, e.closed)
        : e.pathData || `M 0 0 L ${e.w} ${e.h}`;
      return (
        <>
          <path
            d={d}
            fill={e.closed ? base.fill : 'none'}
            stroke={e.stroke === '#00000000' ? 'none' : e.stroke}
            strokeWidth={e.strokeWidth}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <path
            d={d}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(14, e.strokeWidth + 10)}
            pointerEvents="stroke"
          />
        </>
      );
    }
    if (e.type === 'circle')
      return <ellipse cx={e.w / 2} cy={e.h / 2} rx={e.w / 2} ry={e.h / 2} {...base} />;
    if (e.type === 'line') {
      const x1 = e.lineStartX ?? 0,
        y1 = e.lineStartY ?? 0,
        x2 = e.lineEndX ?? e.w,
        y2 = e.lineEndY ?? e.h,
        dx = x2 - x1,
        dy = y2 - y1,
        length = Math.hypot(dx, dy) || 1,
        curve = e.lineCurve || 0,
        cx = (x1 + x2) / 2 - (dy / length) * curve,
        cy = (y1 + y2) / 2 + (dx / length) * curve,
        dash =
          e.strokeStyle === 'dashed'
            ? `${e.strokeWidth * 4} ${e.strokeWidth * 2}`
            : e.strokeStyle === 'dotted'
              ? `${e.strokeWidth} ${e.strokeWidth * 2}`
              : undefined,
        color = thresholdColor(
          raw,
          e.valueThreshold,
          e.stroke === '#00000000' ? tokenFill : e.stroke,
        );
      const angle = typeof raw === 'number' ? mapNumeric(raw, e.bindingMap) : 0;
      return (
        <g transform={e.variable ? `rotate(${angle} ${x1} ${y1})` : undefined}>
          <path
            d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
            fill="none"
            stroke={color}
            strokeWidth={e.strokeWidth}
            strokeLinecap={e.lineCap || 'round'}
            strokeDasharray={dash}
          />
          <path
            d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
            fill="none"
            stroke="transparent"
            strokeWidth={Math.max(12, e.strokeWidth + 8)}
            pointerEvents="stroke"
          />
        </g>
      );
    }
    if (e.type === 'polygon')
      return (
        <polygon
          points={(
            e.polygonPoints || [
              { x: 0, y: 0 },
              { x: e.w, y: 0 },
              { x: e.w / 2, y: e.h },
            ]
          )
            .map((point) => `${point.x},${point.y}`)
            .join(' ')}
          fill={base.fill}
          stroke={e.stroke === '#00000000' ? 'none' : e.stroke}
          strokeWidth={e.strokeWidth}
          strokeLinejoin="round"
          strokeLinecap="round"
          strokeDasharray={
            e.strokeStyle === 'dashed'
              ? `${e.strokeWidth * 4} ${e.strokeWidth * 2}`
              : e.strokeStyle === 'dotted'
                ? `${e.strokeWidth} ${e.strokeWidth * 2}`
                : undefined
          }
        />
      );
    return <rect width={e.w} height={e.h} rx={e.radius} {...base} />;
  };
  const width = activeFrame?.w ?? project.display.width,
    height = activeFrame?.h ?? project.display.height,
    originX = activeFrame?.x ?? 0,
    originY = activeFrame?.y ?? 0,
    displayShape = activeFrame?.frameShape ?? project.display.shape;
  const frameToken = activeFrame?.fillVariable
    ? project.variables.find(
        (variable) =>
          variable.name === activeFrame.fillVariable &&
          variable.category === 'token' &&
          variable.tokenType === 'color',
      )
    : undefined;
  const displayFill = activeFrame?.fillGradient
    ? `url(#gradient-${activeFrame.id.replace(/[^a-zA-Z0-9_-]/g, '')})`
    : typeof frameToken?.value === 'string'
      ? frameToken.value
      : activeFrame?.fill || '#11161a';
  return (
    <div
      className="canvas-wrap"
      style={{
        width: width * zoom,
        height: height * zoom,
        left: `calc(50% + ${pan.x}px)`,
        top: `calc(50% + ${pan.y}px)`,
      }}
    >
      <div
        className={`artboard ${workspace ? 'workspace-artboard' : displayShape} ${preview ? 'preview' : ''}`}
        style={{
          width,
          height,
          transform: `scale(${zoom})`,
          transformOrigin: 'top left',
          ...(preview && displayShape === 'rounded'
            ? { borderRadius: Math.min(width, height) * 0.085 }
            : {}),
        }}
      >
        <svg
          ref={svgRef}
          className={workspace ? 'workspace-svg' : undefined}
          width={workspace ? width + 10000 : '100%'}
          height={workspace ? height + 10000 : '100%'}
          viewBox={
            workspace
              ? `-5000 -5000 ${width + 10000} ${height + 10000}`
              : `${originX} ${originY} ${width} ${height}`
          }
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancel}
          onDoubleClick={(e) => {
            if (penDraftRef.current) {
              e.preventDefault();
              finishPen();
            } else if (polygonDraftRef.current) {
              e.preventDefault();
              finishPolygon();
            }
          }}
          onPointerDown={(e) => {
            if (e.button === 2) return;
            if (spaceHeld.current || tool === 'pan' || e.button === 1) {
              startPan(e);
              return;
            }
            if (e.target === svgRef.current) {
              if (!preview && tool !== 'select') {
                startDraw(e);
                return;
              }
              editor.select(null);
            }
          }}
          onContextMenu={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onContextMenu?.(event, null);
          }}
        >
          <defs>
            <clipPath id={clipId}>
              {displayShape === 'circular' ? (
                <ellipse
                  cx={originX + width / 2}
                  cy={originY + height / 2}
                  rx={width / 2}
                  ry={height / 2}
                />
              ) : (
                <rect
                  x={originX}
                  y={originY}
                  width={width}
                  height={height}
                  rx={displayShape === 'rounded' ? Math.min(width, height) * 0.085 : 0}
                />
              )}
            </clipPath>
            {(screen?.elements || [])
              .map(resolve)
              .filter((element) => element.fillGradient)
              .map((element) => {
                const g = element.fillGradient!,
                  id = `gradient-${element.id.replace(/[^a-zA-Z0-9_-]/g, '')}`;
                return g.type === 'radial' ? (
                  <radialGradient key={id} id={id}>
                    {g.stops.map((stop, index) => (
                      <stop
                        key={index}
                        offset={`${stop.offset * 100}%`}
                        stopColor={stop.color}
                        stopOpacity={stop.opacity ?? 1}
                      />
                    ))}
                  </radialGradient>
                ) : (
                  <linearGradient
                    key={id}
                    id={id}
                    gradientTransform={`rotate(${g.angle ?? 0} .5 .5)`}
                  >
                    {g.stops.map((stop, index) => (
                      <stop
                        key={index}
                        offset={`${stop.offset * 100}%`}
                        stopColor={stop.color}
                        stopOpacity={stop.opacity ?? 1}
                      />
                    ))}
                  </linearGradient>
                );
              })}
          </defs>
          {!workspace && (
            <g clipPath={`url(#${clipId})`}>
              <rect
                x={originX}
                y={originY}
                width={width}
                height={height}
                fill={displayFill}
                pointerEvents="none"
              />
            </g>
          )}
          <g data-display-content clipPath={preview ? `url(#${clipId})` : undefined}>
            {renderElements.filter(effectivelyVisible).map((element) => {
              const visual = resolve(element);
              const isSelected = selectedIds.includes(element.id) && !preview;
              const isPrimary = selected === element.id && !preview;
              const focusable =
                preview &&
                (visual.type === 'button' ||
                  visual.interactions?.some(
                    (flow) => flow.trigger === 'focus' || flow.trigger === 'tap',
                  ));
              const hs = 8 / zoom;
              return (
                <g
                  key={element.id}
                  data-element-type={visual.type}
                  tabIndex={focusable ? 0 : undefined}
                  onFocus={(event) => {
                    if (focusable && event.target === event.currentTarget)
                      fireInteraction(visual, 'focus');
                  }}
                  onKeyDown={(event) => {
                    if (focusable && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault();
                      event.stopPropagation();
                      activate(visual);
                    }
                  }}
                  transform={`translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.w / 2} ${element.h / 2})`}
                  opacity={
                    effectiveOpacity(visual) *
                    (workspace || preview
                      ? 1
                      : element.x + element.w < 0 ||
                          element.y + element.h < 0 ||
                          element.x > width ||
                          element.y > height
                        ? 0.48
                        : 1)
                  }
                  onPointerDown={(e) => {
                    if (e.button === 2) return;
                    if (!preview && (tool === 'pan' || spaceHeld.current)) {
                      startPan(e);
                      return;
                    }
                    if (!preview && tool !== 'select' && tool !== 'pan') {
                      startDraw(e);
                      return;
                    }
                    if (!preview && e.shiftKey) {
                      editor.toggleSelection(element.id);
                      return;
                    }
                    if (preview) {
                      suppressClick.current = false;
                      if (focusable) e.currentTarget.focus();
                      if (visual.interactions?.some((flow) => flow.trigger === 'swipe')) {
                        swipe.current = {
                          element: visual,
                          x: e.clientX,
                          y: e.clientY,
                          moved: false,
                        };
                        e.currentTarget.setPointerCapture(e.pointerId);
                      }
                      activePress.current = visual;
                      fireInteraction(visual, 'press');
                      longPressTimer.current = window.setTimeout(() => {
                        if (activePress.current?.id === visual.id)
                          fireInteraction(visual, 'longPress');
                      }, 550);
                      if (visual.type === 'slider' && visual.variable) {
                        slider.current = element.id;
                        svgRef.current?.setPointerCapture(e.pointerId);
                        onPointerMove(e as unknown as React.PointerEvent<SVGSVGElement>);
                      }
                      if (visual.type === 'carousel') {
                        const index = wheelIndexFromValue(
                          (visual.variable
                            ? useEditor.getState().runtimeVariables[visual.variable]
                            : undefined) ??
                            variableValue(visual) ??
                            carouselIndex[element.id] ??
                            0,
                          visual.carouselItems?.length || 5,
                        );
                        carouselDrag.current = {
                          id: element.id,
                          y: e.clientY,
                          index,
                          lastIndex: index,
                          moved: false,
                        };
                        svgRef.current?.setPointerCapture(e.pointerId);
                      }
                      return;
                    }
                    startTransform(e, element, 'move');
                  }}
                  onContextMenu={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    onContextMenu?.(event, element.id);
                  }}
                  onDoubleClick={(event) => {
                    if (preview || effectivelyLocked(element)) return;
                    if (
                      tool === 'nodes' &&
                      selected === element.id &&
                      element.type === 'path' &&
                      visual.pathNodes
                    ) {
                      const point = nodeLocal(event, visual);
                      if (point) {
                        const result = insertPathNode(
                          visual.pathNodes,
                          point,
                          visual.closed,
                          12 /
                            zoom /
                            Math.max(
                              0.0001,
                              Math.min(Math.abs(visual.scaleX), Math.abs(visual.scaleY)),
                            ),
                        );
                        if (result) {
                          updateVector(element.id, {
                            pathNodes: result.nodes,
                            pathData: pathFromNodes(result.nodes, visual.closed),
                          });
                          setSelectedPoint({ id: element.id, index: result.index, kind: 'path' });
                        }
                      }
                      event.preventDefault();
                      event.stopPropagation();
                      return;
                    }
                    if (
                      tool === 'nodes' &&
                      selected === element.id &&
                      element.type === 'polygon' &&
                      visual.polygonPoints
                    ) {
                      const point = polygonLocal(event, visual);
                      if (point) {
                        const result = insertPolygonPoint(visual.polygonPoints, point, 12 / zoom);
                        if (result) {
                          updateVector(element.id, { polygonPoints: result.points });
                          setSelectedPoint({
                            id: element.id,
                            index: result.index,
                            kind: 'polygon',
                          });
                        }
                      }
                      event.preventDefault();
                      event.stopPropagation();
                      return;
                    }
                    if (
                      element.type === 'path' ||
                      element.type === 'polygon' ||
                      element.type === 'line' ||
                      element.type === 'arc'
                    ) {
                      event.preventDefault();
                      event.stopPropagation();
                      editor.select(element.id);
                      onToolChange?.('nodes');
                    }
                  }}
                  onClick={() => {
                    if (preview) {
                      if (suppressClick.current) {
                        suppressClick.current = false;
                        return;
                      }
                      activate(visual);
                    }
                  }}
                  onPointerEnter={() =>
                    preview && element.type === 'button' && setPressed(element.id)
                  }
                  onPointerLeave={() => preview && setPressed(null)}
                  style={{
                    cursor: preview
                      ? element.type === 'button' || element.type === 'switch'
                        ? 'pointer'
                        : 'default'
                      : 'move',
                  }}
                >
                  <g
                    transform={
                      visual.type === 'path'
                        ? `scale(${visual.scaleX} ${visual.scaleY})`
                        : undefined
                    }
                  >
                    {drawWidget(visual)}
                  </g>
                  {!preview && element.frameShape && (
                    <text
                      x={0}
                      y={-10 / zoom}
                      fontSize={11 / zoom}
                      fill={isSelected ? '#c5ef94' : '#aab6b3'}
                      style={{ cursor: 'move', userSelect: 'none' }}
                    >
                      {element.name}
                    </text>
                  )}
                  {isSelected && (
                    <g className="vector-selection">
                      <rect
                        x="0"
                        y="0"
                        width={element.w}
                        height={element.h}
                        fill="none"
                        stroke={element.designOnly ? '#b78bff' : '#b5ec64'}
                        strokeWidth="1.25"
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                      />
                      {isPrimary && tool !== 'nodes' && (
                        <>
                          <line
                            x1={element.w / 2}
                            y1="0"
                            x2={element.w / 2}
                            y2={-18 / zoom}
                            stroke="#b5ec64"
                            strokeWidth="1"
                            vectorEffect="non-scaling-stroke"
                          />
                          <circle
                            className="vector-handle rotate"
                            cx={element.w / 2}
                            cy={-23 / zoom}
                            r={5 / zoom}
                            onPointerDown={(e) => startTransform(e, element, 'rotate')}
                          />
                          {edgeHandles.map(([name, x, y, cursor]) => (
                            <rect
                              key={name}
                              className="vector-handle"
                              x={element.w * x - hs / 2}
                              y={element.h * y - hs / 2}
                              width={hs}
                              height={hs}
                              rx={1 / zoom}
                              fill="#f4f8ed"
                              stroke="#83b944"
                              strokeWidth="1"
                              vectorEffect="non-scaling-stroke"
                              style={{ cursor }}
                              onPointerDown={(e) => startTransform(e, element, 'resize', name)}
                            />
                          ))}
                        </>
                      )}
                    </g>
                  )}
                  {isPrimary && visual.type === 'arc' && tool === 'nodes' && (
                    <g>
                      {(() => {
                        const radius = Math.max(
                            1,
                            Math.min(visual.w, visual.h) / 2 - (visual.arcLineWidth ?? 12) / 2,
                          ),
                          point = (angle: number) => ({
                            x: visual.w / 2 + radius * Math.cos((angle * Math.PI) / 180),
                            y: visual.h / 2 + radius * Math.sin((angle * Math.PI) / 180),
                          }),
                          start = point(visual.arcStartAngle ?? 135),
                          end = point(visual.arcEndAngle ?? 45);
                        return (
                          <>
                            <circle
                              cx={visual.w / 2}
                              cy={visual.h / 2}
                              r={radius}
                              fill="none"
                              stroke="#87c8ff"
                              strokeDasharray={`${4 / zoom} ${4 / zoom}`}
                              pointerEvents="none"
                            />
                            <circle
                              cx={start.x}
                              cy={start.y}
                              r={7 / zoom}
                              fill="#f4f8ed"
                              stroke="#658d35"
                              style={{ cursor: 'crosshair' }}
                              onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                editor.beginTransaction();
                                arcDrag.current = {
                                  id: visual.id,
                                  handle: 'start',
                                  base: visual,
                                };
                                svgRef.current?.setPointerCapture(event.pointerId);
                              }}
                            />
                            <circle
                              cx={end.x}
                              cy={end.y}
                              r={7 / zoom}
                              fill="#b5ec64"
                              stroke="#384b25"
                              style={{ cursor: 'crosshair' }}
                              onPointerDown={(event) => {
                                event.preventDefault();
                                event.stopPropagation();
                                editor.beginTransaction();
                                arcDrag.current = { id: visual.id, handle: 'end', base: visual };
                                svgRef.current?.setPointerCapture(event.pointerId);
                              }}
                            />
                          </>
                        );
                      })()}
                    </g>
                  )}
                  {isPrimary && visual.type === 'line' && tool === 'nodes' && (
                    <g>
                      {(() => {
                        const m = lineMetrics(visual),
                          cx = (m.startX + m.endX) / 2,
                          cy = (m.startY + m.endY) / 2,
                          curve = visual.lineCurve || 0,
                          nx = -(m.endY - m.startY) / (m.length || 1),
                          ny = (m.endX - m.startX) / (m.length || 1);
                        return (
                          <>
                            <line
                              x1={m.startX}
                              y1={m.startY}
                              x2={m.endX}
                              y2={m.endY}
                              stroke="#87c8ff"
                              strokeDasharray={`${3 / zoom} ${3 / zoom}`}
                            />
                            <circle
                              cx={m.startX}
                              cy={m.startY}
                              r={5 / zoom}
                              fill="#f8faf6"
                              stroke="#658d35"
                              onPointerDown={(event) => startLineDrag(event, visual, 'start')}
                            />
                            <circle
                              cx={m.endX}
                              cy={m.endY}
                              r={5 / zoom}
                              fill="#f8faf6"
                              stroke="#658d35"
                              onPointerDown={(event) => startLineDrag(event, visual, 'end')}
                            />
                            <circle
                              cx={cx + nx * curve}
                              cy={cy + ny * curve}
                              r={5 / zoom}
                              fill="#87c8ff"
                              stroke="#244f68"
                              onPointerDown={(event) => startLineDrag(event, visual, 'curve')}
                            />
                          </>
                        );
                      })()}
                    </g>
                  )}
                  {isPrimary &&
                    visual.type === 'polygon' &&
                    tool === 'nodes' &&
                    visual.polygonPoints && (
                      <g>
                        {visual.polygonPoints.map((point, index) => (
                          <circle
                            key={index}
                            cx={point.x}
                            cy={point.y}
                            r={5 / zoom}
                            fill={
                              selectedPoint?.id === visual.id &&
                              selectedPoint.kind === 'polygon' &&
                              selectedPoint.index === index
                                ? '#b5ec64'
                                : '#f8faf6'
                            }
                            stroke="#658d35"
                            strokeWidth={1 / zoom}
                            style={{ cursor: 'move' }}
                            onPointerDown={(event) => {
                              setSelectedPoint({ id: visual.id, index, kind: 'polygon' });
                              startPolygonDrag(event, visual, index);
                            }}
                          />
                        ))}
                      </g>
                    )}
                  {isPrimary && visual.type === 'path' && tool === 'nodes' && visual.pathNodes && (
                    <g transform={`scale(${visual.scaleX} ${visual.scaleY})`}>
                      {visual.pathNodes.map((node, index) => (
                        <g key={index}>
                          <line
                            x1={node.inX}
                            y1={node.inY}
                            x2={node.outX}
                            y2={node.outY}
                            stroke="#87c8ff"
                            strokeWidth={1 / zoom}
                          />
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={node.inX}
                            y2={node.inY}
                            stroke="#87c8ff"
                            strokeWidth={1 / zoom}
                          />
                          <line
                            x1={node.x}
                            y1={node.y}
                            x2={node.outX}
                            y2={node.outY}
                            stroke="#87c8ff"
                            strokeWidth={1 / zoom}
                          />
                          <circle
                            cx={node.inX}
                            cy={node.inY}
                            r={4 / zoom}
                            fill="#fff"
                            stroke="#4c94d4"
                            onPointerDown={(event) => startNodeDrag(event, visual, index, 'in')}
                          />
                          <circle
                            cx={node.outX}
                            cy={node.outY}
                            r={4 / zoom}
                            fill="#fff"
                            stroke="#4c94d4"
                            onPointerDown={(event) => startNodeDrag(event, visual, index, 'out')}
                          />
                          <circle
                            cx={node.x}
                            cy={node.y}
                            r={5 / zoom}
                            fill={
                              selectedPoint?.id === visual.id &&
                              selectedPoint.kind === 'path' &&
                              selectedPoint.index === index
                                ? '#b5ec64'
                                : '#f8faf6'
                            }
                            stroke="#203023"
                            onPointerDown={(event) => {
                              setSelectedPoint({ id: visual.id, index, kind: 'path' });
                              startNodeDrag(event, visual, index, 'anchor');
                            }}
                            onDoubleClick={(event) => {
                              event.stopPropagation();
                              const nodes = visual.pathNodes!.map((node, i) =>
                                i === index
                                  ? setNodeHandleMode(
                                      node,
                                      (node.handleMode ?? (node.smooth ? 'mirrored' : 'corner')) ===
                                        'corner'
                                        ? 'mirrored'
                                        : 'corner',
                                    )
                                  : node,
                              );
                              updateVector(visual.id, {
                                pathNodes: nodes,
                                pathData: pathFromNodes(nodes, visual.closed),
                              });
                            }}
                          />
                        </g>
                      ))}
                    </g>
                  )}
                </g>
              );
            })}
          </g>
          {drawPreview && (
            <g pointerEvents="none">
              {drawPreview.tool === 'rect' ? (
                <rect
                  x={Math.min(drawPreview.start.x, drawPreview.current.x)}
                  y={Math.min(drawPreview.start.y, drawPreview.current.y)}
                  width={Math.abs(drawPreview.start.x - drawPreview.current.x)}
                  height={Math.abs(drawPreview.start.y - drawPreview.current.y)}
                  fill="#95ca4c33"
                  stroke="#b5ec64"
                  strokeDasharray="4 3"
                />
              ) : drawPreview.tool === 'ellipse' ? (
                <ellipse
                  cx={(drawPreview.start.x + drawPreview.current.x) / 2}
                  cy={(drawPreview.start.y + drawPreview.current.y) / 2}
                  rx={Math.abs(drawPreview.start.x - drawPreview.current.x) / 2}
                  ry={Math.abs(drawPreview.start.y - drawPreview.current.y) / 2}
                  fill="#95ca4c33"
                  stroke="#b5ec64"
                  strokeDasharray="4 3"
                />
              ) : (
                <line
                  x1={drawPreview.start.x}
                  y1={drawPreview.start.y}
                  x2={drawPreview.current.x}
                  y2={drawPreview.current.y}
                  stroke="#b5ec64"
                  strokeWidth={2 / zoom}
                />
              )}
            </g>
          )}
          {penDraft && (
            <g pointerEvents="none">
              <path
                d={pathFromNodes(
                  penCursor
                    ? [
                        ...penDraft,
                        {
                          x: penCursor.x,
                          y: penCursor.y,
                          inX: penCursor.x,
                          inY: penCursor.y,
                          outX: penCursor.x,
                          outY: penCursor.y,
                          smooth: false,
                        },
                      ]
                    : penDraft,
                )}
                fill="none"
                stroke="#b5ec64"
                strokeWidth={2 / zoom}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {penDraft.map((node, index) => (
                <circle
                  key={index}
                  cx={node.x}
                  cy={node.y}
                  r={4 / zoom}
                  fill="#f4f7ee"
                  stroke="#658d35"
                  strokeWidth={1 / zoom}
                />
              ))}
            </g>
          )}
          {polygonDraft && (
            <g pointerEvents="none">
              <polyline
                points={[...polygonDraft, ...(penCursor ? [penCursor] : [])]
                  .map((p) => `${p.x},${p.y}`)
                  .join(' ')}
                fill="none"
                stroke="#b5ec64"
                strokeWidth={2 / zoom}
                strokeDasharray={`5 ${4 / zoom}`}
              />
              {polygonDraft.map((point, index) => (
                <circle
                  key={index}
                  cx={point.x}
                  cy={point.y}
                  r={4 / zoom}
                  fill="#f4f7ee"
                  stroke="#658d35"
                  strokeWidth={1 / zoom}
                />
              ))}
            </g>
          )}
          {guides.map((guide, index) =>
            guide.axis === 'x' ? (
              <line
                key={index}
                x1={guide.position}
                y1="0"
                x2={guide.position}
                y2={height}
                stroke="#e66cff"
                strokeWidth={1 / zoom}
                pointerEvents="none"
              />
            ) : (
              <line
                key={index}
                x1="0"
                y1={guide.position}
                x2={width}
                y2={guide.position}
                stroke="#e66cff"
                strokeWidth={1 / zoom}
                pointerEvents="none"
              />
            ),
          )}
        </svg>
      </div>
    </div>
  );
}
