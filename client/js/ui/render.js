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
      <p class="slot-character">${player.sideLabel ? `<b class="side-badge is-${player.side}">${player.sideLabel}</b> ` : ''}${
        player.team && player.team.length > 1
          ? player.team.map((id, i) => `${i + 1}.${characterById(id)?.nameZh || id}`).join(' → ')
          : character ? `${character.nameZh} · ${character.name}` : '尚未选择角色'}</p>
      <span class="ready-badge ${player.ready ? 'is-ready' : ''}">${player.ready ? '✓ 已准备' : '未准备'}</span>
    </article>`;
}

function characterCardHtml(character, room) {
  const mine = me();
  const teamMode = room && isTeamMode(room.mode);
  const relayMode = room && isRelayMode(room.mode);
  const orderIndex = relayMode ? (mine?.team || []).indexOf(character.id) : -1;
  const selectedByMe = relayMode ? orderIndex >= 0 : mine?.characterId === character.id;
  // 1v1: taken by opponent. 团战: taken by teammate. 车轮: queue toggle.
  const takenBy = relayMode ? null : room?.players.find((p) => !p.isYou
    && p.characterId === character.id
    && (!teamMode || p.side === mine?.side));
  const disabled = Boolean(takenBy) && !selectedByMe;
  return `
    <button type="button" class="character-card ${selectedByMe ? 'is-selected' : ''} ${disabled ? 'is-taken' : ''}"
            data-character="${character.id}" ${disabled ? 'disabled' : ''}
            style="--accent:${character.accent}">
      ${relayMode && selectedByMe ? `<span class="order-badge">${orderIndex + 1}</span>` : ''}
      <div class="character-art art-${character.id}" aria-hidden="true">
        ${portraitSvg(character.id)}
      </div>
      <div class="character-body">
        <p class="character-title">${character.title} · ${character.faction || ''} · HP ${character.hp || ''}</p>
        <h4>${character.nameZh} <span>${character.name}</span></h4>
        <p class="character-desc">${character.description}</p>
        <div class="tags">${character.tags.map((t) => `<span>${t}</span>`).join('')}</div>
        ${statBar('力量', character.stats.power, character.accent)}
        ${statBar('速度', character.stats.speed, character.accent)}
        ${statBar('射程', character.stats.range, character.accent)}
        <p class="character-state">${
          relayMode
            ? selectedByMe ? `✓ 第 ${orderIndex + 1} 位出场（点击移出）` : '点击加入出场顺序'
            : selectedByMe ? '✓ 你已选择'
              : takenBy ? (teamMode ? `队友 ${escapeHtml(takenBy.name)} 已选` : '已被对方选择')
                : '点击选择'
        }</p>
      </div>
    </button>`;
}

export function render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam }) {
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
    ? '（房主可选；车轮战=2人各选队伍排队轮换）' : '（由房主选择）';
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

  // 车轮战出场顺序条（◀▶ 调序）
  const teamOrder = $('team-order');
  if (isRelayMode(room.mode) && mineMode) {
    teamOrder.hidden = false;
    const team = mineMode.team || [];
    teamOrder.innerHTML = `<span class="team-order-label">你的出场顺序（${mineMode.sideLabel} ${team.length}/${room.teamSize}）：</span>`
      + (team.length ? team.map((id, i) => `
        <span class="team-chip">${i + 1}. ${characterById(id)?.nameZh || id}
          <button type="button" data-move="-1" data-index="${i}" ${i === 0 ? 'disabled' : ''} title="提前">◀</button>
          <button type="button" data-move="1" data-index="${i}" ${i === team.length - 1 ? 'disabled' : ''} title="延后">▶</button>
        </span>`).join('<span class="team-arrow">→</span>')
        : '<span class="team-order-empty">点击下方本阵营角色卡依次加入</span>');
    for (const btn of teamOrder.querySelectorAll('[data-move]')) {
      btn.addEventListener('click', () => {
        const next = [...team];
        const i = Number(btn.dataset.index);
        const j = i + Number(btn.dataset.move);
        [next[i], next[j]] = [next[j], next[i]];
        onReorderTeam && onReorderTeam(next);
      });
    }
  } else {
    teamOrder.hidden = true;
    teamOrder.innerHTML = '';
  }

  // Player slots: 1v1 two cards; team modes two team columns with
  // clickable empty slots to switch side.
  if (isTeamMode(room.mode)) {
    const columns = ['school', 'curse'].map((side) => {
      const members = room.players.filter((p) => p.side === side);
      const slots = [];
      for (let i = 0; i < room.teamSize; i += 1) {
        const member = members[i];
        if (member) slots.push(playerSlotHtml(member, member.slot));
        else {
          const mineHere = mineMode?.side === side;
          slots.push(`
            <button type="button" class="player-slot is-empty is-joinable" data-join-side="${side}"
                    ${mineHere ? 'disabled' : ''}>
              <div class="slot-head"><span class="slot-label">${SIDES[side].label} · 空位</span></div>
              <p class="slot-empty-text">${mineHere ? '等待队友加入…把邀请链接发给朋友' : `点击加入${SIDES[side].label}`}</p>
            </button>`);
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
    $('player-slots').innerHTML = bySlot.map((p, i) => playerSlotHtml(p, i + 1)).join('');
  }

  const mine0 = me();
  $('map-host-hint').textContent = mine0?.isHost ? '（房主可选，破坏达临界自动转移下一战场）' : '（由房主选择）';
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

  const teamMode = isFactionMode(room.mode);
  const mineSide = me()?.side;
  if (teamMode) {
    $('faction-filter').innerHTML = `<span class="faction-btn is-active">${SIDES[mineSide]?.label || ''}专属阵容</span>`
      + (isRelayMode(room.mode)
        ? '<span class="faction-note">车轮战只能选本阵营角色，按点击顺序出场</span>'
        : '<span class="faction-note">只能选本阵营角色，同队不能重复；点上方空位可换边</span>');
    const roster = SIDES[mineSide]?.roster || [];
    $('character-grid').innerHTML = CHARACTERS
      .filter((c) => roster.includes(c.id))
      .map((c) => characterCardHtml(c, room)).join('');
  } else {
    const factions = ['全部', ...new Set(CHARACTERS.map((c) => c.faction))];
    const activeFaction = window.__factionFilter || '全部';
    $('faction-filter').innerHTML = factions.map((f) =>
      `<button type="button" class="faction-btn ${f === activeFaction ? 'is-active' : ''}" data-faction="${f}">${f}</button>`).join('');
    for (const btn of document.querySelectorAll('[data-faction]')) {
      btn.addEventListener('click', () => {
        window.__factionFilter = btn.dataset.faction;
        render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam });
      });
    }
    $('character-grid').innerHTML = CHARACTERS
      .filter((c) => activeFaction === '全部' || c.faction === activeFaction)
      .map((c) => characterCardHtml(c, room)).join('');
  }
  for (const card of document.querySelectorAll('[data-character]')) {
    card.addEventListener('click', () => onSelectCharacter(card.dataset.character));
  }

  const mine = me();
  const readyBtn = $('btn-ready');
  readyBtn.disabled = isRelayMode(room.mode) ? (mine?.team || []).length !== room.teamSize : !mine?.characterId;
  readyBtn.textContent = mine?.ready ? '取消准备' : '准备';
  readyBtn.classList.toggle('is-ready', Boolean(mine?.ready));

  const capacity = room.maxPlayers || 2;
  const joined = room.players.length;
  const readyCount = room.players.filter((p) => p.ready).length;
  $('ready-hint').textContent = joined < capacity
    ? `等待玩家加入（${joined}/${capacity}）…把邀请链接发给朋友，你可以先选边选角。`
    : isRelayMode(room.mode) && (mine?.team || []).length !== room.teamSize
      ? `你是${mine.sideLabel}，按出场顺序选满 ${room.teamSize} 人（已选 ${(mine.team || []).length}）。`
      : !mine?.characterId
      ? '先选择你的角色。'
      : mine.ready && readyCount < capacity
        ? `你已准备，等待其他人准备（${readyCount}/${capacity}）…`
        : isTeamMode(room.mode)
          ? `你是${mine.sideLabel}，全员选角并准备后自动开战。`
          : '双方选好角色并点击准备，即可开战。';

  $('match-ready').hidden = room.phase !== 'ready-check';
}
