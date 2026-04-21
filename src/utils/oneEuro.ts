// One-Euro filter: low-pass whose cutoff rises with velocity, so you get
// smooth output when still and low lag when moving fast. Great for
// hand-tracked cursors where jitter is visible at rest.
// Ref: Casiez et al., "1€ Filter", CHI 2012.

function alpha(cutoff: number, dt: number): number {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
}

class OneEuro1D {
  private minCutoff: number;
  private beta: number;
  private dCutoff: number;
  private x: number | null = null;
  private dx = 0;
  private lastT = 0;

  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
  }

  filter(value: number, tSeconds: number): number {
    if (this.x === null) {
      this.x = value;
      this.lastT = tSeconds;
      return value;
    }
    const dt = Math.max(1e-3, tSeconds - this.lastT);
    this.lastT = tSeconds;

    const dxRaw = (value - this.x) / dt;
    const aD = alpha(this.dCutoff, dt);
    this.dx = aD * dxRaw + (1 - aD) * this.dx;

    const cutoff = this.minCutoff + this.beta * Math.abs(this.dx);
    const aX = alpha(cutoff, dt);
    this.x = aX * value + (1 - aX) * this.x;
    return this.x;
  }

  reset(): void {
    this.x = null;
    this.dx = 0;
  }
}

export class OneEuro2D {
  private readonly fx: OneEuro1D;
  private readonly fy: OneEuro1D;

  constructor(minCutoff = 1.2, beta = 0.02, dCutoff = 1.0) {
    this.fx = new OneEuro1D(minCutoff, beta, dCutoff);
    this.fy = new OneEuro1D(minCutoff, beta, dCutoff);
  }

  filter(x: number, y: number, tSeconds: number): { x: number; y: number } {
    return { x: this.fx.filter(x, tSeconds), y: this.fy.filter(y, tSeconds) };
  }

  reset(): void {
    this.fx.reset();
    this.fy.reset();
  }
}
