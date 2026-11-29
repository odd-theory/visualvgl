'use client';
import { useState } from 'react';
import { starterProject, type Project } from '@/application/project/schema';
import { useAppDialog } from './AppDialog';
import { CapabilityFields } from '../controls/CapabilityFields';

export function CreateProjectDialog({
  onClose,
  createProject,
}: {
  onClose: () => void;
  createProject: (project: Project) => Promise<void>;
}) {
  const dialog = useAppDialog();
  const [newName, setNewName] = useState('New Interface');
  const [shape, setShape] = useState<Project['display']['shape']>('circular');
  const [dim, setDim] = useState({ width: 480, height: 480 });
  const [capabilities, setCapabilities] = useState<NonNullable<Project['display']['capabilities']>>(
    {},
  );
  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ maxHeight: 'calc(100vh - 32px)', overflowY: 'auto' }}>
        <h2>Create a display project</h2>
        <p>Set a project name and target screen profile.</p>
        <label className="field-label">Project name</label>
        <input className="field" value={newName} onChange={(e) => setNewName(e.target.value)} />
        <div className="field-row" style={{ marginTop: 12 }}>
          <div>
            <label className="field-label">Width (px)</label>
            <input
              className="field"
              type="number"
              value={dim.width}
              onChange={(e) => setDim({ ...dim, width: +e.target.value })}
            />
          </div>
          <div>
            <label className="field-label">Height (px)</label>
            <input
              className="field"
              type="number"
              value={dim.height}
              onChange={(e) => setDim({ ...dim, height: +e.target.value })}
            />
          </div>
        </div>
        <label className="field-label">Display shape</label>
        <select
          className="field"
          value={shape}
          onChange={(e) => setShape(e.target.value as Project['display']['shape'])}
        >
          <option value="circular">Circular</option>
          <option value="rectangular">Rectangular</option>
          <option value="rounded">Rounded rectangle</option>
        </select>
        <CapabilityFields value={capabilities} onChange={setCapabilities} />
        <div className="modal-actions">
          <button className="pill-btn" onClick={() => onClose()}>
            Cancel
          </button>
          <button
            className="pill-btn primary"
            onClick={() => {
              const p = {
                ...starterProject,
                name: newName,
                display: { ...starterProject.display, ...dim, shape, capabilities },
                screens: [
                  {
                    id: crypto.randomUUID(),
                    name: 'Page 1',
                    kind: 'screen' as const,
                    frameMode: 'none' as const,
                    elements: [],
                  },
                ],
                variables: [],
                components: [],
                startScreenId: undefined,
              };
              void createProject(p)
                .then(() => onClose())
                .catch((error) =>
                  dialog.notice({ title: 'Could not create project', message: String(error) }),
                );
            }}
          >
            Create project
          </button>
        </div>
      </div>
    </div>
  );
}
