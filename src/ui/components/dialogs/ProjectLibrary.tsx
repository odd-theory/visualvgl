'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, FolderOpen, Pencil, Trash2, X } from 'lucide-react';
import { listLocalProjects, type LocalProject } from '@/application/persistence/persistence';
import { useAppDialog } from './AppDialog';

export function ProjectLibrary({
  activeId,
  onOpen,
  onDuplicate,
  onRename,
  onDelete,
  onClose,
}: {
  activeId: string | null;
  onOpen: (id: string) => Promise<void>;
  onDuplicate: (id: string) => Promise<void>;
  onRename: (id: string, name: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onClose: () => void;
}) {
  const closeButton = useRef<HTMLButtonElement>(null);
  const dialog = useAppDialog(),
    [projects, setProjects] = useState<LocalProject[]>([]),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  const refresh = useCallback(async () => {
    try {
      setProjects(await listLocalProjects());
      setError('');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  }, []);
  useEffect(() => {
    void refresh();
    closeButton.current?.focus();
  }, [refresh]);
  const run = async (action: () => Promise<void>, close = false) => {
    setBusy(true);
    setError('');
    try {
      await action();
      if (close) onClose();
      else await refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget && !busy) onClose();
      }}
    >
      <section
        className="modal library-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="library-title"
        onKeyDown={(event) => {
          if (event.key === 'Escape' && !busy) {
            event.preventDefault();
            event.stopPropagation();
            onClose();
          }
        }}
      >
        <header className="library-header">
          <div>
            <h2 id="library-title">Local projects</h2>
            <p>Projects are stored in this browser.</p>
          </div>
          <button
            ref={closeButton}
            className="icon-btn"
            aria-label="Close project library"
            onClick={onClose}
          >
            <X size={15} />
          </button>
        </header>
        {error && (
          <div className="diagnostics" role="alert">
            {error}
          </div>
        )}
        <div className="library-list">
          {projects.length ? (
            projects.map((project) => (
              <div className="library-item" key={project.id}>
                <div className="library-item-info">
                  <strong>{project.name}</strong>
                  <span>
                    {project.id === activeId ? 'Currently open · ' : ''}Saved{' '}
                    {new Date(project.updatedAt).toLocaleString()}
                  </span>
                </div>
                <button
                  className="icon-btn"
                  disabled={busy || project.id === activeId}
                  title="Open project"
                  aria-label={`Open ${project.name}`}
                  onClick={() => run(() => onOpen(project.id), true)}
                >
                  <FolderOpen size={14} />
                </button>
                <button
                  className="icon-btn"
                  disabled={busy}
                  title="Rename project"
                  aria-label={`Rename ${project.name}`}
                  onClick={async () => {
                    const name = await dialog.prompt({
                      title: 'Rename project',
                      initialValue: project.name,
                      confirmLabel: 'Rename',
                    });
                    if (name && name !== project.name) void run(() => onRename(project.id, name));
                  }}
                >
                  <Pencil size={14} />
                </button>
                <button
                  className="icon-btn"
                  disabled={busy}
                  title="Duplicate project"
                  aria-label={`Duplicate ${project.name}`}
                  onClick={() => run(() => onDuplicate(project.id), true)}
                >
                  <Copy size={14} />
                </button>
                <button
                  className="icon-btn"
                  disabled={busy}
                  title="Delete project"
                  aria-label={`Delete ${project.name}`}
                  onClick={async () => {
                    if (
                      await dialog.confirm({
                        title: `Delete ${project.name}?`,
                        message:
                          'This removes the project from this browser. Export a JSON copy first if you want to keep it.',
                        confirmLabel: 'Delete project',
                        danger: true,
                      })
                    )
                      void run(() => onDelete(project.id));
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <p className="component-empty">No local projects yet.</p>
          )}
        </div>
        <footer className="modal-actions">
          <button className="pill-btn" onClick={onClose}>
            Done
          </button>
        </footer>
      </section>
    </div>
  );
}
