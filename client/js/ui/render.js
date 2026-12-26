import { CHARACTERS, characterById } from '../data/characters.js';
import { portraitSvg } from './portraits.js';
import { getState, me, opponent } from '../state/store.js';

const $ = (id) => document.getElementById(id);

let toastTimer = null;
export function toast(message) {
  const el = $('toast');
  el.textContent = message;
  el.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('is-visible'), 3200);
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function statBar(label, value, accent) {
  return `
    <div class="stat">
      <span>${label}</span>
      <div class="stat-track"><div class="stat-fill" style="width:${value}%;background:${accent}"></div></div>
      <b>${value}</b>
    </div>`;
}

function playerSlotHtml(player, slotNumber) {
  if (!player) {
    return `
      <article class="player-slot is-empty">
        <div class="slot-head">
          <span class="slot-label">PLAYER ${slotNumber}</span>
          <span class="presence is-offline"><span class="dot"></span>等待加入</span>
        </div>
        <p class="slot-empty-text">把邀请链接发给朋友，对方加入后这里会实时亮起。</p>
      </article>`;
  }
  const character = characterById(player.characterId);
  return `
    <article class="player-slot ${player.isYou ? 'is-you' : ''}"
             style="--accent:${character ? character.accent : '#8b93a7'}">
      <div class="slot-head">
        <span class="slot-label">PLAYER ${player.slot}${player.isHost ? ' · 房主' : ''}${player.isYou ? ' · 你' : ''}</span>
        <span class="presence ${player.connected ? 'is-online' : 'is-offline'}">
          <span class="dot"></span>${player.connected ? '已连接' : '已断开'}
        </span>
      </div>
      <h4 class="slot-name">${escapeHtml(player.name)}</h4>
      <p class="slot-character">${character ? `${character.nameZh} · ${character.name}` : '尚未选择角色'}</p>
      <span class="ready-badge ${player.ready ? 'is-ready' : ''}">${player.ready ? '✓ 已准备' : '未准备'}</span>
    </article>`;
}

function characterCardHtml(character) {
  const mine = me();
  const theirs = opponent();
  const selectedByMe = mine?.characterId === character.id;
  const selectedByOpponent = theirs?.characterId === character.id;
  const disabled = selectedByOpponent;
  return `
    <button type="button" class="character-card ${selectedByMe ? 'is-selected' : ''} ${disabled ? 'is-taken' : ''}"
            data-character="${character.id}" ${disabled ? 'disabled' : ''}
            style="--accent:${character.accent}">
      <div class="character-art art-${character.id}" aria-hidden="true">
        ${portraitSvg(character.id)}
      </div>
      <div class="character-body">
        <p class="character-title">${character.title}</p>
        <h4>${character.nameZh} <span>${character.name}</span></h4>
        <p class="character-desc">${character.description}</p>
        <div class="tags">${character.tags.map((t) => `<span>${t}</span>`).join('')}</div>
        ${statBar('力量', character.stats.power, character.accent)}
        ${statBar('速度', character.stats.speed, character.accent)}
        ${statBar('射程', character.stats.range, character.accent)}
        <p class="character-state">${
          selectedByMe ? '✓ 你已选择' : selectedByOpponent ? '已被对方选择' : '点击选择'
        }</p>
      </div>
    </button>`;
}

export function render({ onSelectCharacter }) {
  const { connected, room, inBattle } = getState();

  const status = $('connection-status');
  status.className = `connection-status ${connected ? 'is-online' : 'is-connecting'}`;
  $('connection-label').textContent = connected ? '服务器已连接' : '连接服务器中…';

  document.body.classList.toggle('in-battle', Boolean(inBattle));
  $('screen-home').classList.toggle('is-active', !room && !inBattle);
  $('screen-lobby').classList.toggle('is-active', Boolean(room) && !inBattle);
  $('screen-battle').classList.toggle('is-active', Boolean(inBattle));
  if (!room || inBattle) return;

  $('room-code').textContent = room.id;

  const bySlot = [1, 2].map((slot) => room.players.find((p) => p.slot === slot) || null);
  $('player-slots').innerHTML = bySlot.map((p, i) => playerSlotHtml(p, i + 1)).join('');

  $('character-grid').innerHTML = CHARACTERS.map(characterCardHtml).join('');
  for (const card of document.querySelectorAll('[data-character]')) {
    card.addEventListener('click', () => onSelectCharacter(card.dataset.character));
  }

  const mine = me();
  const theirs = opponent();
  const readyBtn = $('btn-ready');
  readyBtn.disabled = !mine?.characterId;
  readyBtn.textContent = mine?.ready ? '取消准备' : '准备';
  readyBtn.classList.toggle('is-ready', Boolean(mine?.ready));

  $('ready-hint').textContent = !theirs
    ? '等待第二名玩家加入… 你可以先选好角色。'
    : !mine?.characterId
      ? '先选择你的角色。'
      : mine.ready && !theirs.ready
        ? '你已准备，等待对方准备…'
        : '双方选好角色并点击准备，即可开战。';

  $('match-ready').hidden = room.phase !== 'ready-check';
}
