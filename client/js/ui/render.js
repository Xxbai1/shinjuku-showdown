import { CHARACTERS, characterById } from '../data/characters.js';
import { portraitSvg } from './portraits.js';
import { getState, me, opponent } from '../state/store.js';
import { MAPS } from '/shared/maps.mjs';
import { MODES, SIDES, isTeamMode, isRelayMode, isFactionMode } from '/shared/team.mjs';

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

const BOT_DIFF_LABELS = { easy: '简单', normal: '普通', hard: '困难' };

function botControlsHtml(player, isHost) {
  const diff = BOT_DIFF_LABELS[player.botDifficulty] || '普通';
  if (!isHost) {
    return `<span class="bot-badge">🤖 人机 · ${diff}</span>`;
  }
  const diffOptions = Object.entries(BOT_DIFF_LABELS).map(([id, label]) =>
    `<option value="${id}" ${player.botDifficulty === id ? 'selected' : ''}>${label}</option>`).join('');
  const charOptions = `<option value="random">🎲 随机换角</option>`
    + CHARACTERS.map((c) =>
      `<option value="${c.id}" ${player.characterId === c.id ? 'selected' : ''}>${c.nameZh}</option>`).join('');
  return `
    <div class="bot-controls">
      <span class="bot-badge">🤖 人机</span>
      <label>难度 <select data-bot-difficulty="${player.slot}">${diffOptions}</select></label>
      <label>角色 <select data-bot-character="${player.slot}">${charOptions}</select></label>
      <button type="button" class="bot-remove" data-bot-remove="${player.slot}">移除人机</button>
    </div>`;
}

function playerSlotHtml(player, slotNumber, isHost = false) {
  if (!player) {
    return `
      <article class="player-slot is-empty">
        <div class="slot-head">
          <span class="slot-label">PLAYER ${slotNumber}</span>
          <span class="presence is-offline"><span class="dot"></span>等待加入</span>
        </div>
        <p class="slot-empty-text">把邀请链接发给朋友，对方加入后这里会实时亮起。${isHost ? '一个人也能打：' : ''}</p>
        ${isHost ? '<button type="button" class="btn-add-bot" data-add-bot="">+ 添加人机</button>' : ''}
      </article>`;
  }
  const character = characterById(player.characterId);
  return `
    <article class="player-slot ${player.isYou ? 'is-you' : ''}"
             style="--accent:${character ? character.accent : '#8b93a7'}">
      <div class="slot-head">
        <span class="slot-label">PLAYER ${player.slot}${player.isHost ? ' · 房主' : ''}${player.isYou ? ' · 你' : ''}${player.isBot ? ' · 🤖' : ''}</span>
        <span class="presence ${player.connected ? 'is-online' : 'is-offline'}">
          <span class="dot"></span>${player.isBot ? '人机就位' : player.connected ? '已连接' : '已断开'}
        </span>
      </div>
      <h4 class="slot-name">${escapeHtml(player.name)}</h4>
      <p class="slot-character">${player.sideLabel ? `<b class="side-badge is-${player.side}">${player.sideLabel}</b> ` : ''}${
        character ? `${character.nameZh} · ${character.name}` : '尚未选择角色'}${
        player.queueOrder ? ` <span class="queue-order">出场顺序 ${player.queueOrder}</span>` : ''}</p>
      <span class="ready-badge ${player.ready ? 'is-ready' : ''}">${player.ready ? '✓ 已准备' : '未准备'}</span>
      ${player.isBot ? botControlsHtml(player, isHost) : ''}
    </article>`;
}


// v2.31 splash-card motif glyphs (manga watermark behind portrait)
const MOTIFS = { sukuna:'斬', gojo:'無', yuji:'拳', yuta:'愛', kashimo:'雷',
  mahito:'魂', jogo:'炎', toji:'殺', nanami:'7:3', maki:'刀', megumi:'影',
  nobara:'釘', yuki:'星', higuruma:'裁', kenjaku:'操' };
let previewId = null;
function detailHtml(character, room) {
  const mine = me();
  const selected = mine?.characterId === character.id;
  return `
    <div class="detail-art art-${character.id}" style="--accent:${character.accent}">
      <span class="detail-motif" aria-hidden="true">${MOTIFS[character.id] || ''}</span>
      ${portraitSvg(character.id)}
    </div>
    <div class="detail-body" style="--accent:${character.accent}">
      <p class="character-title">${character.title} · ${character.faction || ''} · HP ${character.hp || ''}</p>
      <h4>${character.nameZh} <span>${character.name}</span></h4>
      <p class="character-desc">${character.description}</p>
      <div class="tags">${character.tags.map((t) => `<span>${t}</span>`).join('')}</div>
      ${statBar('力量', character.stats.power, character.accent)}
      ${statBar('速度', character.stats.speed, character.accent)}
      ${statBar('射程', character.stats.range, character.accent)}
      <p class="character-state">${selected ? '✓ 已锁定，点准备开战' : '悬停预览 · 点击卡片锁定角色'}</p>
    </div>`;
}

function characterCardHtml(character, room) {
  const mine = me();
  const teamMode = room && (isTeamMode(room.mode) || isRelayMode(room.mode));
  const selectedByMe = mine?.characterId === character.id;
  // 1v1: taken by opponent. 真人车轮/团战: taken by teammate.
  const takenBy = room?.players.find((p) => !p.isYou
    && p.characterId === character.id
    && (!teamMode || p.side === mine?.side));
  const disabled = Boolean(takenBy) && !selectedByMe;
  return `
    <button type="button" class="character-card ${selectedByMe ? 'is-selected' : ''} ${disabled ? 'is-taken' : ''}"
            data-character="${character.id}" ${disabled ? 'disabled' : ''}
            style="--accent:${character.accent}" aria-label="选择${character.nameZh}">
      <div class="character-art art-${character.id}" aria-hidden="true">
        <span class="card-motif">${MOTIFS[character.id] || ''}</span>
        <span class="card-speedlines"></span>
        ${portraitSvg(character.id)}
        <span class="card-shine"></span>
        ${selectedByMe ? '<span class="card-stamp">参戦</span>' : ''}
      </div>
      <div class="character-body">
        <p class="character-title">${character.title} · ${character.faction || ''}</p>
        <h4>${character.nameZh}</h4>
        <p class="card-meta"><span>HP ${character.hp || ''}</span><span class="card-state">${
          selectedByMe ? '✓ 你已选择'
            : takenBy ? (teamMode ? `队友 ${escapeHtml(takenBy.name)} 已选` : '已被对方选择')
              : '点击选择'
        }</span></p>
      </div>
    </button>`;
}

let lastHandlers = {};
export function render(handlers = {}) {
  lastHandlers = { ...lastHandlers, ...handlers };
  const { onSelectCharacter, onSelectMap, onSelectMode, onSelectSide,
    onSwapSides, onReorderTeam, onMoveQueue, onAddBot, onRemoveBot, onSetBot } = lastHandlers;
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
  const mineMode = me();
  $('mode-host-hint').textContent = mineMode?.isHost
    ? '（房主可选；车轮战=真人分队排队，场上1v1轮换）' : '（由房主选择）';
  $('mode-grid').innerHTML = Object.values(MODES).map((mode) => `
    <button type="button" class="mode-card ${room.mode === mode.id ? 'is-selected' : ''}"
            data-mode="${mode.id}" ${mineMode?.isHost ? '' : 'disabled'}>
      <strong>${mode.label}</strong>
      <small>${mode.desc}</small>
    </button>`).join('')
    + (isRelayMode(room.mode) && mineMode?.isHost
      ? '<button type="button" class="mode-card is-swap" id="btn-swap-sides"><strong>⇄ 交换阵营</strong><small>谁当咒术高专 / 谁当诅咒方</small></button>'
      : '');
  for (const card of document.querySelectorAll('[data-mode]')) {
    card.addEventListener('click', () => onSelectMode && onSelectMode(card.dataset.mode));
  }
  const swapBtn = $('btn-swap-sides');
  if (swapBtn) swapBtn.addEventListener('click', () => onSwapSides && onSwapSides());

  // 真人车轮出场顺序（按大厅槽位顺序，1=首发）
  const teamOrder = $('team-order');
  if (isRelayMode(room.mode) && mineMode) {
    teamOrder.hidden = false;
    teamOrder.innerHTML = ['school', 'curse'].map((side) => {
      const members = room.players.filter((pl) => pl.side === side);
      const canMove = mineMode.side === side || mineMode.isHost;
      const chips = members.length ? members.map((pl, mi) =>
        `<span class="team-chip">${pl.queueOrder}. ${escapeHtml(pl.name)}${pl.isYou ? '（你）' : ''} · ${characterById(pl.characterId)?.nameZh || '未选角'}${pl.queueOrder === 1 ? ' 首发' : ' 等待登场'}${canMove && members.length > 1 ? `<button type="button" data-move-queue="${pl.slot}:up" ${mi === 0 ? 'disabled' : ''} title="提前登场">↑</button><button type="button" data-move-queue="${pl.slot}:down" ${mi === members.length - 1 ? 'disabled' : ''} title="延后登场">↓</button>` : ''}</span>`)
        .join('<span class="team-arrow">→</span>')
        : '<span class="team-order-empty">等待加入</span>';
      return `<span class="team-order-label">${SIDES[side].label}出场顺序：</span>${chips}`;
    }).join('<span class="team-arrow">VS</span>');
  } else {
    teamOrder.hidden = true;
    teamOrder.innerHTML = '';
  }

  for (const btn of document.querySelectorAll('[data-move-queue]')) {
    btn.addEventListener('click', () => {
      const [slot, dir] = btn.dataset.moveQueue.split(':');
      if (onMoveQueue) onMoveQueue(Number(slot), dir);
    });
  }

  // Player slots: 1v1 two cards; team modes two team columns with
  // clickable empty slots to switch side.
  $('player-slots').classList.toggle('is-multiplayer-lobby',
    isTeamMode(room.mode) || isRelayMode(room.mode));
  if (isTeamMode(room.mode) || isRelayMode(room.mode)) {
    const columns = ['school', 'curse'].map((side) => {
      const members = room.players.filter((p) => p.side === side);
      const slots = [];
      for (let i = 0; i < room.teamSize; i += 1) {
        const member = members[i];
        if (member) slots.push(playerSlotHtml(member, member.slot, mineMode?.isHost));
        else {
          const mineHere = mineMode?.side === side;
          slots.push(`
            <article class="player-slot is-empty">
              <div class="slot-head"><span class="slot-label">${SIDES[side].label} · 空位</span></div>
              <p class="slot-empty-text">${mineHere ? '等待队友加入…把邀请链接发给朋友' : `可加入${SIDES[side].label}，或由房主补人机`}</p>
              <div class="slot-actions">
                ${mineHere ? '' : `<button type="button" class="btn-join-side" data-join-side="${side}">加入${SIDES[side].label}</button>`}
                ${mineMode?.isHost ? `<button type="button" class="btn-add-bot" data-add-bot="${side}">+ 添加人机</button>` : ''}
              </div>
            </article>`);
        }
      }
      return `<div class="team-column is-${side}">
        <h4 class="team-column-title">${SIDES[side].label} <span>${members.length}/${room.teamSize}</span></h4>
        ${slots.join('')}
      </div>`;
    }).join('<div class="team-vs">VS</div>');
    $('player-slots').innerHTML = `<div class="team-columns">${columns}</div>`;
    for (const btn of document.querySelectorAll('[data-join-side]')) {
      btn.addEventListener('click', () => onSelectSide && onSelectSide(btn.dataset.joinSide));
    }
  } else {
    const bySlot = [1, 2].map((slot) => room.players.find((p) => p.slot === slot) || null);
    $('player-slots').innerHTML = bySlot.map((p, i) => playerSlotHtml(p, i + 1, mineMode?.isHost)).join('');
  }

  for (const btn of document.querySelectorAll('[data-add-bot]')) {
    btn.addEventListener('click', () => onAddBot && onAddBot(btn.dataset.addBot || undefined));
  }
  for (const btn of document.querySelectorAll('[data-bot-remove]')) {
    btn.addEventListener('click', () => onRemoveBot && onRemoveBot(Number(btn.dataset.botRemove)));
  }
  for (const sel of document.querySelectorAll('[data-bot-difficulty]')) {
    sel.addEventListener('change', () => onSetBot
      && onSetBot(Number(sel.dataset.botDifficulty), { difficulty: sel.value }));
  }
  for (const sel of document.querySelectorAll('[data-bot-character]')) {
    sel.addEventListener('change', () => onSetBot
      && onSetBot(Number(sel.dataset.botCharacter), { characterId: sel.value }));
  }

  const mine0 = me();
  $('map-host-hint').textContent = mine0?.isHost ? '（房主可选，破坏 Stage 0-4 原图打到底）' : '（由房主选择）';
  $('map-grid').innerHTML = MAPS.map((map, i) => `
    <button type="button" class="map-card map-${map.id} ${room.mapId === map.id ? 'is-selected' : ''}"
            data-map="${map.id}" ${mine0?.isHost ? '' : 'disabled'}
            style="--accent:${map.accent}">
      <span class="map-preview" aria-hidden="true"><i></i><i></i><i></i></span>
      <span class="map-order">STAGE ${i + 1}</span>
      <strong>${map.name}</strong>
      <small>${map.nameEn}</small>
      <span class="map-desc">${map.desc}</span>
      <span class="map-state">${room.mapId === map.id ? '✓ 当前战场' : mine0?.isHost ? '点击选择' : '等待房主'}</span>
    </button>`).join('');
  for (const card of document.querySelectorAll('[data-map]')) {
    card.addEventListener('click', () => onSelectMap && onSelectMap(card.dataset.map));
  }

  // v2.21 free pick: every mode can pick any character. Faction
  // names stay as classification filter labels only.
  const teamMode = isFactionMode(room.mode);
  const factions = ['全部', ...new Set(CHARACTERS.map((c) => c.faction))];
  const activeFaction = window.__factionFilter || '全部';
  $('faction-filter').innerHTML = factions.map((f) =>
    `<button type="button" class="faction-btn ${f === activeFaction ? 'is-active' : ''}" data-faction="${f}">${f}</button>`).join('')
    + (teamMode
      ? '<span class="faction-note">任意选角（阵营只是分类名）；同队不能重复，点顺序条 ↑↓ 可换登场顺序，点空位可换边</span>'
      : '');
  for (const btn of document.querySelectorAll('[data-faction]')) {
    btn.addEventListener('click', () => {
      window.__factionFilter = btn.dataset.faction;
      render();
    });
  }
  $('character-grid').innerHTML = CHARACTERS
    .filter((c) => activeFaction === '全部' || c.faction === activeFaction)
    .map((c) => characterCardHtml(c, room)).join('');
  const detailEl = $('character-detail');
  const detailChar = characterById(previewId) || characterById(me()?.characterId) || CHARACTERS[0];
  if (detailEl && detailChar) detailEl.innerHTML = detailHtml(detailChar, room);
  for (const card of document.querySelectorAll('[data-character]')) {
    card.addEventListener('click', () => { previewId = card.dataset.character; onSelectCharacter(card.dataset.character); });
    const preview = () => {
      if (previewId === card.dataset.character) return;
      previewId = card.dataset.character;
      const c = characterById(previewId);
      if (detailEl && c) detailEl.innerHTML = detailHtml(c, room);
    };
    card.addEventListener('mouseenter', preview);
    card.addEventListener('focus', preview);
  }

  const mine = me();
  const readyBtn = $('btn-ready');
  readyBtn.disabled = !mine?.characterId;
  readyBtn.textContent = mine?.ready ? '取消准备' : '准备';
  readyBtn.classList.toggle('is-ready', Boolean(mine?.ready));

  const capacity = room.maxPlayers || 2;
  const joined = room.players.length;
  const readyCount = room.players.filter((p) => p.ready).length;
  $('ready-hint').textContent = joined < capacity
    ? `等待玩家加入（${joined}/${capacity}）…把邀请链接发给朋友，你可以先选边选角。`
    : !mine?.characterId
      ? '先选择你的角色。'
      : mine.ready && readyCount < capacity
        ? `你已准备，等待其他人准备（${readyCount}/${capacity}）…`
        : isTeamMode(room.mode) || isRelayMode(room.mode)
          ? `你是${mine.sideLabel}（出场顺序 ${mine.queueOrder || '-'}），全员选角并准备后自动开战。`
          : '双方选好角色并点击准备，即可开战。';

  $('match-ready').hidden = room.phase !== 'ready-check';
}
