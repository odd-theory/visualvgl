'use client';
import { ArrowRight, MousePointer2, Plus } from 'lucide-react';
import { Element, Project, isDeviceScreen } from '@/application/project/schema';
import { findPrototypeTarget } from '@/application/features/prototype/targets';
import { InteractionEditor } from './InteractionEditor';

export function PrototypePanel({
  project,
  screenId,
  element,
  onChange,
  onActionChange,
}: {
  project: Project;
  screenId: string;
  element?: Element;
  onChange: (flows: NonNullable<Element['interactions']>) => void;
  onActionChange: (action: string) => void;
}) {
  const screen = project.screens.find((item) => item.id === screenId);
  const routeRows = project.screens.flatMap((page) =>
    page.elements
      .filter((layer) => !layer.designOnly)
      .flatMap((layer) => {
        const legacyTarget =
          layer.type === 'button'
            ? project.screens.find((target) => target.name === layer.action)
            : undefined;
        const routes = [
          ...(legacyTarget ? [{ label: 'Click', target: legacyTarget.name }] : []),
          ...(layer.interactions || []).flatMap((flow) =>
            flow.actions.flatMap((action) =>
              action.type === 'navigate'
                ? [
                    {
                      label: flow.trigger,
                      target:
                        findPrototypeTarget(project, action.screenId, action.frameId)?.name ||
                        'Missing frame',
                    },
                  ]
                : [],
            ),
          ),
        ];
        return routes.map((route, index) => ({
          source: layer.name,
          sourcePage: page.name,
          ...route,
          key: `${layer.id}-${index}`,
        }));
      }),
  );
  return (
    <div className="prototype-panel">
      <section className="inspector-section">
        <div className="inspector-heading">Prototype connections</div>
        <p className="prototype-help">
          Every screen appears on the prototype canvas. Drag a connector from a layer row to a
          destination screen to add a tap navigation flow. Select any layer to edit triggers,
          conditions, and actions.
        </p>
        {routeRows.length ? (
          routeRows.map((route) => (
            <div className="prototype-route" key={route.key}>
              <span>
                {route.sourcePage} · {route.source}
              </span>
              <ArrowRight size={12} />
              <span>
                {route.label} → {route.target}
              </span>
            </div>
          ))
        ) : (
          <div className="prototype-empty">
            <MousePointer2 size={16} />
            <span>No screen connections yet. Add a tap interaction and navigate to a screen.</span>
          </div>
        )}
      </section>
      {element ? (
        <section className="inspector-section">
          <div className="inspector-heading">{element.name} interactions</div>
          {element.type === 'button' && (
            <>
              <label className="field-label">Legacy page navigation</label>
              <select
                className="field"
                value={element.action || ''}
                onChange={(event) => onActionChange(event.target.value)}
              >
                <option value="">No default navigation</option>
                {project.screens
                  .filter((page) => page.id !== screenId && !!findPrototypeTarget(project, page.id))
                  .map((page) => (
                    <option value={page.name} key={page.id}>
                      {page.name}
                    </option>
                  ))}
              </select>
            </>
          )}
          <InteractionEditor
            element={element}
            project={project}
            screenId={screenId}
            onChange={onChange}
          />
        </section>
      ) : (
        <div className="prototype-empty">
          <Plus size={15} />
          <span>Select a layer to add tap, press, value, or hardware interactions.</span>
        </div>
      )}
      {screen && (
        <section className="inspector-section">
          <div className="inspector-heading">Current screen</div>
          <div className="prototype-screen">
            <span className="screen-dot" />
            {screen.name}
            <span className="prototype-count">{screen.elements.length} layers</span>
          </div>
        </section>
      )}
    </div>
  );
}
