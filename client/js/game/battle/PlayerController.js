/**
 * Keyboard input for one local player, driven by rebindable actions
 * (client/js/settings/keybinds.js). Defaults:
 *   A / D or ← / →   move        W or ↑        jump (again in air: double jump)
 *   S or ↓           guard (double-tap on a platform: drop through)
 *   J                normal attack (mash to chain)
 *   K / double-tap   dash        Shift  瞬步 teleport (260px, 8 energy)
 *   U / I            skill 1/2         L   special skill
 *   H                ultimate          G   domain expansion
 *   Space            Black Flash timing (after 3rd normal hit)
 *   T                passive (automatic, unbound)   R   reverse cursed technique
 *
 * Held keys are exposed as state; attack/dash/jump are discrete presses
 * queued for NetworkSync — holding attack never auto-attacks.
 * Alternate keys (arrows etc.) work unless shadowed by a primary binding.
 */
import {
  settings, ACTION_BY_ID, actionForCode, gameCodes, qteLetterForCode,
} from '../../settings/keybinds.js';

export class PlayerController {
  constructor() {
    this.keys = { left: false, right: false, up: false, down: false };
    this.pressedQueue = [];
    this.enabled = false;
    this.lastTap = { left: 0, right: 0, down: 0 };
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
    if (!this.enabled) return;
    // Settings panel open: keys belong to the panel, not the fighter
    // (the online battle itself keeps running — it is not paused).
    const overlay = document.getElementById('settings-overlay');
    if (overlay && !overlay.hidden) return;
    // Don't steal keys while typing a name / room code.
    if (/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) return;
    const bindings = settings.bindings;
    const actionId = actionForCode(bindings, event.code);
    const qte = qteLetterForCode(bindings, event.code);
    if (!actionId && !qte && !gameCodes(bindings).has(event.code)) return;
    event.preventDefault();
    if (event.repeat) return;

    if (actionId) {
      const action = ACTION_BY_ID[actionId];
      if (action.held) {
        this.keys[action.held] = true;
        if (action.held === 'left' || action.held === 'right') {
          const now = performance.now();
          if (now - this.lastTap[action.held] < 260) this.pressedQueue.push('dash');
          this.lastTap[action.held] = now;
        }
        if (action.held === 'down') {
          // 双击防御键: drop through the platform you stand on (server
          // validates grounded+platform; a single tap is just guard).
          const now = performance.now();
          if (now - this.lastTap.down < 300) this.pressedQueue.push('platformDrop');
          this.lastTap.down = now;
        }
      }
      if (action.press) this.pressedQueue.push(action.press);
    }
    // Intro QTE presses (server ignores them outside the cinematic).
    if (qte) this.pressedQueue.push(`qte:${qte}`);
  }

  #up(event) {
    const actionId = actionForCode(settings.bindings, event.code);
    if (!actionId) return;
    const held = ACTION_BY_ID[actionId].held;
    if (held) this.keys[held] = false;
  }

  /** Drain queued presses for the next input packet. */
  drainPressed() {
    const pressed = this.pressedQueue;
    this.pressedQueue = [];
    return pressed;
  }
}
