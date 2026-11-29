'use client';
import { useState } from 'react';
import { useEditor } from '@/application/state/store';
import { dispatchPreviewHardwareEvent } from '@/application/features/simulation/hardwareEvents';

export function HardwareEventControls() {
  const { project, screenId, previewFrameId } = useEditor();
  const [name, setName] = useState('button_a');
  const [message, setMessage] = useState('');
  return (
    <div className="sim-variable">
      <label htmlFor="simulation-hardware-event">Hardware event</label>
      <div className="flow-row">
        <input
          id="simulation-hardware-event"
          className="field small-field"
          value={name}
          maxLength={128}
          onChange={(event) => setName(event.target.value)}
        />
        <button
          className="pill-btn"
          disabled={!name}
          onClick={() => {
            const count = dispatchPreviewHardwareEvent(project, screenId, previewFrameId, name);
            setMessage(
              count
                ? `Sent to ${count} interaction${count === 1 ? '' : 's'}.`
                : 'No matching interactions on this screen.',
            );
          }}
        >
          Send
        </button>
      </div>
      {message && (
        <span className="field-label" role="status">
          {message}
        </span>
      )}
    </div>
  );
}
