/**
 * Settings panel: key rebinding + battle-hint toggle.
 *
 * Open from home / lobby / battle (Esc or the 设置 button). Opening it
 * during an online battle does NOT pause the fight — the panel says so.
 * Click a binding, press a new key; on conflict the player chooses
 * swap or cancel. Esc cancels capture, then closes the panel.
 */
import {
  settings, ACTIONS, ACTION_BY_ID, keyLabel, rebind, conflictAction,
  ALT_BINDINGS, RESERVED_CODES,
} from '../settings/keybinds.js';

let overlay = null;
let capturing = null; // action id waiting for a key
let pendingSwap = null; // { actionId, code, otherId }
let onChange = () => {};

function altNote(actionId) {
  const alts = (ALT_BINDINGS[actionId] || [])
    .filter((code) => !conflictAction(settings.bindings, code));
  return alts.length ? `（或 ${alts.map(keyLabel).join(' / ')}）` : '';
}

function renderPanel() {
  if (!overlay) return;
  const rows = ACTIONS.map((action) => {
    const isCapturing = capturing === action.id;
    return `<div class="bind-row${isCapturing ? ' is-capturing' : ''}">
      <span class="bind-label">${action.label}<small>${altNote(action.id)}</small></span>
      <button type="button" class="bind-key" data-bind="${action.id}">
        ${isCapturing ? '请按新键…' : keyLabel(settings.bindings[action.id])}
      </button>
    </div>`;
  }).join('');
  const swapBox = pendingSwap ? `<div class="bind-conflict" role="alertdialog">
      <p><b>${keyLabel(pendingSwap.code)}</b> 已绑定「${ACTION_BY_ID[pendingSwap.otherId].label}」。
      交换两个键位吗？「${ACTION_BY_ID[pendingSwap.actionId].label}」改用 ${keyLabel(pendingSwap.code)}，
      「${ACTION_BY_ID[pendingSwap.otherId].label}」改用 ${keyLabel(settings.bindings[pendingSwap.actionId])}。</p>
      <div class="bind-conflict-actions">
        <button type="button" class="btn btn-primary btn-small" data-swap="yes">交换</button>
        <button type="button" class="btn btn-ghost btn-small" data-swap="no">取消</button>
      </div>
    </div>` : '';
  overlay.querySelector('.settings-body').innerHTML = `
    <div class="settings-row settings-toggle-row">
      <span>战斗提示<small>开局/黑闪窗口/架势警告等时机提示</small></span>
      <button type="button" class="toggle-btn${settings.hintsEnabled ? ' is-on' : ''}"
        data-hints-toggle aria-pressed="${settings.hintsEnabled}">
        ${settings.hintsEnabled ? '开' : '关'}
      </button>
    </div>
    <h4 class="settings-subtitle">键位设置 <small>点键位后按新键，Esc 取消</small></h4>
    ${swapBox}
    <div class="bind-grid">${rows}</div>
    <p class="settings-note">双击左/右移动键也可冲刺；方向键等备选键在未被占用时同样有效。
    联机战斗中打开设置不会暂停战斗，请注意安全。</p>`;
  overlay.querySelector('[data-hints-toggle]').addEventListener('click', () => {
    settings.update({ hintsEnabled: !settings.hintsEnabled });
  });
  for (const btn of overlay.querySelectorAll('[data-bind]')) {
    btn.addEventListener('click', () => {
      capturing = capturing === btn.dataset.bind ? null : btn.dataset.bind;
      pendingSwap = null;
      renderPanel();
    });
  }
  for (const btn of overlay.querySelectorAll('[data-swap]')) {
    btn.addEventListener('click', () => {
      if (btn.dataset.swap === 'yes' && pendingSwap) {
        const result = rebind(settings.bindings, pendingSwap.actionId, pendingSwap.code);
        if (result) settings.update({ bindings: result.bindings });
      }
      pendingSwap = null;
      renderPanel();
    });
  }
}

function onCaptureKey(event) {
  if (!overlay || overlay.hidden) return;
  if (event.code === 'Escape') {
    event.preventDefault();
    event.stopPropagation();
    if (capturing || pendingSwap) {
      capturing = null;
      pendingSwap = null;
      renderPanel();
    } else {
      closeSettings();
    }
    return;
  }
  if (!capturing) return;
  event.preventDefault();
  event.stopPropagation();
  if (event.repeat || RESERVED_CODES.has(event.code)) return;
  // Ignore bare modifier taps that are really the start of a chord,
  // except Shift/Ctrl/Alt themselves are bindable (瞬步 defaults to Shift).
  const actionId = capturing;
  capturing = null;
  const other = conflictAction(settings.bindings, event.code, actionId);
  if (other) {
    pendingSwap = { actionId, code: event.code, otherId: other };
    renderPanel();
    return;
  }
  const result = rebind(settings.bindings, actionId, event.code);
  if (result) settings.update({ bindings: result.bindings });
  renderPanel();
}

export function openSettings() {
  if (!overlay) return;
  overlay.hidden = false;
  capturing = null;
  pendingSwap = null;
  renderPanel();
}

export function closeSettings() {
  if (!overlay) return;
  overlay.hidden = true;
  capturing = null;
  pendingSwap = null;
}

export function isSettingsOpen() {
  return Boolean(overlay && !overlay.hidden);
}

/** Build the panel once; `changeHandler` runs after any settings change. */
export function initSettings(changeHandler = () => {}) {
  onChange = changeHandler;
  overlay = document.getElementById('settings-overlay');
  if (!overlay) return;
  overlay.innerHTML = `<div class="settings-card" role="dialog" aria-label="设置">
    <div class="settings-head">
      <h3>设置</h3>
      <button type="button" class="btn btn-ghost btn-small" data-settings-close>关闭（Esc）</button>
    </div>
    <div class="settings-body"></div>
    <div class="settings-foot">
      <button type="button" class="btn btn-ghost btn-small" data-settings-reset>恢复默认键位</button>
    </div>
  </div>`;
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) closeSettings();
  });
  overlay.querySelector('[data-settings-close]')
    .addEventListener('click', closeSettings);
  overlay.querySelector('[data-settings-reset]')
    .addEventListener('click', () => {
      capturing = null;
      pendingSwap = null;
      settings.resetBindings();
      renderPanel();
    });
  // Capture phase so rebinding keys never reach the battle controller.
  window.addEventListener('keydown', onCaptureKey, true);
  settings.subscribe(() => {
    renderPanel();
    onChange();
  });
  renderPanel();
}
