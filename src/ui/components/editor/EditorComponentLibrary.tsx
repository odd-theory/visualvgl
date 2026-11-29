'use client';
import { Download, FolderOpen, Trash2 } from 'lucide-react';
import {
  detachComponentInstance,
  removeComponent,
} from '@/application/features/components/componentLibrary';
import { useComponentLibrary } from '../../hooks/useComponentLibrary';
export function EditorComponentLibrary() {
  const {
    state,
    dialog,
    project,
    screenId,
    selected,
    element,
    componentFileRef,
    saveSelectedComponent,
    updateComponentFromSelection,
    addComponentInstance,
    placeComponentSource,
    importComponent,
    exportComponent,
  } = useComponentLibrary();
  return (
    <>
      <div className="section-title">
        Components{' '}
        <button
          className="icon-btn"
          title="Import component"
          onClick={() => componentFileRef.current?.click()}
        >
          <FolderOpen size={12} />
        </button>
        <input
          ref={componentFileRef}
          hidden
          type="file"
          accept=".json,.vglcomponent.json"
          onChange={(e) => e.target.files?.[0] && importComponent(e.target.files[0])}
        />
      </div>
      <div style={{ padding: '2px 9px 8px' }}>
        <button
          className="widget-btn"
          style={{ width: '100%', justifyContent: 'center' }}
          disabled={!selected}
          onClick={element?.componentId ? updateComponentFromSelection : saveSelectedComponent}
        >
          {element?.componentId ? 'Update component from instance' : 'Save selection as component'}
        </button>
        {element?.componentId && (
          <button
            className="widget-btn"
            style={{ width: '100%', justifyContent: 'center', marginTop: 5 }}
            onClick={() => state.mutate((p) => detachComponentInstance(p, screenId, element.id))}
          >
            Detach instance
          </button>
        )}
        {project.components.length === 0 && (
          <p className="component-empty">Select layers and save them here to reuse them.</p>
        )}
        {project.components.length > 0 && (
          <p className="component-empty">
            Click a component to add an instance. Use ◇ to edit its source outside the display, then
            select its root and update the component.
          </p>
        )}
        {project.components.map((c) => (
          <div className="layer-row" key={c.id}>
            <button
              className="name"
              style={{ background: 'none', border: 0, textAlign: 'left', color: 'inherit' }}
              onClick={() => addComponentInstance(c)}
              title="Add an instance to the canvas"
            >
              {c.name}
            </button>
            <button
              className="icon-btn component-source-button"
              title="Place or locate source on canvas"
              aria-label={`Edit ${c.name} source`}
              onClick={() => placeComponentSource(c)}
            >
              ◇
            </button>
            <button
              className="icon-btn"
              title="Rename component"
              aria-label={`Rename ${c.name}`}
              onClick={async () => {
                const name = await dialog.prompt({
                  title: 'Rename component',
                  initialValue: c.name,
                  confirmLabel: 'Rename',
                });
                if (name)
                  state.mutate((p) => ({
                    ...p,
                    components: p.components.map((item) =>
                      item.id === c.id
                        ? { ...item, name, element: { ...item.element, name } }
                        : item,
                    ),
                  }));
              }}
            >
              <span aria-hidden="true">✎</span>
            </button>
            <button
              className="icon-btn"
              title="Export component JSON"
              onClick={() => exportComponent(c)}
            >
              <Download size={12} />
            </button>
            <button
              className="icon-btn"
              title="Remove component"
              onClick={async () => {
                if (
                  !(await dialog.confirm({
                    title: `Remove ${c.name}?`,
                    message:
                      'Instances will be detached. Source layers will be removed from the canvas.',
                    confirmLabel: 'Remove component',
                    danger: true,
                  }))
                )
                  return;
                try {
                  state.mutate((p) => removeComponent(p, c.id));
                } catch (error) {
                  void dialog.notice({
                    title: 'Cannot remove component',
                    message: error instanceof Error ? error.message : String(error),
                  });
                }
              }}
            >
              <Trash2 size={12} />
            </button>
          </div>
        ))}
      </div>
    </>
  );
}
