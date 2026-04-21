# Cosmic Hand

A real-time hand-gesture orbital interface. Reach into a procedurally-lit gas-giant system and move the moons around with your bare hand.

Built with React, TypeScript, Vite, [Three.js](https://threejs.org), [`@react-three/fiber`](https://docs.pmnd.rs/react-three-fiber), `@react-three/drei`, `@react-three/postprocessing`, and [MediaPipe Tasks Vision](https://developers.google.com/mediapipe/solutions/vision/hand_landmarker).

## Run

```bash
npm install
npm run dev
```

Open the URL Vite prints (`localhost` or HTTPS — webcam access requires a secure context) and allow camera permission.

## Gestures

| Gesture | How it's detected | Effect |
|---|---|---|
| **Index fingertip** | landmark 8, One-Euro-filtered | the 3D cursor |
| **Pinch** (thumb + index) | thumb-to-index distance / hand size, hysteresis latch (close < 0.45, open > 0.65) | grab the nearest moon inside a 0.18-NDC snap radius; while held, the moon rides a ray from the camera at its captured depth |
| **Release** | pinch latch `up` edge | spring-damper (k=5.5, c=4.2, slightly underdamped) with inherited drag velocity — the moon carries momentum, overshoots, settles back into its orbit |
| **Fist** held ~230 ms | all four fingers curled | toggle global orbit pause |
| **Peace sign** held ~370 ms | index + middle extended, ring + pinky curled | reset — zero all held offsets and velocities, unpause |

## Rendering

Every surface in the scene is procedural — no texture assets.

- **Planet** — gas-giant fragment shader. Ashima simplex 3D noise → fbm, zonal-wind differential rotation (equator spins faster than poles), storm cells from an independent noise octave, wrap-lighting for a soft terminator, Fresnel-weighted atmospheric limb.
- **Atmosphere shell** — back-side additive sphere at 1.06×, Fresnel-driven opacity, sun-side brighter.
- **Moons** — four palettes (volcanic Io, icy Europa, dark Callisto, mixed Ganymede). Three fbm octaves for topography, two periodic-noise rim bands for crater-like ridges, mare/basalt darkening, Oren-Nayar-ish wrap lighting.
- **Sun** — animated flare shader drives a matching directional light in the scene.
- **Post** — mipmap bloom, subtle chromatic aberration, vignette, fog.

## Architecture

```
src/
  App.tsx                      gesture → scene wiring, FPS telemetry
  hooks/useHandTracking.ts     camera + MediaPipe lifecycle (with fallback constraints)
  utils/gestures.ts            pose tests, EdgeLatch (hysteresis), PoseLatch (held-timer)
  utils/oneEuro.ts             1€ filter for cursor smoothing
  materials/shaders.ts         noise + planet/moon/atmosphere/sun GLSL
  materials/materials.ts       ShaderMaterial factories
  components/Scene.tsx         Canvas, Sun, Planet, Moons, Effects
  components/HUD.tsx           live telemetry + gesture guide
  components/WebcamPIP.tsx     picture-in-picture camera with skeleton overlay
  components/FingerCursor.tsx  screen-space cursor dot + ring
  types.ts                     shared Input bus type (cursor, edges, gesture)
```

- The tracking loop writes to a mutable `Input` ref; the 3D scene reads it on every `useFrame` tick and consumes edge flags. React renders stay out of the 60fps path.
- Physics integration is sub-stepped at `min(dt, 0.05)` to stay stable under frame drops.
- Hand tracking retries with looser camera constraints (`{ video: true }`) if the preferred 1280×720 user-facing request fails.
