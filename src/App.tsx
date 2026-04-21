import { useCallback, useRef, useState } from 'react';
import { useHandTracking, type OnFrame } from './hooks/useHandTracking';
import { drawHand } from './utils/drawLandmarks';
import {
  EdgeLatch,
  PoseLatch,
  fingertipOf,
  isFist,
  isOpenPalm,
  isPeaceSign,
  pinchRatioOf,
} from './utils/gestures';
import { OneEuro2D } from './utils/oneEuro';
import type { Gesture, Input } from './types';
import Scene from './components/Scene';
import WebcamPIP from './components/WebcamPIP';
import HUD from './components/HUD';
import FingerCursor from './components/FingerCursor';
import './App.css';

const FIST_HOLD_FRAMES = 14;   // ≈ 230 ms at 60 fps — pause / resume orbits
const PEACE_HOLD_FRAMES = 22;  // ≈ 370 ms — reset everything

export default function App() {
  const videoRef = useRef<HTMLVideoElement>(null);
  const pipCanvasRef = useRef<HTMLCanvasElement>(null);

  // Mutable input bus consumed by the 3D scene each animation frame.
  const inputRef = useRef<Input>({
    cursorNdc: null,
    pinching: false,
    pinchDownEdge: false,
    pinchUpEdge: false,
    fistToggleEdge: false,
    resetEdge: false,
    gesture: 'idle',
  });

  const pausedRef = useRef(false);
  const [paused, setPaused] = useState(false);

  const pinchLatchRef = useRef(new EdgeLatch(0.45, 0.65));
  const fistLatchRef = useRef(new PoseLatch(FIST_HOLD_FRAMES));
  const peaceLatchRef = useRef(new PoseLatch(PEACE_HOLD_FRAMES));
  const filterRef = useRef(new OneEuro2D(1.4, 0.03, 1.0));

  const [gesture, setGesture] = useState<Gesture>('idle');
  const [grabbedMoon, setGrabbedMoon] = useState<string | null>(null);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const [fps, setFps] = useState(0);
  const fpsSamplesRef = useRef<number[]>([]);

  const handleFrame: OnFrame = useCallback((result, { video, timestamp }) => {
    // PIP skeleton overlay.
    const pip = pipCanvasRef.current;
    if (pip) {
      if (pip.width !== video.videoWidth || pip.height !== video.videoHeight) {
        pip.width = video.videoWidth;
        pip.height = video.videoHeight;
      }
      const ctx = pip.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, pip.width, pip.height);
        const hand = result.landmarks?.[0];
        if (hand) drawHand(ctx, hand, pip.width, pip.height);
      }
    }

    // Rolling 30-frame FPS for the HUD telemetry.
    const samples = fpsSamplesRef.current;
    samples.push(timestamp);
    while (samples.length > 30) samples.shift();
    if (samples.length >= 2) {
      const span = (samples[samples.length - 1] - samples[0]) / 1000;
      const hz = Math.round((samples.length - 1) / Math.max(span, 1e-3));
      if (Math.abs(hz - fps) >= 2) setFps(hz);
    }

    const hand = result.landmarks?.[0];
    const tip = fingertipOf(hand);
    const ratio = pinchRatioOf(hand);
    const input = inputRef.current;

    if (tip) {
      const s = filterRef.current.filter(tip.x, tip.y, timestamp / 1000);
      // Raw landmark space is not mirrored. Flip X so the cursor lands
      // where the user sees their finger on the mirrored preview, and
      // map to Three.js NDC (+1 right, +1 top).
      input.cursorNdc = { x: 1 - 2 * s.x, y: 1 - 2 * s.y };
      setCursor({ x: (1 - s.x) * window.innerWidth, y: s.y * window.innerHeight });
    } else {
      input.cursorNdc = null;
      filterRef.current.reset();
      setCursor(null);
    }

    const pinch = pinchLatchRef.current.update(ratio);
    if (pinch.down) input.pinchDownEdge = true;
    if (pinch.up) input.pinchUpEdge = true;
    input.pinching = pinch.held;

    const fistNow = isFist(hand);
    const openNow = isOpenPalm(hand);
    const peaceNow = isPeaceSign(hand);

    if (fistLatchRef.current.update(fistNow)) {
      pausedRef.current = !pausedRef.current;
      setPaused(pausedRef.current);
    }
    if (peaceLatchRef.current.update(peaceNow)) {
      input.resetEdge = true;
      pausedRef.current = false;
      setPaused(false);
    }

    let g: Gesture = 'idle';
    if (pinch.held) g = 'pinch';
    else if (fistNow) g = 'fist';
    else if (peaceNow) g = 'peace';
    else if (openNow) g = 'open';
    if (g !== input.gesture) {
      input.gesture = g;
      setGesture(g);
    }
  }, [fps]);

  const { status } = useHandTracking({
    videoRef,
    numHands: 1,
    onFrame: handleFrame,
  });

  return (
    <div className="app">
      <Scene
        inputRef={inputRef}
        pausedRef={pausedRef}
        onGrabbedChange={setGrabbedMoon}
      />
      <HUD
        gesture={gesture}
        paused={paused}
        grabbedMoon={grabbedMoon}
        fps={fps}
        status={status}
      />
      <WebcamPIP ref={videoRef} canvasRef={pipCanvasRef} status={status} />
      <FingerCursor
        x={cursor?.x ?? null}
        y={cursor?.y ?? null}
        pinching={gesture === 'pinch'}
      />
    </div>
  );
}
