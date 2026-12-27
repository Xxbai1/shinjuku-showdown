/**
 * Synthesized sound effects (no audio assets needed yet).
 * Whooshes, impacts, blocks, dashes and the KO boom via WebAudio.
 */
class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  ensure() {
    if (!this.ctx) {
      const AudioCtor = window.AudioContext || window.webkitAudioContext;
      if (AudioCtor) this.ctx = new AudioCtor();
    }
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
    return this.ctx;
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  #noise(duration, filterFrom, filterTo, gainValue, type = 'bandpass') {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * duration, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(filterFrom, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(Math.max(40, filterTo), ctx.currentTime + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    source.connect(filter).connect(gain).connect(ctx.destination);
    source.start();
  }

  #tone(freqFrom, freqTo, duration, gainValue, type = 'sine') {
    const ctx = this.ensure();
    if (!ctx || this.muted) return;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freqFrom, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqTo), ctx.currentTime + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
  }

  attack() { this.#noise(0.14, 2600, 500, 0.16); }
  hit(heavy = false) {
    this.#noise(0.16, 1400, 200, heavy ? 0.5 : 0.32, 'lowpass');
    this.#tone(heavy ? 150 : 190, 55, 0.2, heavy ? 0.5 : 0.32, 'triangle');
  }
  block() {
    this.#tone(880, 620, 0.1, 0.14, 'square');
    this.#noise(0.08, 3400, 1800, 0.1);
  }
  dash() { this.#noise(0.18, 700, 2400, 0.12); }
  jump() { this.#noise(0.12, 500, 1300, 0.07); }
  land() { this.#noise(0.1, 500, 140, 0.14, 'lowpass'); }
  ko() {
    this.#tone(220, 38, 0.8, 0.6, 'triangle');
    this.#noise(0.7, 1800, 90, 0.45, 'lowpass');
  }
  count(final = false) { this.#tone(final ? 880 : 440, final ? 880 : 440, final ? 0.35 : 0.14, 0.18, 'square'); }
  denied() { this.#tone(180, 140, 0.12, 0.1, 'square'); }
  chant(step = 0) {
    const base = 220 * Math.pow(1.335, step);
    this.#tone(base, base * 1.5, 0.5, 0.2, 'triangle');
    this.#noise(0.4, 800, 3200, 0.08);
  }
  qteGood() { this.#tone(1040, 1560, 0.14, 0.16, 'square'); }
  qteBad() { this.#tone(200, 120, 0.2, 0.16, 'sawtooth'); }
  purpleCharge() {
    this.#tone(160, 880, 1.4, 0.26, 'sawtooth');
    this.#noise(1.4, 400, 3600, 0.16);
  }
  qtePrompt() { this.#tone(1320, 1760, 0.09, 0.1, 'square'); }
  defenseHit() {
    this.#tone(520, 260, 0.16, 0.3, 'triangle');
    this.#noise(0.14, 2200, 500, 0.24, 'lowpass');
  }
  defenseFail() {
    this.#tone(160, 70, 0.3, 0.36, 'sawtooth');
    this.#noise(0.28, 1200, 160, 0.3, 'lowpass');
  }
  blackFlash(chain = 1) {
    this.#tone(160, 45, 0.24, 0.5, 'sawtooth');
    this.#tone(1400 + chain * 160, 320, 0.14, 0.16, 'square');
    this.#noise(0.2, 5200, 700, 0.3);
  }

  gradeSting(perfect = false) {
    this.#tone(perfect ? 660 : 440, perfect ? 1320 : 660, 0.7, 0.24, 'triangle');
    if (perfect) setTimeout(() => this.#tone(990, 1980, 0.7, 0.18, 'sine'), 140);
    this.#noise(0.6, 600, 3800, 0.1);
  }
  introImpact() {
    this.#noise(0.9, 2400, 70, 0.55, 'lowpass');
    this.#tone(180, 36, 0.9, 0.55, 'triangle');
  }

  /** Per-skill synthesized sounds, keyed by the config's `sound` field. */
  skill(key) {
    switch (key) {
      case 'slash': this.#noise(0.2, 3800, 700, 0.22); break;
      case 'cleave':
        this.#noise(0.12, 3200, 600, 0.2);
        setTimeout(() => this.#noise(0.12, 3600, 700, 0.2), 130);
        setTimeout(() => this.#noise(0.16, 3000, 500, 0.24), 260);
        break;
      case 'fire': this.#noise(0.5, 900, 2400, 0.24, 'lowpass'); break;
      case 'web': this.#noise(0.4, 2400, 240, 0.3); this.#tone(120, 45, 0.4, 0.3, 'triangle'); break;
      case 'blue': this.#tone(320, 980, 0.42, 0.2, 'sine'); this.#noise(0.4, 600, 2200, 0.1); break;
      case 'red': this.#tone(980, 220, 0.38, 0.22, 'sawtooth'); this.#noise(0.3, 2200, 400, 0.18); break;
      case 'infinity': this.#tone(660, 990, 0.5, 0.14, 'sine'); this.#tone(990, 1320, 0.5, 0.08, 'sine'); break;
      case 'ultimate-fire':
        this.#noise(0.9, 700, 3200, 0.36, 'lowpass');
        this.#tone(90, 320, 0.8, 0.3, 'sawtooth');
        break;
      case 'rct':
        this.#tone(520, 1040, 0.6, 0.16, 'sine');
        this.#tone(780, 1560, 0.6, 0.1, 'sine');
        this.#noise(0.55, 1200, 4200, 0.08);
        break;
      case 'fusion':
        this.#tone(320, 980, 0.55, 0.16, 'sine');
        this.#tone(980, 320, 0.55, 0.16, 'sawtooth');
        this.#noise(0.6, 500, 3000, 0.12);
        break;
      case 'ultimate-purple':
        this.#tone(180, 720, 0.8, 0.3, 'sawtooth');
        this.#noise(0.9, 500, 2800, 0.26);
        break;
      case 'domain':
        this.#tone(65, 52, 1.4, 0.5, 'sine');
        this.#noise(1.2, 300, 60, 0.3, 'lowpass');
        setTimeout(() => this.#tone(440, 440, 0.5, 0.12, 'square'), 350);
        break;
      case 'awakening':
        this.#tone(220, 880, 0.7, 0.26, 'triangle');
        this.#noise(0.8, 800, 3000, 0.2);
        break;
      default: this.attack();
    }
  }
}

export const soundFX = new SoundFX();
