/**
 * Minimal observable store. One source of truth for UI state;
 * the server snapshot is stored verbatim — the client never invents
 * lobby state locally (server-authoritative, same rule battle will use).
 */
const state = {
  connected: false,
  playerName: localStorage.getItem('shinjuku:playerName') || '',
  room: null, // latest server snapshot, or null when on the home screen
  inBattle: false,
  youSlot: null,
};

const listeners = new Set();

export function getState() {
  return state;
}

export function setState(patch) {
  Object.assign(state, patch);
  if (patch.playerName !== undefined) {
    localStorage.setItem('shinjuku:playerName', patch.playerName);
  }
  for (const fn of listeners) fn(state);
}

export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function me() {
  return state.room?.players.find((p) => p.isYou) || null;
}

export function opponent() {
  return state.room?.players.find((p) => !p.isYou) || null;
}
