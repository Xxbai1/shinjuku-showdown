/**
 * Keyboard input for one local player.
 *
 * Controls (Bleach-vs-Naruto inspired layout):
 *   A / D or ← / →   move        W or ↑        jump
 *   S or ↓           guard       J             normal attack (mash to chain)
 *   K / double-tap   dash        Shift  瞬步 teleport (260px, 8 energy)
 *   W again in air   double jump S in air  air guard
 *   hold A/D landing tech roll (受身)
 *   U / I            skill 1/2         L   special skill
 *   H                ultimate          G   domain expansion
 *   Space            Black Flash timing (after 3rd normal hit)
 *   T                passive (automatic, unbound)   R   reverse cursed technique
 *
 * Held keys are exposed as state; attack/dash/jump are discrete presses
 * queued for NetworkSync — holding attack never auto-attacks.
 */
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left',
  KeyD: 'right', ArrowRight: 'right',
  KeyW: 'up', ArrowUp: 'up',
  KeyS: 'down', ArrowDown: 'down',
};
const PRESSMAP = {
  KeyJ: 'attack', Comma: 'attack',
  KeyK: 'dash', Period: 'dash', ShiftLeft: 'shunpo', ShiftRight: 'shunpo',
  KeyW: 'jump', ArrowUp: 'jump', Space: 'blackflash', // timing key
  KeyU: 'skill1', KeyI: 'skill2',
  KeyL: 'special', KeyH: 'ultimate', KeyG: 'domain', // T unbound (passives)
  KeyR: 'rct',
};
const QTE_CODES = {
  KeyQ: 'Q', KeyW: 'W', KeyE: 'E', KeyA: 'A',
  KeyS: 'S', KeyD: 'D', KeyJ: 'J', KeyK: 'K',
};
const GAME_CODES = new Set([
  ...Object.keys(KEYMAP), ...Object.keys(PRESSMAP), ...Object.keys(QTE_CODES),
]);

export class PlayerController {
  constructor() {
    this.keys = { left: false, right: false, up: false, down: false };
    this.pressedQueue = [];
    this.enabled = false;
    this.lastTap = { left: 0, right: 0 };
    this.onKeyDown = (event) => this.#down(event);
    this.onKeyUp = (event) => this.#up(event);
    this.onBlur = () => {
      this.keys = { left: false, right: false, up: false, down: false };
    };
  }

  attach() {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
  }

  detach() {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.onBlur();
    this.pressedQueue = [];
  }

  #down(event) {
    if (!this.enabled || !GAME_CODES.has(event.code)) return;
    // Don't steal keys while typing a name / room code.
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    event.preventDefault();
    if (event.repeat) return;

    const held = KEYMAP[event.code];
    if (held) {
      this.keys[held] = true;
      if (held === 'left' || held === 'right') {
        const now = performance.now();
        if (now - this.lastTap[held] < 260) this.pressedQueue.push('dash');
        this.lastTap[held] = now;
      }
    }
    const press = PRESSMAP[event.code];
    if (press) this.pressedQueue.push(press);
    // Intro QTE presses (server ignores them outside the cinematic).
    if (QTE_CODES[event.code]) {
      this.pressedQueue.push(`qte:${QTE_CODES[event.code]}`);
    }
  }

  #up(event) {
    const held = KEYMAP[event.code];
    if (held) this.keys[held] = false;
  }

  /** Drain queued presses for the next input packet. */
  drainPressed() {
    const pressed = this.pressedQueue;
    this.pressedQueue = [];
    return pressed;
  }
}
