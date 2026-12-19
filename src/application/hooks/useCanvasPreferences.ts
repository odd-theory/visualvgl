import { useEffect, useState } from 'react';

/** Restore optional canvas preferences without preventing the editor from loading. */
export function useCanvasPreferences() {
  const [canvasColor, setCanvasColor] = useState('#101214');
  const [showDots, setShowDots] = useState(false);

  useEffect(() => {
    try {
      const data: unknown = JSON.parse(localStorage.getItem('visualvgl.canvasPreferences') || '{}');
      if (!data || typeof data !== 'object') return;
      if ('color' in data && typeof data.color === 'string' && /^#[0-9a-f]{6}$/i.test(data.color))
        setCanvasColor(data.color);
      if ('dots' in data && typeof data.dots === 'boolean') setShowDots(data.dots);
    } catch {
      // Invalid preferences are ignored so the editor can still load.
    }
  }, []);
  return { canvasColor, setCanvasColor, showDots, setShowDots };
}
