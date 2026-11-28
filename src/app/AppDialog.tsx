'use client';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AlertCircle, HelpCircle, X } from 'lucide-react';

type Options = {
  title: string;
  message?: string;
  confirmLabel?: string;
  danger?: boolean;
  initialValue?: string;
};
type Request = Options & {
  kind: 'notice' | 'confirm' | 'prompt';
  resolve: (value: string | boolean | null) => void;
};
type DialogApi = {
  notice: (options: Options) => Promise<void>;
  confirm: (options: Options) => Promise<boolean>;
  prompt: (options: Options) => Promise<string | null>;
};
const Context = createContext<DialogApi | null>(null);
export function useAppDialog() {
  const api = useContext(Context);
  if (!api) throw new Error('AppDialogProvider is required');
  return api;
}
export function AppDialogProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<Request | null>(null),
    [value, setValue] = useState('');
  const panel = useRef<HTMLDivElement>(null),
    previous = useRef<HTMLElement | null>(null),
    pending = useRef<((value: string | boolean | null) => void) | null>(null);
  const ask = useCallback(
    (kind: Request['kind'], options: Options) =>
      new Promise<string | boolean | null>((resolve) => {
        previous.current =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        pending.current = resolve;
        setValue(options.initialValue || '');
        setRequest({ ...options, kind, resolve });
      }),
    [],
  );
  const finish = useCallback((result: string | boolean | null) => {
    const resolve = pending.current;
    pending.current = null;
    setRequest(null);
    resolve?.(result);
    queueMicrotask(() => previous.current?.focus());
  }, []);
  useEffect(() => {
    if (!request) return;
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopImmediatePropagation();
        finish(request.kind === 'confirm' ? false : null);
      } else if (event.key === 'Tab' && panel.current) {
        const focusable = Array.from(
          panel.current.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled)'),
        );
        if (!focusable.length) return;
        const first = focusable[0],
          last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', key, true);
    return () => window.removeEventListener('keydown', key, true);
  }, [request, finish]);
  const api: DialogApi = {
    notice: async (options) => {
      await ask('notice', options);
    },
    confirm: async (options) => (await ask('confirm', options)) === true,
    prompt: async (options) => {
      const answer = await ask('prompt', options);
      return typeof answer === 'string' ? answer : null;
    },
  };
  return (
    <Context.Provider value={api}>
      {children}
      {request && (
        <div className="modal-backdrop app-dialog-backdrop">
          <div
            ref={panel}
            className="modal app-dialog"
            role={request.kind === 'notice' ? 'alertdialog' : 'dialog'}
            aria-modal="true"
            aria-labelledby="app-dialog-title"
            aria-describedby={request.message ? 'app-dialog-message' : undefined}
          >
            <header className="app-dialog-header">
              <span className={`app-dialog-icon ${request.danger ? 'danger' : ''}`}>
                {request.kind === 'notice' ? <AlertCircle size={17} /> : <HelpCircle size={17} />}
              </span>
              <div>
                <h2 id="app-dialog-title">{request.title}</h2>
                {request.message && <p id="app-dialog-message">{request.message}</p>}
              </div>
              <button
                className="icon-btn"
                aria-label="Close dialog"
                onClick={() => finish(request.kind === 'confirm' ? false : null)}
              >
                <X size={15} />
              </button>
            </header>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                finish(request.kind === 'prompt' ? value.trim() : true);
              }}
            >
              {request.kind === 'prompt' && (
                <label className="app-dialog-field">
                  <span className="field-label">Name</span>
                  <input
                    autoFocus
                    className="field"
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    onFocus={(event) => event.currentTarget.select()}
                    required
                  />
                </label>
              )}
              <footer className="modal-actions">
                {request.kind !== 'notice' && (
                  <button
                    type="button"
                    className="pill-btn"
                    onClick={() => finish(request.kind === 'confirm' ? false : null)}
                  >
                    Cancel
                  </button>
                )}
                <button
                  autoFocus={request.kind !== 'prompt'}
                  type="submit"
                  className={`pill-btn ${request.danger ? 'app-dialog-danger' : 'primary'}`}
                  disabled={request.kind === 'prompt' && !value.trim()}
                >
                  {request.confirmLabel || (request.kind === 'notice' ? 'OK' : 'Continue')}
                </button>
              </footer>
            </form>
          </div>
        </div>
      )}
    </Context.Provider>
  );
}
