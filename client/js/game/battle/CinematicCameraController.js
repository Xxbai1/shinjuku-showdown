/**
 * CinematicCameraController — presentation-only camera for the intro.
 * Smooth zoom / pan / follow / focus, decaying shake, impact punch and
 * visual slowdown (FX time scale). It never touches gameplay state;
 * both clients derive targets from the same server intro snapshot, and
 * the camera fully resets to the normal battle view after the intro.
 */
export const CAMERA_CONFIG = {
  smooth: 0.055, // follow smoothing during cinematic shots
  recoverSmooth: 0.16, // return to battle view
  maxShake: 26, // px in arena space
  shakeDecay: 0.86,
  impactZoom: 0.14, // extra zoom punch on impact, decays fast
  impactDecay: 0.82,
  slowdownScale: 0.25, // FX time scale during hit-stop moments
  slowdownDecay: 0.9,
};

export class CinematicCameraController {
  constructor(config = CAMERA_CONFIG) {
    this.config = config;
    this.reset();
  }

  reset() {
    this.zoom = 1;
    this.cx = 1280;
    this.cy = 360;
    this.shake = 0;
    this.impact = 0;
    this.slowdown = 0; // 0 = normal, 1 = full visual slowdown
    this.shakeSeed = 0;
  }

  /** Queue a decaying shake (arena px). Bounded, never continuous. */
  addShake(amount) {
    this.shake = Math.min(this.config.maxShake, this.shake + amount);
  }

  /** Impact: zoom punch + shake + brief visual slowdown. */
  addImpact(strength = 1) {
    this.impact = Math.min(1, this.impact + strength);
    this.addShake(14 * strength);
    this.slowdown = Math.min(1, this.slowdown + 0.9 * strength);
  }

  /** FX time multiplier (1 normal -> slowdownScale at full slowdown). */
  get timeScale() {
    return 1 - this.slowdown * (1 - this.config.slowdownScale);
  }

  /**
   * Advance toward target {zoom, cx, cy}; returns the transform to apply
   * to world layers: screen = offset + (point*zoom + t) * viewScale.
   */
  update(target, cinematic) {
    const k = cinematic ? this.config.smooth : this.config.recoverSmooth;
    this.zoom += (target.zoom - this.zoom) * k;
    this.cx += (target.cx - this.cx) * k;
    this.cy += (target.cy - this.cy) * k;
    if (!cinematic && Math.abs(this.zoom - 1) < 0.002
      && Math.abs(this.cx - 1280) < 1 && Math.abs(this.cy - 360) < 1) {
      this.zoom = 1; this.cx = 1280; this.cy = 360;
    }
    this.shake *= this.config.shakeDecay;
    if (this.shake < 0.05) this.shake = 0;
    this.impact *= this.config.impactDecay;
    if (this.impact < 0.01) this.impact = 0;
    this.slowdown *= this.config.slowdownDecay;
    if (this.slowdown < 0.01) this.slowdown = 0;

    this.shakeSeed += 1;
    const zoom = this.zoom + this.impact * this.config.impactZoom;
    // Deterministic pseudo-random shake offsets (bounded by amplitude).
    const sx = Math.sin(this.shakeSeed * 12.9898) * this.shake;
    const sy = Math.cos(this.shakeSeed * 78.233) * this.shake * 0.7;
    return {
      zoom,
      tx: 640 - this.cx * zoom + sx, // 640 = viewport half-width
      ty: 360 - this.cy * zoom + sy,
    };
  }
}
