import type { Gesture } from '../types';
import type { HandTrackingStatus } from '../hooks/useHandTracking';

type Props = {
  gesture: Gesture;
  paused: boolean;
  grabbedMoon: string | null;
  fps: number;
  status: HandTrackingStatus;
};

const GESTURE_LABEL: Record<Gesture, string> = {
  idle: 'No hand',
  open: 'Open palm',
  pinch: 'Pinch',
  fist: 'Fist',
  peace: 'Peace',
};

const GESTURE_ACCENT: Record<Gesture, string> = {
  idle: 'muted',
  open: 'muted',
  pinch: 'accent',
  fist: 'warning',
  peace: 'success',
};

function Glyph({ kind }: { kind: 'pinch' | 'fist' | 'peace' | 'open' }) {
  const paths: Record<string, string> = {
    // Stylized fingertip dots — lightweight, readable at 18px.
    pinch: 'M6 12a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4M10 8v2M14 8v2',
    fist: 'M6 9h12v6H6zM9 9v-2M12 9v-2M15 9v-2',
    peace: 'M10 4v8M14 4v8M9 12h6M8 16a4 4 0 0 0 8 0',
    open: 'M8 4v10M11 3v11M14 3v11M17 5v9M7 16a5 5 0 0 0 10 0',
  };
  return (
    <svg viewBox="0 0 24 24" className="glyph" aria-hidden>
      <path d={paths[kind]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
    </svg>
  );
}

export default function HUD({ gesture, paused, grabbedMoon, fps, status }: Props) {
  const running = status === 'running';

  return (
    <>
      <header className="hud-top">
        <div className="hud-title">
          <div className="hud-eyebrow">Cosmic Hand · Orbital Interface</div>
          <div className="hud-h1">Reach into the orbit</div>
        </div>

        <div className="telemetry">
          <div className="telemetry-row">
            <span className="telemetry-key">Status</span>
            <span className={`telemetry-val telemetry-val--${running ? 'ok' : 'loading'}`}>
              <span className="t-dot" />
              {running ? 'Tracking' : status}
            </span>
          </div>
          <div className="telemetry-row">
            <span className="telemetry-key">Gesture</span>
            <span className={`telemetry-val telemetry-val--${GESTURE_ACCENT[gesture]}`}>
              {GESTURE_LABEL[gesture]}
            </span>
          </div>
          <div className="telemetry-row">
            <span className="telemetry-key">Orbit</span>
            <span className={`telemetry-val telemetry-val--${paused ? 'warning' : 'ok'}`}>
              {paused ? 'Paused' : 'Flowing'}
            </span>
          </div>
          <div className="telemetry-row">
            <span className="telemetry-key">Held</span>
            <span className={`telemetry-val ${grabbedMoon ? 'telemetry-val--accent' : 'telemetry-val--muted'}`}>
              {grabbedMoon ?? '—'}
            </span>
          </div>
          <div className="telemetry-row telemetry-row--fps">
            <span className="telemetry-key">FPS</span>
            <span className="telemetry-val telemetry-val--muted">{fps || '—'}</span>
          </div>
        </div>
      </header>

      <footer className="hud-footer" role="group" aria-label="Gesture guide">
        <div className="guide-item">
          <Glyph kind="pinch" />
          <div>
            <div className="guide-title">Pinch</div>
            <div className="guide-sub">Grab nearest moon</div>
          </div>
        </div>
        <div className="guide-divider" />
        <div className="guide-item">
          <Glyph kind="open" />
          <div>
            <div className="guide-title">Release</div>
            <div className="guide-sub">Moon springs home</div>
          </div>
        </div>
        <div className="guide-divider" />
        <div className="guide-item">
          <Glyph kind="fist" />
          <div>
            <div className="guide-title">Fist · hold</div>
            <div className="guide-sub">Pause the orbits</div>
          </div>
        </div>
        <div className="guide-divider" />
        <div className="guide-item">
          <Glyph kind="peace" />
          <div>
            <div className="guide-title">Peace · hold</div>
            <div className="guide-sub">Reset everything</div>
          </div>
        </div>
      </footer>
    </>
  );
}
