import type { HandLandmarks, Landmark } from '../types';

const WRIST = 0;
const MIDDLE_MCP = 9;
const THUMB_TIP = 4;
export const INDEX_TIP = 8;

const FINGER_TIP = { index: 8, middle: 12, ring: 16, pinky: 20 } as const;
const FINGER_PIP = { index: 6, middle: 10, ring: 14, pinky: 18 } as const;

function distance(a: Landmark, b: Landmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function isFingerExtended(lm: HandLandmarks, f: keyof typeof FINGER_TIP): boolean {
  const tip = lm[FINGER_TIP[f]];
  const pip = lm[FINGER_PIP[f]];
  const wrist = lm[WRIST];
  return distance(tip, wrist) > distance(pip, wrist) * 1.05;
}

export function pinchRatioOf(lm: HandLandmarks | undefined): number | null {
  if (!lm || lm.length < 21) return null;
  const handSize = distance(lm[WRIST], lm[MIDDLE_MCP]) || 1;
  return distance(lm[THUMB_TIP], lm[INDEX_TIP]) / handSize;
}

export function fingertipOf(lm: HandLandmarks | undefined): Landmark | null {
  if (!lm || lm.length < 21) return null;
  return lm[INDEX_TIP];
}

export function isFist(lm: HandLandmarks | undefined): boolean {
  if (!lm || lm.length < 21) return false;
  return (
    !isFingerExtended(lm, 'index') &&
    !isFingerExtended(lm, 'middle') &&
    !isFingerExtended(lm, 'ring') &&
    !isFingerExtended(lm, 'pinky')
  );
}

export function isOpenPalm(lm: HandLandmarks | undefined): boolean {
  if (!lm || lm.length < 21) return false;
  return (
    isFingerExtended(lm, 'index') &&
    isFingerExtended(lm, 'middle') &&
    isFingerExtended(lm, 'ring') &&
    isFingerExtended(lm, 'pinky')
  );
}

// Peace sign — index + middle extended, ring + pinky curled.
export function isPeaceSign(lm: HandLandmarks | undefined): boolean {
  if (!lm || lm.length < 21) return false;
  return (
    isFingerExtended(lm, 'index') &&
    isFingerExtended(lm, 'middle') &&
    !isFingerExtended(lm, 'ring') &&
    !isFingerExtended(lm, 'pinky')
  );
}

// Edge-triggered detector with hysteresis. `onThreshold` must be lower
// than `offThreshold` — the state only flips on once the signal crosses
// well below, and flips off once it rises well above.
export class EdgeLatch {
  private on = false;
  constructor(
    private readonly onThreshold: number,
    private readonly offThreshold: number,
  ) {}
  update(value: number | null): { down: boolean; up: boolean; held: boolean } {
    if (value == null) {
      const wasOn = this.on;
      this.on = false;
      return { down: false, up: wasOn, held: false };
    }
    if (!this.on && value < this.onThreshold) {
      this.on = true;
      return { down: true, up: false, held: true };
    }
    if (this.on && value > this.offThreshold) {
      this.on = false;
      return { down: false, up: true, held: false };
    }
    return { down: false, up: false, held: this.on };
  }
}

// Fires once per sustained pose: the pose must be held for `holdFrames`
// frames before a down-edge is emitted. Resets when the pose drops.
export class PoseLatch {
  private streak = 0;
  private fired = false;
  constructor(private readonly holdFrames: number) {}
  update(active: boolean): boolean {
    if (active) {
      this.streak += 1;
      if (this.streak >= this.holdFrames && !this.fired) {
        this.fired = true;
        return true;
      }
    } else {
      this.streak = 0;
      this.fired = false;
    }
    return false;
  }
}
