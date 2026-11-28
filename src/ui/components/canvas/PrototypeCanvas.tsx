'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, GripVertical, Link2, Plus } from 'lucide-react';
import { Element, Project } from '@/application/project/schema';

const CARD_W = 292,
  CARD_H = 460,
  STEP = 370,
  LEFT = 36,
  TOP = 36;
type Link = {
  sourceScreenId: string;
  sourceElementId: string;
  sourceIndex: number;
  targetScreenId: string;
};

export function PrototypeCanvas({
  project,
  activeScreenId,
  onSelectScreen,
  onSelectElement,
  onConnect,
  onAddScreen,
  onMoveScreen,
}: {
  project: Project;
  activeScreenId: string;
  onSelectScreen: (id: string) => void;
  onSelectElement: (screenId: string, elementId: string) => void;
  onConnect: (screenId: string, elementId: string, targetScreenId: string) => void;
  onAddScreen: () => void;
  onMoveScreen: (id: string, position: { x: number; y: number }) => void;
}) {
  const canvasRef = useRef<HTMLDivElement>(null),
    wire = useRef<{ screenId: string; elementId: string; from: { x: number; y: number } } | null>(
      null,
    );
  const moving = useRef<{
    id: string;
    x: number;
    y: number;
    origin: { x: number; y: number };
    current: { x: number; y: number };
  } | null>(null);
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  useEffect(() => {
    const cancel = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && wire.current) {
        wire.current = null;
        setCursor(null);
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    window.addEventListener('keydown', cancel);
    return () => window.removeEventListener('keydown', cancel);
  }, []);
  const connectable = (screenId: string) =>
    project.screens
      .find((screen) => screen.id === screenId)
      ?.elements.filter((element) => element.type !== 'group' && !element.designOnly) || [];
  const links: Link[] = project.screens.flatMap((screen) =>
    connectable(screen.id).flatMap((element, sourceIndex) => {
      const targets = (element.interactions || []).flatMap((flow) =>
        flow.actions.flatMap((action) => (action.type === 'navigate' ? [action.screenId] : [])),
      );
      const legacy =
        element.type === 'button'
          ? project.screens.find((target) => target.name === element.action)?.id
          : undefined;
      return [...targets, ...(legacy ? [legacy] : [])]
        .filter((targetScreenId) => project.screens.some((screen) => screen.id === targetScreenId))
        .map((targetScreenId) => ({
          sourceScreenId: screen.id,
          sourceElementId: element.id,
          sourceIndex,
          targetScreenId,
        }));
    }),
  );
  const pos = (index: number) => {
    const screen = project.screens[index];
    return screen
      ? positions[screen.id] || screen.prototypePosition || { x: LEFT + index * STEP, y: TOP }
      : { x: LEFT, y: TOP };
  };
  const findScreen = (id: string) => project.screens.findIndex((screen) => screen.id === id);
  const pathFor = (link: Link) => {
    const source = pos(findScreen(link.sourceScreenId)),
      target = pos(findScreen(link.targetScreenId)),
      fromX = source.x + CARD_W,
      fromY = source.y + 326 + link.sourceIndex * 25,
      toX = target.x,
      toY = target.y + 177;
    return `M ${fromX} ${fromY} C ${fromX + 65} ${fromY}, ${toX - 65} ${toY}, ${toX} ${toY}`;
  };
  const dimensions = {
    width: Math.max(
      800,
      LEFT * 2 + project.screens.length * STEP,
      ...project.screens.map((_, index) => pos(index).x + CARD_W + LEFT),
    ),
    height: Math.max(
      TOP * 2 + CARD_H,
      ...project.screens.map((_, index) => pos(index).y + CARD_H + TOP),
    ),
  };
  const startWire = (
    event: React.PointerEvent<HTMLButtonElement>,
    screenId: string,
    elementId: string,
    index: number,
  ) => {
    event.preventDefault();
    event.stopPropagation();
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect) return;
    wire.current = {
      screenId,
      elementId,
      from: {
        x: event.clientX - rect.left + (canvasRef.current?.scrollLeft || 0),
        y: event.clientY - rect.top + (canvasRef.current?.scrollTop || 0),
      },
    };
    setCursor(wire.current.from);
    canvasRef.current?.setPointerCapture(event.pointerId);
  };
  const moveWire = (event: React.PointerEvent<HTMLDivElement>) => {
    if (moving.current) {
      const move = moving.current;
      move.current = {
        x: Math.max(0, Math.round(move.origin.x + event.clientX - move.x)),
        y: Math.max(0, Math.round(move.origin.y + event.clientY - move.y)),
      };
      setPositions((current) => ({ ...current, [move.id]: move.current }));
      return;
    }
    if (!wire.current || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    setCursor({
      x: event.clientX - rect.left + canvasRef.current.scrollLeft,
      y: event.clientY - rect.top + canvasRef.current.scrollTop,
    });
  };
  const finishWire = (event: React.PointerEvent<HTMLDivElement>) => {
    if (moving.current) {
      const move = moving.current;
      moving.current = null;
      onMoveScreen(move.id, move.current);
      setPositions((current) => {
        const next = { ...current };
        delete next[move.id];
        return next;
      });
      if (canvasRef.current?.hasPointerCapture(event.pointerId))
        canvasRef.current.releasePointerCapture(event.pointerId);
      return;
    }
    if (!wire.current || !canvasRef.current) return;
    const drop = document
        .elementFromPoint(event.clientX, event.clientY)
        ?.closest<HTMLElement>('[data-screen-drop]'),
      target = drop?.dataset.screenDrop;
    if (target) onConnect(wire.current.screenId, wire.current.elementId, target);
    wire.current = null;
    setCursor(null);
    if (canvasRef.current.hasPointerCapture(event.pointerId))
      canvasRef.current.releasePointerCapture(event.pointerId);
  };
  const cancelWire = () => {
    if (moving.current) {
      const id = moving.current.id;
      moving.current = null;
      setPositions((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
    wire.current = null;
    setCursor(null);
  };
  return (
    <div
      className="prototype-graph"
      ref={canvasRef}
      onPointerMove={moveWire}
      onPointerUp={finishWire}
      onPointerCancel={cancelWire}
    >
      <div className="prototype-graph-canvas" style={dimensions}>
        <svg
          className="prototype-wires"
          width={dimensions.width}
          height={dimensions.height}
          aria-hidden="true"
        >
          <defs>
            <marker
              id="prototype-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="6"
              markerHeight="6"
              orient="auto-start-reverse"
            >
              <path d="M 0 0 L 10 5 L 0 10 z" fill="#96c959" />
            </marker>
          </defs>
          {links.map((link, index) => (
            <path
              key={`${link.sourceElementId}-${link.targetScreenId}-${index}`}
              d={pathFor(link)}
              fill="none"
              stroke="#86b84c"
              strokeWidth="1.8"
              markerEnd="url(#prototype-arrow)"
            />
          ))}
          {wire.current && cursor && (
            <path
              d={`M ${wire.current.from.x} ${wire.current.from.y} C ${wire.current.from.x + 60} ${wire.current.from.y}, ${cursor.x - 60} ${cursor.y}, ${cursor.x} ${cursor.y}`}
              fill="none"
              stroke="#c4ef81"
              strokeWidth="2"
              strokeDasharray="5 4"
            />
          )}
        </svg>
        {project.screens.map((screen, index) => {
          const origin = pos(index),
            layers = connectable(screen.id),
            frameWidth = screen.prototypeWidth ?? project.display.width,
            frameHeight = screen.prototypeHeight ?? project.display.height,
            frameShape = screen.prototypeShape ?? project.display.shape,
            scale = Math.min(226 / frameWidth, 226 / frameHeight),
            isActive = screen.id === activeScreenId;
          return (
            <article
              key={screen.id}
              className={`prototype-screen-card${isActive ? ' active' : ''}`}
              data-screen-drop={screen.id}
              style={{ left: origin.x, top: origin.y, width: CARD_W, height: CARD_H }}
            >
              <header>
                <button
                  title="Drag to position screen"
                  aria-label={`Move ${screen.name} on prototype canvas`}
                  style={{ cursor: 'grab', display: 'flex', marginRight: 6 }}
                  onPointerDown={(event) => {
                    event.preventDefault();
                    event.stopPropagation();
                    moving.current = {
                      id: screen.id,
                      x: event.clientX,
                      y: event.clientY,
                      origin,
                      current: origin,
                    };
                    canvasRef.current?.setPointerCapture(event.pointerId);
                  }}
                >
                  <GripVertical size={14} />
                </button>
                <button onClick={() => onSelectScreen(screen.id)} title="Edit this screen">
                  {screen.name}
                </button>
                <span>
                  {frameWidth} × {frameHeight}
                </span>
              </header>
              <button
                className="prototype-screen-preview"
                onClick={() => onSelectScreen(screen.id)}
                title={`Edit ${screen.name}`}
              >
                <svg
                  width={frameWidth * scale}
                  height={frameHeight * scale}
                  viewBox={`0 0 ${frameWidth} ${frameHeight}`}
                >
                  <defs>
                    <clipPath id={`proto-clip-${screen.id}`}>
                      <rect
                        width={frameWidth}
                        height={frameHeight}
                        rx={
                          frameShape === 'circular'
                            ? Math.min(frameWidth, frameHeight) / 2
                            : frameShape === 'rounded'
                              ? Math.min(frameWidth, frameHeight) * 0.085
                              : 0
                        }
                      />
                    </clipPath>
                  </defs>
                  <rect
                    width={frameWidth}
                    height={frameHeight}
                    fill={screen.background || '#11161a'}
                    stroke="#4a5357"
                  />
                  <g clipPath={`url(#proto-clip-${screen.id})`}>
                    {screen.elements
                      .filter((element) => element.visible && !element.designOnly)
                      .map((element) => (
                        <MiniElement
                          key={element.id}
                          element={element}
                          onSelect={() => onSelectElement(screen.id, element.id)}
                        />
                      ))}
                  </g>
                </svg>
              </button>
              <div className="prototype-layer-heading">
                <span>Layer interactions</span>
                <span>Drag ↗ to connect</span>
              </div>
              <div className="prototype-layer-list">
                {layers.length ? (
                  layers.map((element, row) => {
                    const hasFlow = (element.interactions || []).length > 0 || !!element.action;
                    return (
                      <div className="prototype-layer-row" key={element.id}>
                        <button
                          className="prototype-layer-name"
                          onClick={() => onSelectElement(screen.id, element.id)}
                          title="Select layer and edit its interactions"
                        >
                          <span>{element.name}</span>
                          {hasFlow && <Link2 size={11} />}
                        </button>
                        <button
                          className="prototype-port"
                          title={`Drag from ${element.name} to connect it to a screen`}
                          aria-label={`Create connection from ${element.name}`}
                          onPointerDown={(event) => startWire(event, screen.id, element.id, row)}
                        >
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    );
                  })
                ) : (
                  <span className="prototype-no-layers">
                    Add an element to create a connection.
                  </span>
                )}
              </div>
            </article>
          );
        })}
        <button
          className="prototype-add-screen"
          style={{ left: LEFT + project.screens.length * STEP, top: TOP + 160 }}
          onClick={onAddScreen}
        >
          <Plus size={15} /> Add screen
        </button>
      </div>
    </div>
  );
}

function MiniElement({ element, onSelect }: { element: Element; onSelect: () => void }) {
  const style = { opacity: element.opacity };
  return (
    <g
      transform={`translate(${element.x} ${element.y}) rotate(${element.rotation} ${element.w / 2} ${element.h / 2})`}
      opacity={style.opacity}
      onClick={(event) => {
        event.stopPropagation();
        onSelect();
      }}
      style={{ cursor: 'pointer' }}
    >
      {element.type === 'text' ? (
        <text
          x={element.w / 2}
          y={element.h / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fill={element.fill}
          fontSize={element.fontSize}
        >
          {element.variable ? '12.3' : element.text}
        </text>
      ) : element.type === 'line' ? (
        <path
          d={`M ${element.lineStartX ?? 0} ${element.lineStartY ?? 0} L ${element.lineEndX ?? element.w} ${element.lineEndY ?? element.h}`}
          fill="none"
          stroke={element.stroke === '#00000000' ? element.fill : element.stroke}
          strokeWidth={element.strokeWidth}
        />
      ) : element.type === 'path' ? (
        <path
          d={element.pathData || ''}
          fill={element.closed ? element.fill : 'none'}
          stroke={element.stroke}
          strokeWidth={element.strokeWidth}
        />
      ) : element.type === 'polygon' ? (
        <polygon
          points={(element.polygonPoints || []).map((point) => `${point.x},${point.y}`).join(' ')}
          fill={element.fill}
          stroke={element.stroke}
          strokeWidth={element.strokeWidth}
        />
      ) : element.type === 'arc' ? (
        <circle
          cx={element.w / 2}
          cy={element.h / 2}
          r={Math.min(element.w, element.h) * 0.4}
          fill="none"
          stroke={element.fill}
          strokeWidth={Math.max(3, element.strokeWidth)}
        />
      ) : element.type === 'switch' ? (
        <>
          <rect width={element.w} height={element.h} rx={element.h / 2} fill={element.fill} />
          <circle
            cx={element.h / 2}
            cy={element.h / 2}
            r={element.h * 0.35}
            fill={element.knobFill || '#dbe0e1'}
          />
        </>
      ) : element.type === 'circle' ? (
        <ellipse
          cx={element.w / 2}
          cy={element.h / 2}
          rx={element.w / 2}
          ry={element.h / 2}
          fill={element.fill}
          stroke={element.stroke}
        />
      ) : (
        <>
          <rect
            width={element.w}
            height={element.h}
            rx={element.radius}
            fill={element.fill}
            stroke={element.stroke}
          />
          {(element.type === 'button' || element.type === 'slider') && element.text && (
            <text
              x={element.w / 2}
              y={element.h / 2}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#101414"
              fontSize={element.fontSize}
            >
              {element.text}
            </text>
          )}
        </>
      )}
    </g>
  );
}
