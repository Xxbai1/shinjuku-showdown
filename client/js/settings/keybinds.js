/**
 * Key bindings + battle-hint toggle (client-only settings).
 *
 * Gameplay reads named actions; bindings are data. Primary bindings are
 * rebindable in the settings panel and persisted to localStorage.
 * Alternate bindings (arrows, comma/period, right Shift) always work
 * UNLESS that physical key has been bound as some action's primary —
 * then the primary wins and the alternate is shadowed.
 *
 * Pure logic (normalize / conflict / swap / labels) is exported for
 * node tests; the singleton at the bottom wires localStorage.
 */

export const ACTIONS = [
  { id: 'left', label: '向左移动', def: 'KeyA', held: 'left' },
  { id: 'right', label: '向右移动', def: 'KeyD', held: 'right' },
  { id: 'jump', label: '跳跃 / 二段跳', def: 'KeyW', held: 'up', press: 'jump' },
  { id: 'guard', label: '防御（空中防御）', def: 'KeyS', held: 'down' },
  { id: 'attack', label: '普攻连招', def: 'KeyJ', press: 'attack' },
  { id: 'dash', label: '冲刺', def: 'KeyK', press: 'dash' },
  { id: 'shunpo', label: '瞬步', def: 'ShiftLeft', press: 'shunpo' },
  { id: 'skill1', label: '技能 U', def: 'KeyU', press: 'skill1' },
  { id: 'skill2', label: '技能 I', def: 'KeyI', press: 'skill2' },
  { id: 'special', label: '特殊技能 L', def: 'KeyL', press: 'special' },
  { id: 'ultimate', label: '奥义 H', def: 'KeyH', press: 'ultimate' },
  { id: 'domain', label: '领域 G', def: 'KeyG', press: 'domain' },
  { id: 'rct', label: '反转术式 R', def: 'KeyR', press: 'rct' },
  { id: 'blackflash', label: '黑闪时机', def: 'Space', press: 'blackflash' },
  { id: 'substitution', label: '替身术（硬直中脱身）', def: 'KeyP', press: 'substitution' },
];

export const ACTION_BY_ID = Object.fromEntries(ACTIONS.map((a) => [a.id, a]));

/** Skill-bar kind -> action id (for dynamic key labels). */
export const SKILL_KIND_ACTION = {
  skill1: 'skill1', skill2: 'skill2', special: 'special',
  ultimate: 'ultimate', domain: 'domain', rct: 'rct',
};

/** Alternate physical keys per action (shadowed by any primary binding). */
export const ALT_BINDINGS = {
  left: ['ArrowLeft'],
  right: ['ArrowRight'],
  jump: ['ArrowUp'],
  guard: ['ArrowDown'],
  attack: ['Comma'],
  dash: ['Period'],
  shunpo: ['ShiftRight'],
};

export const DEFAULT_BINDINGS = Object.fromEntries(ACTIONS.map((a) => [a.id, a.def]));

const KEY_LABELS = {
  Space: '空格', ShiftLeft: 'Shift', ShiftRight: '右Shift',
  ControlLeft: 'Ctrl', ControlRight: '右Ctrl',
  AltLeft: 'Alt', AltRight: '右Alt', MetaLeft: 'Win', MetaRight: 'Win',
  ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'",
  BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=',
  Backquote: '`', Enter: '回车', Tab: 'Tab', CapsLock: '大写锁定',
  Backspace: '退格', Delete: 'Del', Insert: 'Ins',
  Home: 'Home', End: 'End', PageUp: 'PgUp', PageDown: 'PgDn',
  NumpadAdd: '小键盘+', NumpadSubtract: '小键盘-', NumpadMultiply: '小键盘*',
  NumpadDivide: '小键盘/', NumpadEnter: '小键盘回车', NumpadDecimal: '小键盘.',
};

/** Human label for a KeyboardEvent.code. */
export function keyLabel(code) {
  if (!code) return '未绑定';
  if (KEY_LABELS[code]) return KEY_LABELS[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `小键盘${code.slice(6)}`;
  return code;
}

/** Keys that may not be bound (panel/escape hatch must stay reachable). */
export const RESERVED_CODES = new Set(['Escape']);

/**
 * Merge saved bindings over defaults, dropping unknown actions/codes and
 * resolving duplicates (first action in ACTIONS order keeps the key, the
 * later one falls back to its default if free, else stays duplicated-free
 * by taking the first free default).
 */
export function normalizeBindings(saved) {
  const out = { ...DEFAULT_BINDINGS };
  if (saved && typeof saved === 'object') {
    for (const action of ACTIONS) {
      const code = saved[action.id];
      if (typeof code === 'string' && code && !RESERVED_CODES.has(code)) {
        out[action.id] = code;
      }
    }
  }
  const used = new Map();
  for (const action of ACTIONS) {
    const code = out[action.id];
    if (!used.has(code)) { used.set(code, action.id); continue; }
    // Duplicate: fall back to default if free, else find any free default.
    const fallback = [action.def, ...ACTIONS.map((a) => a.def)]
      .find((c) => !used.has(c));
    out[action.id] = fallback;
    used.set(fallback, action.id);
  }
  return out;
}

/** Which action (if any) currently owns `code` as its primary binding. */
export function conflictAction(bindings, code, exceptActionId = null) {
  for (const action of ACTIONS) {
    if (action.id !== exceptActionId && bindings[action.id] === code) return action.id;
  }
  return null;
}

/**
 * Bind `code` to `actionId`. If another action owns the key, the two
 * actions SWAP keys (so nothing is ever left unbound).
 * Returns { bindings, swappedWith } — swappedWith is the other action id
 * or null. Reserved codes are rejected: returns null.
 */
export function rebind(bindings, actionId, code) {
  if (!ACTION_BY_ID[actionId] || !code || RESERVED_CODES.has(code)) return null;
  const next = { ...bindings };
  const other = conflictAction(next, code, actionId);
  if (other) next[other] = next[actionId];
  next[actionId] = code;
  return { bindings: next, swappedWith: other };
}

/**
 * Resolve a physical key code to an action id under `bindings`:
 * primary bindings win; alternates apply only when unshadowed.
 */
export function actionForCode(bindings, code) {
  for (const action of ACTIONS) {
    if (bindings[action.id] === code) return action.id;
  }
  for (const [actionId, codes] of Object.entries(ALT_BINDINGS)) {
    if (codes.includes(code)) return actionId;
  }
  return null;
}

/** All physical codes that trigger anything (for preventDefault). */
export function gameCodes(bindings) {
  const codes = new Set(Object.values(bindings));
  for (const list of Object.values(ALT_BINDINGS)) {
    for (const code of list) {
      if (!conflictAction(bindings, code)) codes.add(code);
    }
  }
  return codes;
}

/**
 * Intro QTE letters map onto actions where one exists, so rebinding
 * jump/left/guard/right/attack/dash also moves the QTE key; Q/E stay
 * fixed. The original letter always works too.
 */
export const QTE_ACTION = {
  W: 'jump', A: 'left', S: 'guard', D: 'right', J: 'attack', K: 'dash',
};
export const QTE_LETTERS = ['Q', 'W', 'E', 'A', 'S', 'D', 'J', 'K'];

/** Display label for a QTE prompt letter under current bindings. */
export function qteLabel(bindings, letter) {
  const actionId = QTE_ACTION[letter];
  return actionId ? keyLabel(bindings[actionId]) : letter;
}

/** QTE letter triggered by a physical code, or null. */
export function qteLetterForCode(bindings, code) {
  for (const letter of QTE_LETTERS) {
    if (code === `Key${letter}`) return letter;
    const actionId = QTE_ACTION[letter];
    if (actionId && bindings[actionId] === code) return letter;
  }
  return null;
}

// ---- Persisted settings singleton -------------------------------------------

export const STORAGE_KEY = 'shinjuku-showdown-settings-v1';

export function defaultSettings() {
  return { bindings: { ...DEFAULT_BINDINGS }, hintsEnabled: true };
}

export function parseSettings(raw) {
  const base = defaultSettings();
  if (!raw) return base;
  try {
    const data = typeof raw === 'string' ? JSON.parse(raw) : raw;
    return {
      bindings: normalizeBindings(data?.bindings),
      hintsEnabled: data?.hintsEnabled !== false,
    };
  } catch {
    return base;
  }
}

export function serializeSettings(settings) {
  return JSON.stringify({
    bindings: settings.bindings,
    hintsEnabled: settings.hintsEnabled !== false,
  });
}

function browserStorage() {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}

const listeners = new Set();
let current = (() => {
  const storage = browserStorage();
  return parseSettings(storage ? storage.getItem(STORAGE_KEY) : null);
})();

export const settings = {
  get bindings() { return current.bindings; },
  get hintsEnabled() { return current.hintsEnabled; },
  label(actionId) { return keyLabel(current.bindings[actionId]); },
  update(patch) {
    current = {
      bindings: patch.bindings ? normalizeBindings(patch.bindings) : current.bindings,
      hintsEnabled: patch.hintsEnabled !== undefined
        ? Boolean(patch.hintsEnabled) : current.hintsEnabled,
    };
    const storage = browserStorage();
    if (storage) {
      try { storage.setItem(STORAGE_KEY, serializeSettings(current)); } catch { /* private mode */ }
    }
    for (const fn of listeners) fn(current);
    return current;
  },
  resetBindings() {
    return settings.update({ bindings: { ...DEFAULT_BINDINGS } });
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};
