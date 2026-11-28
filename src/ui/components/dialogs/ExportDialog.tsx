'use client';
import { useMemo, useState } from 'react';
import JSZip from 'jszip';
import { AlertCircle, AlertTriangle, CheckCircle2, Download, X } from 'lucide-react';
import { isDeviceScreen, type Project } from '@/application/project/schema';
import { generateLvgl } from '@/application/compiler/lvgl/exporter';
import {
  validateExport,
  type ExportDiagnostic,
} from '@/application/compiler/lvgl/exportValidation';
import { lowerPrototypeProject, prototypeTargets } from '@/application/features/prototype/targets';

function guidance(item: ExportDiagnostic): string | undefined {
  switch (item.code) {
    case 'missing-token':
      return 'Choose an existing color token or detach the color source.';
    case 'missing-binding':
      return 'Choose an existing variable in Data binding, or remove the binding.';
    case 'unsupported-binding':
      return 'Choose a compatible variable type or remove the binding.';
    case 'unsupported-trigger':
      return 'Choose a supported trigger in the layer’s Behavior section.';
    case 'unsupported-condition':
      return 'Use a numeric or boolean condition with a matching value type.';
    case 'missing-target':
      return 'Choose an existing target in the interaction editor.';
    case 'unsupported-visibility':
      return 'Target a standalone, exportable layer instead of a group or grouped layer.';
    case 'invalid-mapping':
      return 'Set distinct, finite endpoints for the input and output ranges.';
    case 'unsupported-mapping':
    case 'unsupported-format':
      return 'Bind a numeric variable to an arc or text layer, or remove the mapping or formatting.';
    case 'invalid-size':
      return 'Set a positive width and height in the geometry inspector.';
    case 'missing-start-screen':
      return 'Restore the missing starting screen in the project data.';
    case 'missing-component':
      return 'Restore the component definition or detach the instance.';
    case 'unsupported-action':
      return 'Choose a compatible variable and value in the interaction editor.';
  }
}
function warningAdvice(message: string): string | undefined {
  if (message.includes('gradient'))
    return 'Use a solid fill for this layer if you need the exported appearance to match.';
  if (message.includes('Font size'))
    return 'Use the configured LVGL default font, or integrate a matching font in the generated application.';
  if (message.includes('Rotation'))
    return 'Set rotation to 0° or implement a target-specific rendering strategy.';
  if (message.includes('Corner radius'))
    return 'Set the radius to 0 if you need the exported shape to match.';
  if (message.includes('Fill on polygon') || message.includes('Fill on closed vector path'))
    return 'Use an unfilled outline or replace the shape with a supported primitive.';
  if (message.includes('Wheel selector'))
    return 'Implement the wheel behavior in application code, or use a different control for the exported UI.';
  if (message.includes('Float binding'))
    return 'Use an integer variable or add a formatter in the generated application.';
  if (message.includes('Stroke on'))
    return 'Remove the stroke or choose a primitive whose stroke is supported.';
}
export function ExportDialog({
  project,
  onClose,
  onLocate,
}: {
  project: Project;
  onClose: () => void;
  onLocate: (screenId: string, elementId: string) => void;
}) {
  const [downloadError, setDownloadError] = useState(''),
    [busy, setBusy] = useState(false);
  const result = useMemo(() => {
    try {
      const lowered = lowerPrototypeProject(project),
        targets = prototypeTargets(project);
      const errors = validateExport(lowered).map((item) => {
        const index = lowered.screens.findIndex((screen) => screen.id === item.screenId);
        return index >= 0 ? { ...item, screenId: targets[index].pageId } : item;
      });
      if (errors.length) return { errors, warnings: [] as string[], bundle: null, problem: '' };
      const bundle = generateLvgl(project);
      return { errors, warnings: bundle.warnings, bundle, problem: '' };
    } catch (error) {
      return {
        errors: [] as ExportDiagnostic[],
        warnings: [] as string[],
        bundle: null,
        problem: error instanceof Error ? error.message : String(error),
      };
    }
  }, [project]);
  const download = async () => {
    if (!result.bundle || busy) return;
    setBusy(true);
    setDownloadError('');
    try {
      const zip = new JSZip();
      for (const [name, content] of Object.entries(result.bundle.files)) zip.file(name, content);
      const blob = await zip.generateAsync({ type: 'blob' }),
        url = URL.createObjectURL(blob),
        anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `${project.name.toLowerCase().replaceAll(' ', '-')}-lvgl.zip`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch (error) {
      setDownloadError(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };
  const blocked = !!result.problem || result.errors.length > 0;
  return (
    <div
      className="modal-backdrop"
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal export-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="export-title"
      >
        <header className="export-header">
          <div>
            <h2 id="export-title">Export LVGL source</h2>
            <p>Review the output before downloading.</p>
          </div>
          <button className="icon-btn" aria-label="Close export dialog" onClick={onClose}>
            <X size={16} />
          </button>
        </header>
        <div className="export-target">
          <span>LVGL 9.2.2</span>
          <span>{prototypeTargets(project).length} screens</span>
          <span>{project.variables.length} variables</span>
          <span>C source · integration hooks</span>
        </div>
        <div className="export-results" aria-live="polite">
          <div
            className={`export-summary ${blocked ? 'error' : result.warnings.length ? 'warning' : 'success'}`}
          >
            {blocked ? (
              <AlertCircle size={17} />
            ) : result.warnings.length ? (
              <AlertTriangle size={17} />
            ) : (
              <CheckCircle2 size={17} />
            )}
            <div>
              <strong>
                {blocked
                  ? 'Export needs attention'
                  : result.warnings.length
                    ? `${result.warnings.length} ${result.warnings.length === 1 ? 'warning' : 'warnings'} to review`
                    : 'Ready to export'}
              </strong>
              <span>
                {blocked
                  ? 'Resolve the errors below to continue.'
                  : result.warnings.length
                    ? 'The downloaded code will include the limitations listed below.'
                    : 'No diagnostics were reported by the current compiler.'}
              </span>
            </div>
          </div>
          {result.problem && (
            <div className="export-issue error">
              <strong>Could not generate source</strong>
              <p>{result.problem}</p>
            </div>
          )}
          {result.errors.map((item, index) => (
            <div className="export-issue error" key={`${item.code}-${index}`}>
              <strong>Error · {item.code.replaceAll('-', ' ')}</strong>
              <p>{item.message}</p>
              {guidance(item) && <p className="export-advice">{guidance(item)}</p>}
              {item.screenId && item.elementId && (
                <button
                  className="export-locate"
                  onClick={() => onLocate(item.screenId!, item.elementId!)}
                >
                  Show layer
                </button>
              )}
            </div>
          ))}
          {result.warnings.map((warning, index) => (
            <div className="export-issue warning" key={`${warning}-${index}`}>
              <strong>Warning</strong>
              <p>{warning}</p>
              {warningAdvice(warning) && <p className="export-advice">{warningAdvice(warning)}</p>}
            </div>
          ))}
          {downloadError && (
            <div className="export-issue error" role="alert">
              <strong>Download failed</strong>
              <p>{downloadError}</p>
            </div>
          )}
        </div>
        <footer className="modal-actions">
          <button className="pill-btn" onClick={onClose}>
            Cancel
          </button>
          <button
            className="pill-btn primary"
            disabled={blocked || busy || !result.bundle}
            onClick={download}
          >
            <Download size={13} />
            {busy
              ? 'Preparing…'
              : result.warnings.length
                ? 'Download with warnings'
                : 'Download source'}
          </button>
        </footer>
      </section>
    </div>
  );
}
