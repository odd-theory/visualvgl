'use client';
import { ZoomIn, ZoomOut } from 'lucide-react';
import type { Project } from '@/application/project/schema';
import type { DrawTool } from '@/application/types/editor';

type Props = {
  screen: Project['screens'][number] | undefined;
  display: Project['display'];
  preview: boolean;
  tool: DrawTool;
  zoom: number;
  onZoom: (value: number) => void;
};
export function EditorStatusBar({ screen, display, preview, tool, zoom, onZoom }: Props) {
  return (
    <footer className="statusbar">
      <span>
        {screen?.kind === 'workspace'
          ? 'Design workspace'
          : `${display.width} × ${display.height} px · ${display.shape} display`}
      </span>
      <span>
        {preview
          ? 'Simulation running'
          : tool === 'path'
            ? 'Pen · click anchors, drag handles, tap last point or Escape to finish'
            : tool === 'polygon'
              ? 'Polygon · click vertices, tap last point or Escape to finish'
              : tool === 'nodes'
                ? 'Nodes · 1 corner, 2 aligned, 3 mirrored, 4 straighten next segment · Shift snaps · Alt breaks'
                : `${screen?.elements.length || 0} layers`}
      </span>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
        <button className="icon-btn" onClick={() => onZoom(Math.max(0.25, zoom - 0.1))}>
          <ZoomOut size={13} />
        </button>
        <span>{Math.round(zoom * 100)}%</span>
        <button className="icon-btn" onClick={() => onZoom(Math.min(1.5, zoom + 0.1))}>
          <ZoomIn size={13} />
        </button>
      </div>
    </footer>
  );
}
