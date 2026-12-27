/**
 * Keybind + hint logic tests (pure client modules, run in node).
 * Covers: defaults, rebind, conflict swap, reserved keys, alternate
 * shadowing, persistence parse/serialize, QTE key mapping, hint
 * triggers/cooldowns/toggle.
 */
import assert from 'node:assert';
import {
  ACTIONS, DEFAULT_BINDINGS, normalizeBindings, conflictAction, rebind,
  actionForCode, gameCodes, keyLabel, qteLabel, qteLetterForCode,
  parseSettings, serializeSettings, defaultSettings,
} from '../client/js/settings/keybinds.js';
import { HintEngine, triggeredHints, hintText } from '../client/js/settings/hints.js';

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`✓ ${name}`);
}

check('defaults cover all 15 actions with unique keys', () => {
  assert.equal(ACTIONS.length, 15);
  const codes = Object.values(DEFAULT_BINDINGS);
  assert.equal(new Set(codes).size, codes.length);
  assert.equal(DEFAULT_BINDINGS.shunpo, 'ShiftLeft');
  assert.equal(DEFAULT_BINDINGS.blackflash, 'Space');
});

check('rebind to a free key', () => {
  const r = rebind(DEFAULT_BINDINGS, 'attack', 'KeyF');
  assert.equal(r.bindings.attack, 'KeyF');
  assert.equal(r.swappedWith, null);
  assert.equal(actionForCode(r.bindings, 'KeyF'), 'attack');
  assert.equal(actionForCode(r.bindings, 'KeyJ'), null);
});

check('conflict swaps the two actions, nothing unbound', () => {
  assert.equal(conflictAction(DEFAULT_BINDINGS, 'KeyK', 'attack'), 'dash');
  const r = rebind(DEFAULT_BINDINGS, 'attack', 'KeyK');
  assert.equal(r.swappedWith, 'dash');
  assert.equal(r.bindings.attack, 'KeyK');
  assert.equal(r.bindings.dash, 'KeyJ');
  assert.equal(new Set(Object.values(r.bindings)).size, 15);
});

check('Escape is reserved and cannot be bound', () => {
  assert.equal(rebind(DEFAULT_BINDINGS, 'attack', 'Escape'), null);
  const normalized = normalizeBindings({ attack: 'Escape' });
  assert.equal(normalized.attack, 'KeyJ');
});

check('alternates work until shadowed by a primary binding', () => {
  assert.equal(actionForCode(DEFAULT_BINDINGS, 'ArrowLeft'), 'left');
  assert.equal(actionForCode(DEFAULT_BINDINGS, 'Comma'), 'attack');
  assert.equal(actionForCode(DEFAULT_BINDINGS, 'ShiftRight'), 'shunpo');
  // Bind jump to ArrowLeft: primary wins, left alternate is shadowed.
  const r = rebind(DEFAULT_BINDINGS, 'jump', 'ArrowLeft');
  assert.equal(actionForCode(r.bindings, 'ArrowLeft'), 'jump');
  assert.equal(gameCodes(r.bindings).has('ArrowRight'), true);
});

check('normalize drops junk and resolves duplicates', () => {
  const n = normalizeBindings({ attack: 'KeyF', dash: 'KeyF', bogus: 'KeyZ', jump: 42 });
  assert.equal(n.attack, 'KeyF');
  assert.notEqual(n.dash, 'KeyF');
  assert.equal(n.jump, 'KeyW');
  assert.equal(new Set(Object.values(n)).size, 15);
  assert.deepEqual(normalizeBindings(null), DEFAULT_BINDINGS);
  assert.deepEqual(normalizeBindings('garbage'), DEFAULT_BINDINGS);
});

check('settings persistence round-trip incl. hint toggle', () => {
  const s = defaultSettings();
  s.bindings = rebind(s.bindings, 'shunpo', 'KeyV').bindings;
  s.hintsEnabled = false;
  const restored = parseSettings(serializeSettings(s));
  assert.equal(restored.bindings.shunpo, 'KeyV');
  assert.equal(restored.hintsEnabled, false);
  assert.equal(parseSettings(null).hintsEnabled, true);
  assert.equal(parseSettings('{broken json').hintsEnabled, true);
  assert.deepEqual(parseSettings('{broken json').bindings, DEFAULT_BINDINGS);
});

check('key labels are human readable', () => {
  assert.equal(keyLabel('Space'), '空格');
  assert.equal(keyLabel('ShiftLeft'), 'Shift');
  assert.equal(keyLabel('KeyJ'), 'J');
  assert.equal(keyLabel('ArrowLeft'), '←');
  assert.equal(keyLabel('Digit3'), '3');
});

check('QTE keys follow rebinding, original letter still works', () => {
  assert.equal(qteLabel(DEFAULT_BINDINGS, 'W'), 'W');
  assert.equal(qteLabel(DEFAULT_BINDINGS, 'Q'), 'Q');
  const r = rebind(DEFAULT_BINDINGS, 'jump', 'KeyT');
  assert.equal(qteLabel(r.bindings, 'W'), 'T');
  assert.equal(qteLetterForCode(r.bindings, 'KeyT'), 'W');
  assert.equal(qteLetterForCode(r.bindings, 'KeyW'), 'W');
  assert.equal(qteLetterForCode(r.bindings, 'KeyQ'), 'Q');
  assert.equal(qteLetterForCode(r.bindings, 'KeyP'), null);
});

const baseCtx = {
  phase: 'fight', active: true, fightAgeMs: 1000, energy: 0,
  skillCost: 15, ultimateCost: 60, blackFlashWindow: false,
  posture: 0, guardBroken: false, domainWarning: false, justBecameActive: false,
};

check('hint triggers are contextual', () => {
  assert.deepEqual(triggeredHints(baseCtx), ['opening']);
  assert.deepEqual(triggeredHints({ ...baseCtx, fightAgeMs: 99999 }), []);
  assert.ok(triggeredHints({ ...baseCtx, fightAgeMs: 99999, energy: 20 }).includes('skill-ready'));
  assert.ok(triggeredHints({ ...baseCtx, fightAgeMs: 99999, energy: 80 }).includes('ultimate-ready'));
  assert.ok(triggeredHints({ ...baseCtx, blackFlashWindow: true }).includes('blackflash-window'));
  assert.ok(triggeredHints({ ...baseCtx, posture: 85 }).includes('posture-danger'));
  assert.ok(!triggeredHints({ ...baseCtx, posture: 85, guardBroken: true }).includes('posture-danger'));
  assert.ok(triggeredHints({ ...baseCtx, domainWarning: true }).includes('domain-warning'));
  assert.deepEqual(triggeredHints({ ...baseCtx, phase: 'countdown' }), []);
  assert.deepEqual(triggeredHints({ ...baseCtx, active: false, fightAgeMs: 99999 }), []);
});

check('hint engine: priority, cooldown, toggle off', () => {
  const engine = new HintEngine();
  // Black flash window outranks opening.
  assert.equal(engine.evaluate({ ...baseCtx, blackFlashWindow: true }, 0), 'blackflash-window');
  // Same hint inside cooldown does not repeat; opening shows instead.
  assert.equal(engine.evaluate({ ...baseCtx, blackFlashWindow: true }, 1000), 'opening');
  // Both on cooldown now.
  assert.equal(engine.evaluate({ ...baseCtx, blackFlashWindow: true }, 2000), null);
  // After cooldown it can show again.
  assert.equal(engine.evaluate({ ...baseCtx, blackFlashWindow: true }, 10000), 'blackflash-window');
  // Toggle off: nothing shows.
  engine.enabled = false;
  assert.equal(engine.evaluate({ ...baseCtx, domainWarning: true }, 99999), null);
});

check('hint text uses current key labels', () => {
  const bindings = rebind(DEFAULT_BINDINGS, 'blackflash', 'KeyB').bindings;
  const key = (id) => keyLabel(bindings[id]);
  assert.match(hintText('blackflash-window', key), /按 B/);
  assert.match(hintText('opening', key), /A\/D 移动/);
  assert.match(hintText('posture-danger', key), /Shift 瞬步/);
});

console.log(`\nkeybinds: ${passed} checks passed`);
