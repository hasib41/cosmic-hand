export type Landmark = { x: number; y: number; z: number };
export type HandLandmarks = Landmark[];

export type Gesture = 'idle' | 'pinch' | 'fist' | 'open' | 'peace';

// Shared, mutable input state written by the hand-tracking loop and read
// by the 3D scene every animation frame. Kept outside React state so the
// renderer isn't re-rendered 60 times per second.
export type Input = {
  // Fingertip position in normalized device coordinates, -1..1. Null when
  // no hand is visible.
  cursorNdc: { x: number; y: number } | null;
  // True while the pinch is held closed.
  pinching: boolean;
  // One-shot edges set by the tracking loop and cleared by the scene.
  pinchDownEdge: boolean;
  pinchUpEdge: boolean;
  fistToggleEdge: boolean;
  resetEdge: boolean;
  // High-level label for the HUD.
  gesture: Gesture;
};
