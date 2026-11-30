'use client';

import { useEffect, useRef, useState } from 'react';
import type { StoveScene } from './stove3d-scene';

type Status = 'idle' | 'loading' | 'ready' | 'error';

const I = {
  flame: <path d="M12 22c4 0 7-2.7 7-6.6 0-3.1-2-5.6-3.6-7.3-.3 1.7-1.2 3-2.4 3.6.3-3.3-1.2-6.6-4-8.7.2 3.2-1.6 5.3-3.1 7.1C4.6 11.6 5 13.2 5 15.4 5 19.3 8 22 12 22z" />,
  tray: <><path d="M3 10h18l-2 7H5z" /><path d="M8 13h8" /></>,
  spin: <><path d="M21 12a9 9 0 1 1-3-6.7" /><path d="M21 4v5h-5" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  reset: <><path d="M3 12a9 9 0 1 0 3-6.7" /><path d="M3 4v5h5" /></>,
  expand: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  shrink: <path d="M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5" />,
};
const Svg = ({ d }: { d: React.ReactNode }) => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>
);

/**
 * Interactive 3D model of the 3-burner cooking range.
 * three.js loads only when the viewer scrolls near the viewport; until then (and if WebGL
 * is unavailable) the background-free product photo is shown instead.
 */
export function Stove3D({ poster, title = '3 burner cooking range' }: { poster?: string; title?: string }) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const apiRef = useRef<StoveScene | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [lit, setLit] = useState([false, false, false]);
  const [traysOut, setTraysOut] = useState(false);
  const [spin, setSpin] = useState(true);
  const [full, setFull] = useState(false);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let started = false;
    let visible = false;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) setSpin(false);

    const start = () => {
      started = true;
      setStatus('loading');
      import('./stove3d-scene')
        .then(({ createStoveScene }) => {
          if (disposed) return;
          const api = createStoveScene(host, { reducedMotion, onBurnersChange: setLit, onTraysChange: setTraysOut });
          apiRef.current = api;
          api.setActive(visible && !document.hidden);
          setStatus('ready');
        })
        .catch(() => { if (!disposed) setStatus('error'); });
    };

    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible && !started) start();
      apiRef.current?.setActive(visible && !document.hidden);
    }, { rootMargin: '150px' });
    io.observe(host);
    const onVis = () => apiRef.current?.setActive(visible && !document.hidden);
    const onFs = () => setFull(document.fullscreenElement === wrapRef.current);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('fullscreenchange', onFs);

    return () => {
      disposed = true;
      io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      document.removeEventListener('fullscreenchange', onFs);
      apiRef.current?.dispose();
      apiRef.current = null;
    };
  }, []);

  const api = () => apiRef.current;
  const anyLit = lit.some(Boolean);
  const ready = status === 'ready';

  return (
    <div ref={wrapRef} className={`stove3d${full ? ' is-full' : ''}`} data-state={status}>
      {poster && <img className="stove3d__poster" src={poster} alt={title} width={1600} height={1571} loading="lazy" decoding="async" />}
      <div ref={hostRef} className="stove3d__canvas" role="img" aria-label={`Interactive 3D model: ${title}. Drag to rotate.`} />

      {status === 'loading' && <div className="stove3d__loader" aria-live="polite"><span />Loading 3D model…</div>}
      {status === 'error' && <p className="stove3d__note">3D view isn’t supported on this device — showing the photo instead.</p>}

      {ready && (
        <>
          <p className="stove3d__hint"><span className="hide-touch">Drag to rotate · Ctrl + scroll to zoom</span><span className="show-touch">Swipe sideways to rotate · pinch to zoom</span> · tap a knob or tray</p>
          <div className="stove3d__burners" role="group" aria-label="Burners">
            {lit.map((on, i) => (
              <button key={i} type="button" className={`stove3d__burner${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => api()?.toggleBurner(i)}>
                <Svg d={I.flame} /><span className="sr-only">Burner </span>{i + 1}
              </button>
            ))}
          </div>
          <div className="stove3d__bar" role="toolbar" aria-label="3D viewer controls">
            <button type="button" aria-pressed={anyLit} title={anyLit ? 'Turn burners off' : 'Light all burners'} onClick={() => api()?.setAllBurners(!anyLit)}>
              <Svg d={I.flame} /><span>{anyLit ? 'Off' : 'Light'}</span>
            </button>
            <button type="button" aria-pressed={traysOut} title="Slide drip trays" onClick={() => { api()?.setTrays(!traysOut); setTraysOut(!traysOut); }}>
              <Svg d={I.tray} /><span>Trays</span>
            </button>
            <button type="button" aria-pressed={spin} title="Auto-rotate" onClick={() => { api()?.setAutoRotate(!spin); setSpin(!spin); }}>
              <Svg d={I.spin} /><span>Spin</span>
            </button>
            <span className="stove3d__sep" aria-hidden="true" />
            <button type="button" title="Zoom out" aria-label="Zoom out" onClick={() => api()?.zoom(1.2)}><Svg d={I.minus} /></button>
            <button type="button" title="Zoom in" aria-label="Zoom in" onClick={() => api()?.zoom(1 / 1.2)}><Svg d={I.plus} /></button>
            <button type="button" title="Reset view" aria-label="Reset view" onClick={() => api()?.resetView()}><Svg d={I.reset} /></button>
            <button type="button" title={full ? 'Exit full screen' : 'Full screen'} aria-label={full ? 'Exit full screen' : 'Full screen'}
              onClick={() => (full ? document.exitFullscreen() : wrapRef.current?.requestFullscreen?.())?.catch(() => {})}>
              <Svg d={full ? I.shrink : I.expand} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
