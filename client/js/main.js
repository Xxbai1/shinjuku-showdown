import { SocketClient } from './network/SocketClient.js';
import { getState, setState, subscribe, me } from './state/store.js';
import { render, toast } from './ui/render.js';
import { startBackdrop } from './game/BackdropScene.js';
import { NetworkSync } from './game/battle/NetworkSync.js';
import { soundFX } from './game/battle/SoundFX.js';
import { CHARACTERS, characterById } from './data/characters.js';
import { portraitSvg } from './ui/portraits.js';
import { settlementText, victoryName } from './ui/victory.js';
import { skillsFor, SKILL_KINDS } from '/shared/CharacterSkills.mjs';
import { settings, SKILL_KIND_ACTION } from './settings/keybinds.js';
import { HintEngine, hintText } from './settings/hints.js';
import { initSettings, openSettings, isSettingsOpen } from './ui/settings.js';
import { CHARACTER_MECHANICS, STATUS_EFFECTS } from '/shared/status.mjs';

const $ = (id) => document.getElementById(id);
const escHtml = (v) => String(v ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
window.addEventListener('error', (e) => console.error('[shinjuku] client error', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', (e) => console.error('[shinjuku] unhandled', e.reason));

const game = startBackdrop();

// Home manga roster strip: all 15 fighters as skewed portrait panels.
{
  const strip = $('home-roster');
  if (strip) {
    strip.innerHTML = CHARACTERS.map((c, i) =>
      `<figure class="roster-chip" style="--accent:${c.accent};--tilt:${i % 2 ? 1.6 : -1.6}deg" title="${escHtml(c.nameZh)} · ${escHtml(c.title)}">`
      + `<span class="roster-art">${portraitSvg(c.id)}</span>`
      + `<figcaption>${escHtml(c.nameZh.replace('・完全觉醒', ''))}</figcaption></figure>`).join('');
  }
}

const socket = new SocketClient({
  onConnectionChange: (connected) => setState({ connected }),
  onRoomState: (room) => setState({ room }),
});

subscribe(() => render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam, onMoveQueue, onAddBot, onRemoveBot, onSetBot }));

// ---- Battle wiring ----------------------------------------------------------

let battleScene = null;
let lastCountdownSecond = null;
let bannerTimer = null;

function showBanner(text, holdMs = 0) {
  const banner = $('battle-banner');
  banner.textContent = text;
  clearTimeout(bannerTimer);
  if (holdMs > 0) {
    bannerTimer = setTimeout(() => { banner.textContent = ''; }, holdMs);
  }
}

let skillBarKit = null;
let skillBarCharacterId = null;
const keyName = (actionId) => settings.label(actionId);

// ---- 团战倒下播报 / 车轮换人演出（缓速字幕+分段音频+登场特写）----
const VOICE_NAMES = { gojo: '五条悟', yuji: '虎杖悠仁', yuta: '乙骨忧太',
  sukuna: '宿傩', mahito: '真人', jogo: '漏瑚', kenjaku: '羂索', kashimo: '鹿紫云一',
  toji: '伏黑甚尔', nanami: '七海建人', maki: '禅院真希',
  megumi: '伏黑惠', nobara: '钉崎野蔷薇', yuki: '九十九由基', higuruma: '日车宽见' };
// Characters with recorded announcement mp3s. Toji has none yet:
// 车轮播报只显示字幕、不请求缺失文件、不报错（字幕兜底）。
const VOICE_AVAILABLE = new Set(['gojo', 'yuji', 'yuta', 'sukuna',
  'mahito', 'jogo', 'kenjaku', 'kashimo']);
const voiceCache = {};
function voiceClip(kind, characterId) {
  if (!VOICE_AVAILABLE.has(characterId)) return null; // 字幕兜底
  const key = `${kind}-${characterId}`;
  if (!voiceCache[key]) {
    voiceCache[key] = new Audio(`/assets/voice/${key}.mp3`);
    voiceCache[key].preload = 'auto';
  }
  return voiceCache[key];
}
function showFighterDown(event) {
  const overlay = $('fallen-overlay');
  overlay.hidden = false;
  const name = VOICE_NAMES[event.characterId] || event.characterId;
  const sideLabel = event.side === 'school' ? '咒术高专' : '诅咒方';
  const left = event.remaining ? event.remaining[event.side] : null;
  $('fallen-subtitle').textContent =
    `没来得及为${name}大人哀悼……（${sideLabel}还剩 ${left} 人）`;
  showBanner('K.O.', 900);
  if (!soundFX.muted) {
    const clip = voiceClip('fallen', event.characterId);
    if (clip) { clip.currentTime = 0; clip.play().catch(() => {}); }
  }
  clearTimeout(overlay._hideTimer);
  overlay._hideTimer = setTimeout(() => { overlay.hidden = true; }, 2600);
}
let swapVoiceToken = 0;
function playSwapVoice(fallen) {
  const token = ++swapVoiceToken;
  if (soundFX.muted) return;
  // Segmented announcement: fallen segment(s) then next segment(s),
  // chained on 'ended' so any fallen x next combo works (double swap
  // plays two fallen + two next segments).
  const queue = [
    ...fallen.map((x) => voiceClip('fallen', x.characterId)),
    ...fallen.map((x) => voiceClip('next', x.nextId)),
  ].filter(Boolean); // 无语音角色（如甚尔）跳过音频，字幕照常
  const playNext = (i) => {
    if (token !== swapVoiceToken || i >= queue.length) return;
    const clip = queue[i];
    clip.currentTime = 0;
    clip.onended = () => playNext(i + 1);
    clip.play().catch(() => playNext(i + 1));
  };
  playNext(0);
}
function showTeamSwap(event) {
  const fallen = event.fallen || [];
  if (!fallen.length) return;
  const overlay = $('team-swap-overlay');
  overlay.hidden = false;
  overlay.classList.remove('is-closeup');
  const names = fallen.map((x) => `${VOICE_NAMES[x.characterId] || x.characterId}${x.name ? `（${x.name}）` : ''}`).join('与');
  const nextNames = fallen.map((x) => `${VOICE_NAMES[x.nextId] || x.nextId}${x.nextName ? `（${x.nextName}）` : ''}`).join('与');
  $('swap-subtitle').textContent =
    `没来得及为${names}大人哀悼，接下来上场的是——${nextNames}！`;
  $('swap-closeup').hidden = true;
  showBanner(event.reason === 'timeout' ? 'TIME UP' : 'K.O.', 900);
  playSwapVoice(fallen);
  // Entrance close-up for the incoming fighter(s) after the mourning beat.
  clearTimeout(overlay._closeupTimer);
  overlay._closeupTimer = setTimeout(() => {
    const first = fallen[0];
    const character = characterById(first.nextId);
    overlay.classList.add('is-closeup');
    overlay.style.setProperty('--swap-accent', character?.accent || '#fff');
    $('swap-portrait').innerHTML = portraitSvg(first.nextId);
    $('swap-name').textContent = fallen.map((x) => `${VOICE_NAMES[x.nextId]}${x.nextName ? ` · ${x.nextName}` : ''}`).join(' / ');
    $('swap-side').textContent = fallen.length > 1
      ? '双方下一位 · 登场！'
      : `${first.side === 'school' ? '咒术高专' : '诅咒方'} · 队友登场接替！`;
    const closeup = $('swap-closeup');
    closeup.hidden = false;
    closeup.classList.remove('is-pop');
    void closeup.offsetWidth;
    closeup.classList.add('is-pop');
    soundFX.gradeSting(true);
  }, 2100);
  clearTimeout(overlay._hideTimer);
  overlay._hideTimer = setTimeout(() => { overlay.hidden = true; }, 4900);
}
function hideTeamSwap() {
  swapVoiceToken += 1;
  const fallen = $('fallen-overlay');
  if (fallen) fallen.hidden = true;
  const overlay = $('team-swap-overlay');
  if (overlay) overlay.hidden = true;
}

// Gojo half-HP BGM: starts when Gojo drops to <=50% HP and keeps
// playing (looped) even if he heals back to full; stops on battle
// close / new battle. Triggered from the synced snapshot, so both
// players hear it start at the same moment.
const gojoHalfBgm = new Audio('/assets/audio/gojo-half.mp3');
gojoHalfBgm.loop = true;
gojoHalfBgm.volume = 0.55;
let gojoHalfBgmStarted = false;
function updateGojoHalfBgm(snapshot) {
  if (gojoHalfBgmStarted) return;
  const ids = snapshot.fighters.map((f) => f.characterId);
  const isGojoVsSukuna = snapshot.fighters.length === 2
    && ids.includes('gojo') && ids.includes('sukuna');
  if (!isGojoVsSukuna) return; // half-HP BGM only in Gojo vs Sukuna
  const gojo = snapshot.fighters.find((f) => f.characterId === 'gojo');
  if (gojo && gojo.hp <= gojo.maxHp / 2 && gojo.hp > 0
    && ['fight', 'intro', 'fated-line'].includes(snapshot.phase)) {
    gojoHalfBgmStarted = true;
    gojoHalfBgm.currentTime = 0;
    gojoHalfBgm.play().catch(() => {});
    showBanner('♪ 五条悟半血 BGM ♪', 1400);
  }
}
function stopGojoHalfBgm() {
  gojoHalfBgmStarted = false;
  gojoHalfBgm.pause();
  gojoHalfBgm.currentTime = 0;
}
function buildSkillBar(characterId) {
  skillBarCharacterId = characterId;
  skillBarKit = skillsFor(characterId);
  // T passive slot first: display only (automatic, cannot be pressed).
  const passiveId = CHARACTER_MECHANICS[characterId]?.passiveMechanic;
  const passive = passiveId ? STATUS_EFFECTS[passiveId] : null;
  const passiveSlot = passive
    ? `<div class="skill-slot is-passive" title="被动・${passive.name}：${passive.description}（自动生效）">
      <span class="skill-key">T</span>
      <span class="skill-icon">${passive.icon}</span>
      <span class="skill-cost">被动</span>
    </div>` : '';
  const isToji = characterId === 'toji' || characterId === 'maki'; // 体力条
  const subSlot = `<div class="skill-slot is-substitution" id="skill-substitution"
    title="${isToji
      ? '无影闪身：硬直/防御硬直/被击飞时闪身到对手身后（18体力，CD5秒，现身无敌约1秒）'
      : characterId === 'higuruma'
        ? '上诉闪身：硬直/防御硬直/被击飞时闪身到对手身后（25蓝，CD7秒）'
        : '替身术：硬直/防御硬直/被击飞时瞬移到对手身后（25蓝，CD7秒）'}">
    <span class="skill-key">${keyName('substitution')}</span>
    <span class="skill-icon">${isToji ? '影' : characterId === 'higuruma' ? '诉' : '🪵'}</span>
    <span class="skill-cost">${isToji ? 18 : 25}</span>
    <div class="skill-cd" id="skill-cd-substitution"></div>
  </div>`;
  $('skill-bar').innerHTML = passiveSlot + SKILL_KINDS.map((kind) => {
    const skill = skillBarKit[kind];
    return `<div class="skill-slot is-${kind}" id="skill-${kind}" title="${skill.name}：${skill.description}">
      <span class="skill-key">${keyName(SKILL_KIND_ACTION[kind])}</span>
      <span class="skill-icon">${skill.icon}</span>
      <span class="skill-cost">${skill.cost > 0 ? skill.cost : '1次'}</span>
      <div class="skill-cd" id="skill-cd-${kind}"></div>
    </div>`;
  }).join('') + subSlot;
}

function updateSkillBar(snapshot) {
  if (!skillBarKit) return;
  const meFighter = snapshot.fighters.find((f) => f.slot === getState().youSlot);
  if (!meFighter) return;
  const subTotal = ['toji', 'maki'].includes(skillBarCharacterId) ? 300
    : skillBarCharacterId === 'megumi' ? 360 : 420;
  const subCost = ['toji', 'maki'].includes(skillBarCharacterId) ? 18
    : skillBarCharacterId === 'megumi' ? 20 : 25;
  const subCd = $('skill-cd-substitution');
  if (subCd) subCd.style.height = meFighter.substitutionCd > 0
    ? `${Math.min(100, (meFighter.substitutionCd / subTotal) * 100)}%` : '0%';
  const subEl = $('skill-substitution');
  if (subEl) subEl.classList.toggle('is-unaffordable',
    meFighter.energy < subCost || meFighter.substitutionCd > 0);
  for (const kind of SKILL_KINDS) {
    const skill = skillBarKit[kind];
    const slotEl = $(`skill-${kind}`);
    if (!slotEl) continue;
    if (kind === 'special' && skillBarCharacterId === 'yuta') {
      const stored = meFighter.buffs?.storedCopy;
      const iconEl = slotEl.querySelector('.skill-icon');
      if (iconEl) iconEl.textContent = stored ? stored.icon : skill.icon;
      slotEl.title = stored
        ? `已储存：${stored.name}（${Math.ceil(stored.ticks / 60)}秒内再按L强化释放，20蓝）`
        : `${skill.name}：${skill.description}`;
      slotEl.classList.toggle('is-stored-copy', Boolean(stored));
    }
    const remaining = meFighter.cooldowns ? meFighter.cooldowns[kind] : 0;
    const total = skill.cooldownTicks || 1;
    $(`skill-cd-${kind}`).style.height = remaining > 0
      ? `${Math.min(100, (remaining / total) * 100)}%` : '0%';
    const rctSpent = kind === 'rct' && meFighter.buffs?.rctUsed;
    const freeDomain = kind === 'domain' && meFighter.buffs?.freeDomain;
    const costEl = slotEl.querySelector('.skill-cost');
    if (costEl) costEl.textContent = freeDomain ? '免费' : (skill.cost > 0 ? skill.cost : '1次');
    const foeFighter = snapshot.fighters.find(
      (f) => f.slot !== meFighter.slot && f.active !== false);
    const executionerLocked = skill.id === 'higuruma-executioner'
      && !meFighter.executionerSword
      && !(foeFighter && foeFighter.crimeOwner === meFighter.slot
        && foeFighter.crimeCharges >= 3);
    const confiscated = meFighter.confiscated
      && ['skill1', 'skill2', 'special', 'ultimate', 'domain'].includes(kind);
    slotEl.classList.toggle('is-unaffordable',
      (!freeDomain && meFighter.energy < skill.cost) || remaining > 0
      || rctSpent || executionerLocked || confiscated);
    if (executionerLocked) {
      slotEl.title = `处刑人一剑未解锁：敌人罪状需≥3（当前 ${foeFighter?.crimeOwner === meFighter.slot ? foeFighter.crimeCharges : 0} 条）或等有罪判决`;
    } else if (confiscated) {
      slotEl.title = '术式已被诛伏赐死没收：只能普攻/格挡/移动，等审判';
    }
    slotEl.classList.toggle('is-spent', Boolean(rctSpent));
    const myOrbs = (snapshot.projectiles || [])
      .filter((proj) => proj.ownerSlot === meFighter.slot);
    const blueOut = myOrbs.some((proj) => proj.skillId === 'gojo-blue');
    const redOut = myOrbs.some((proj) => proj.skillId === 'gojo-red');
    const active = (kind === 'awakening' && meFighter.buffs?.awakening)
      || (kind === 'special' && meFighter.buffs?.infinity)
      || (kind === 'domain' && snapshot.domain?.ownerSlot === meFighter.slot)
      || (kind === 'skill1' && blueOut)
      || (kind === 'skill2' && redOut)
      || (kind === 'ultimate' && blueOut && redOut);
    slotEl.classList.toggle('is-active', Boolean(active));
  }
}

let lastHudAt = 0;
function updateHud(snapshot) {
  const nowMs = performance.now();
  if (nowMs - lastHudAt < 50 && snapshot.phase === 'fight') return;
  lastHudAt = nowMs;
  updateGojoHalfBgm(snapshot);
  updateSkillBar(snapshot);
  $('screen-battle').classList.toggle('is-multiplayer', Boolean(snapshot.team));
  const hudFighters = snapshot.team
    ? [snapshot.fighters.find((f) => f.side === 'school' && f.active !== false),
       snapshot.fighters.find((f) => f.side === 'curse' && f.active !== false)].filter(Boolean)
    : snapshot.fighters;
  hudFighters.forEach((fighter, hudIndex) => {
    const hudSlot = hudIndex + 1;
    const character = characterById(fighter.characterId);
    const hpPct = Math.max(0, (fighter.hp / fighter.maxHp) * 100);
    $(`hud-name-${hudSlot}`).textContent =
      `${fighter.name} · ${character ? character.nameZh : ''}${['toji', 'maki'].includes(fighter.characterId) ? ' · 体力' : ''}${fighter.slot === getState().youSlot ? '（你）' : ''}`;
    // Avatar frame + theme accent + energy cost ticks (rebuilt only
    // when the displayed character changes, e.g. relay swap-in).
    const sideEl = $(`hud-avatar-${hudSlot}`)?.closest('.hud-side');
    if (sideEl && sideEl.dataset.characterId !== fighter.characterId) {
      sideEl.dataset.characterId = fighter.characterId;
      sideEl.style.setProperty('--hud-accent',
        character?.accent || '#57c8ff');
      $(`hud-avatar-${hudSlot}`).innerHTML = portraitSvg(fighter.characterId);
      const kit = skillsFor(fighter.characterId);
      const tickKinds = [['skill1', 'U'], ['skill2', 'I'],
        ['special', 'L'], ['ultimate', 'H'], ['domain', 'G']];
      $(`energy-ticks-${hudSlot}`).innerHTML = tickKinds
        .filter(([kind]) => kit[kind] && kit[kind].cost > 0)
        .map(([kind, label]) => {
          const pct = Math.min(100, kit[kind].cost);
          const pos = hudSlot === 2 ? `right:${pct}%` : `left:${pct}%`;
          return `<span class="energy-tick" data-cost="${kit[kind].cost}"
            style="${pos}" title="${label} ${kit[kind].name} 耗蓝${kit[kind].cost}"><i>${label}</i></span>`;
        }).join('');
    }
    const hpNum = $(`hp-num-${hudSlot}`);
    if (hpNum) hpNum.textContent = `${Math.ceil(fighter.hp)}`;
    const hpFill = $(`hp-${hudSlot}`);
    hpFill.style.width = `${hpPct}%`;
    hpFill.classList.toggle('is-low', hpPct <= 30);
    hpFill.classList.toggle('is-regenerating', Boolean(fighter.buffs?.passiveRegen));
    $(`hp-ghost-${hudSlot}`).style.width = `${hpPct}%`;
    const postureFill = $(`posture-${hudSlot}`);
    if (postureFill) {
      postureFill.style.width = `${fighter.posture || 0}%`;
      postureFill.classList.toggle('is-danger', (fighter.posture || 0) >= 70 && !fighter.guardBroken);
      postureFill.classList.toggle('is-broken', Boolean(fighter.guardBroken));
    }
    const energyFill = $(`energy-${hudSlot}`);
    energyFill.style.width = `${fighter.energy}%`;
    energyFill.classList.toggle('is-full', fighter.energy >= 100);
    energyFill.classList.toggle('is-stamina',
      ['toji', 'maki'].includes(fighter.characterId));
    energyFill.title = ['toji', 'maki'].includes(fighter.characterId) ? '体力' : '咒力';
    const ticksEl = $(`energy-ticks-${hudSlot}`);
    if (ticksEl) {
      for (const tick of ticksEl.children) {
        tick.classList.toggle('is-lit',
          fighter.energy >= Number(tick.dataset.cost));
      }
    }
    const statusEl = $(`status-${hudSlot}`);
    const statuses = fighter.buffs?.statuses || [];
    const statusHtml = statuses.map((s) => {
      // Round to 10% steps: rewriting innerHTML 60x/s caused jank/freezes.
      const pct = s.durationTicks > 0
        ? Math.round(Math.max(0, Math.min(100,
          (s.remainingTicks / s.durationTicks) * 100)) / 10) * 10 : 0;
      return `<span class="status-chip is-${s.type}" title="${s.name}">
        <b>${s.icon}</b>${s.name}${s.stackCount > 1 ? ` ×${s.stackCount}` : ''}
        <i style="width:${pct}%"></i></span>`;
    }).join('');
    if (statusEl.innerHTML !== statusHtml) statusEl.innerHTML = statusHtml;
    const comboEl = $(`combo-${hudSlot}`);
    const comboHtml = fighter.comboCount >= 2
      ? `COMBO ${fighter.comboCount}<small>${fighter.comboDamage} 伤害</small>`
      : '';
    if (comboEl.innerHTML !== comboHtml) {
      comboEl.innerHTML = comboHtml;
      comboEl.classList.toggle('is-high', fighter.comboCount >= 6);
      if (comboHtml) {
        comboEl.classList.remove('is-pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('is-pop');
        setTimeout(() => comboEl.classList.remove('is-pop'), 140);
      }
    }
  });
  // 多人 HUD: 紧凑队列头像条贴在各自血条下方（一份信息，不再叠大面板）。
  // 小头像 + 名字 + 血量细条 + 状态（出战高亮/等待半透明/倒下灰叉）。
  if (snapshot.team) {
    for (const side of snapshot.team.sides) {
      const row = $(side.side === 'school' ? 'team-1' : 'team-2');
      const html = `<span class="queue-label">${side.side === 'school' ? '高专' : '诅咒'} ${side.remaining}</span>`
        + side.members.map((m) => {
          const c = characterById(m.characterId);
          const pct = Math.max(0, Math.min(100, Math.round((m.hp / m.maxHp) * 100)));
          const you = m.slot === getState().youSlot;
          const stateIcon = m.state === 'down' ? '✕' : m.state === 'waiting' ? '◷' : '▶';
          const title = `${m.order ? `${m.order}. ` : ''}${c?.nameZh || m.characterId}（${m.name}）`
            + `${you ? '（你）' : ''}${m.disconnected ? ' · 断线' : ''}`
            + ` · ${m.state === 'down' ? '倒下' : m.state === 'waiting' ? '等待登场' : `出战 HP ${m.hp}`}`;
          return `<span class="queue-chip is-${m.state}${you ? ' is-you' : ''}" title="${escHtml(title)}"
            style="--accent:${c?.accent || '#888'}">
            <span class="qc-avatar">${portraitSvg(m.characterId)}<i>${stateIcon}</i></span>
            <span class="qc-meta"><span class="qc-name">${escHtml(m.name)}${you ? '·你' : ''}</span>
            <span class="qc-track"><i style="width:${pct}%"></i></span></span>
          </span>`;
        }).join('');
      if (row.innerHTML !== html) row.innerHTML = html;
    }
  } else {
    $('team-1').innerHTML = ''; $('team-2').innerHTML = '';
  }
  const timer = $('hud-timer');
  timer.textContent = snapshot.timeLeft;
  timer.classList.toggle('is-low', snapshot.timeLeft <= 10);

  const fatedOverlay = $('fated-overlay');
  if (snapshot.phase === 'fated-title' && snapshot.fated) {
    fatedOverlay.hidden = false;
    $('fated-title').textContent = snapshot.fated.title;
    $('fated-subtitle').textContent = snapshot.fated.subtitle;
    $('fated-line').textContent = '';
    fatedOverlay.classList.remove('is-line');
  } else if (snapshot.phase === 'fated-line' && snapshot.fated) {
    fatedOverlay.hidden = false;
    $('fated-title').textContent = '五条悟';
    $('fated-subtitle').textContent = 'SATORU GOJO';
    $('fated-line').textContent = `「${snapshot.fated.line.text}」`;
    fatedOverlay.classList.add('is-line');
  } else {
    fatedOverlay.hidden = true;
  }
  if (snapshot.phase === 'countdown') {
    const second = Math.ceil((snapshot.countdownTicks - snapshot.phaseTick) / 60);
    if (second !== lastCountdownSecond && second > 0) {
      lastCountdownSecond = second;
      showBanner(String(second));
      soundFX.count(false);
    }
  } else if (snapshot.phase === 'end') {
    showBanner(snapshot.endReason === 'ko' ? 'K.O.' : 'TIME UP');
    // ~2.8s victory演出 first, then settlement.
    if (snapshot.phaseTick > 170 && snapshot.result) {
      showSettlement(snapshot.result);
    }
  }
}

let settlementShownFor = null;
function showSettlement(result) {
  const key = `${result.winnerSlot}-${result.battleSeconds}-`
    + result.fighters.map((f) => f.hp).join('-');
  if (settlementShownFor === key) return;
  settlementShownFor = key;
  const box = $('battle-end');
  const winner = result.winner;
  const loser = result.loser;
  // Title/line/theme come from the synced result only, so whoever
  // actually won is who gets named, identically on both clients.
  const view = settlementText(result);
  box.hidden = false;
  box.dataset.winner = view.winnerId || 'draw';
  box.classList.toggle('is-gojo', view.winnerId === 'gojo');
  box.classList.toggle('is-sukuna', view.winnerId === 'sukuna');
  box.style.setProperty('--win-accent', view.theme.accent);
  box.style.setProperty('--win-accent2', view.theme.accent2);
  box.style.setProperty('--win-glow', view.theme.glow);
  box.style.setProperty('--win-ink', view.theme.ink);
  // Restart the pop animations even if the box was shown last round.
  box.classList.remove('is-pop');
  void box.offsetWidth;
  box.classList.add('is-pop');
  $('result-portrait').innerHTML = winner ? portraitSvg(winner.characterId) : '';
  $('battle-result').textContent = result.team
    ? (result.winnerSide
      ? `${result.winnerSide === 'school' ? '咒术高专' : '诅咒方'}获胜！${view.title}`
      : '平局！两队同归于尽。')
    : view.title;
  $('result-joke').textContent = view.line;
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const maxCombo = Math.max(...result.fighters.map((f) => f.maxCombo));
  const chip = (label, value) => `<span class="result-chip"><b>${esc(value)}</b>${esc(label)}</span>`;
  const versus = result.team
    ? `<div class="result-versus"><span class="rv-win">咒术高专</span><span class="rv-vs">VS</span><span class="rv-lose">诅咒方</span></div>`
    : winner && loser
    ? `<div class="result-versus"><span class="rv-win">${esc(victoryName(winner.characterId))}（${esc(winner.name)}）</span>`
      + `<span class="rv-vs">VS</span>`
      + `<span class="rv-lose">${esc(victoryName(loser.characterId))}（${esc(loser.name)}）</span></div>`
    : `<div class="result-versus">${result.fighters
      .map((f) => `<span>${esc(victoryName(f.characterId))}（${esc(f.name)}）</span>`)
      .join('<span class="rv-vs">VS</span>')}</div>`;
  const teamLines = result.team ? `<div class="result-teams">${result.team.sides.map((side) =>
    `<div class="result-team"><b>${side.side === 'school' ? '咒术高专' : '诅咒方'}${result.winnerSide === side.side ? ' ★获胜' : ''}</b>`
    + (result.team.kind === 'relay'
      ? side.roster.map((entry) => `<span class="rt-${entry.state}">${victoryName(entry.characterId)}（${esc(entry.name)}）${entry.state === 'down' ? ' ✕倒下' : entry.state === 'active' ? ' ★存活' : ' 未登场'}</span>`).join('')
      : side.members.map((m) => `<span class="rt-${m.state}">${victoryName(m.characterId)}（${esc(m.name)}）${m.state === 'down' ? ' ✕倒下' : ` ★存活 HP ${m.hp}`}</span>`).join(''))
    + '</div>').join('')}</div>` : '';
  $('result-brief').innerHTML = versus + teamLines
    + '<div class="result-stats">'
    + result.fighters.map((f) => chip(`${victoryName(f.characterId)} 剩余 HP`, f.hp)).join('')
    + (winner ? chip('赢家总伤害', winner.damageDealt) : '')
    + chip('最高 COMBO', maxCombo)
    + chip('战斗时间', `${result.battleSeconds}s`)
    + '</div>';
  soundFX.gradeSting(true);
}


// ---- Settings: dynamic key labels everywhere + contextual hints ----
const hintEngine = new HintEngine();
hintEngine.enabled = settings.hintsEnabled;
let hintHideTimer = null;
function showHint(text) {
  const el = $('battle-hint');
  if (!el || !settings.hintsEnabled) return;
  el.textContent = text;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-visible'));
  clearTimeout(hintHideTimer);
  hintHideTimer = setTimeout(() => {
    el.classList.remove('is-visible');
    setTimeout(() => { el.hidden = true; }, 380);
  }, 2600);
}
function hideHint() {
  const el = $('battle-hint');
  if (!el) return;
  clearTimeout(hintHideTimer);
  el.classList.remove('is-visible');
  el.hidden = true;
}
function compactControlsHtml() {
  const k = keyName;
  return `<span><b>${k('left')}/${k('right')}</b> 移动</span><span><b>${k('jump')}</b> 跳</span>`
    + `<span><b>${k('guard')}</b> 防御</span><span><b>${k('attack')}</b> 普攻</span>`
    + `<span><b>${k('shunpo')}</b> 瞬步</span><span><b>${k('substitution')}</b> 替身</span>`
    + `<span><b>Esc</b> ⚙设置</span>`;
}
function fullControlsHtml() {
  const k = keyName;
  return `<span><b>${k('left')}/${k('right')}</b> 移动</span><span><b>${k('jump')}</b> 跳（空中再按二段跳）</span>`
    + `<span><b>${k('guard')}</b> 防御</span><span><b>${k('attack')}</b> 普攻连招</span>`
    + `<span><b>${k('blackflash')}</b> 黑闪时机</span><span><b>${k('dash')}</b>/双击方向 冲刺</span>`
    + `<span><b>${k('shunpo')}</b> 瞬步（耗8蓝）</span><span><b>${k('substitution')}</b> 替身术（硬直/防御硬直脱身耗25蓝·CD7秒·现身无敌0.8秒+移速爆发·攻击提前结束）</span>`
    + `<span>击飞后朝敌方向+<b>${k('attack')}</b> 追击</span><span>防住瞬间<b>${k('attack')}</b> 弹反</span>`
    + `<span>防御中<b>${k('dash')}</b> 格挡推开</span><span>平台上双击<b>${k('guard')}</b> 或 <b>${k('guard')}</b>+<b>${k('jump')}</b> 下落</span>`
    + `<span>被击飞方向+<b>${k('jump')}</b> 空中受身</span>`
    + `<span><b>${k('skill1')}/${k('skill2')}</b> 技能</span><span><b>${k('special')}</b> 特殊</span>`
    + `<span><b>${k('ultimate')}</b> 奥义</span><span><b>${k('domain')}</b> 领域</span>`
    + `<span><b>T</b> 被动</span><span><b>${k('rct')}</b> 反转术式</span>`;
}
// Bottom controls bar state: 'compact' (one line, auto-fades after battle
// start) -> 'collapsed' (tiny tab only); hovering the screen bottom or the
// tab expands the full version. Hints off hides bar + tab entirely; the
// corner mute/settings buttons always stay.
let controlsMode = 'compact';
let controlsFadeTimer = null;
let controlsCollapseTimer = null;
function setControlsMode(mode) {
  if (controlsMode === mode) return;
  controlsMode = mode;
  renderControls();
}
function showCompactControls(ms = 8000) {
  if (!settings.hintsEnabled) return;
  clearTimeout(controlsFadeTimer);
  clearTimeout(controlsCollapseTimer);
  controlsMode = 'compact';
  renderControls();
  controlsFadeTimer = setTimeout(() => setControlsMode('collapsed'), ms);
}
function expandControls() {
  if (!settings.hintsEnabled) return;
  clearTimeout(controlsFadeTimer);
  clearTimeout(controlsCollapseTimer);
  controlsCollapseTimer = null;
  setControlsMode('expanded');
}
function scheduleCollapseControls() {
  if (controlsMode !== 'expanded' || controlsCollapseTimer) return;
  controlsCollapseTimer = setTimeout(() => {
    controlsCollapseTimer = null;
    setControlsMode('collapsed');
  }, 700);
}
function renderControls() {
  const bar = $('battle-controls');
  const tab = $('battle-controls-tab');
  const corner = $('battle-corner');
  const hintsOn = settings.hintsEnabled;
  if (bar) {
    bar.innerHTML = controlsMode === 'expanded' ? fullControlsHtml() : compactControlsHtml();
    bar.classList.toggle('is-expanded', hintsOn && controlsMode === 'expanded');
    bar.classList.toggle('is-compact', hintsOn && controlsMode === 'compact');
    bar.classList.toggle('is-collapsed', !hintsOn || controlsMode === 'collapsed');
    bar.setAttribute('aria-hidden', String(!hintsOn || controlsMode === 'collapsed'));
    $('screen-battle')?.classList.toggle('controls-expanded', hintsOn && controlsMode === 'expanded');
  }
  if (tab) tab.hidden = !hintsOn || controlsMode !== 'collapsed';
  if (corner) {
    corner.innerHTML = `<button id="btn-mute" class="btn btn-ghost btn-small" type="button" title="音效开关">${soundFX.muted ? '🔇' : '🔊'}</button>`
      + `<button id="btn-settings-battle" class="btn btn-ghost btn-small" type="button" title="设置（Esc）">⚙</button>`;
    $('btn-mute').addEventListener('click', (event) => {
      const muted = soundFX.toggleMute();
      gojoHalfBgm.muted = muted;
      event.currentTarget.textContent = muted ? '🔇' : '🔊';
    });
    $('btn-settings-battle').addEventListener('click', openSettingsPanel);
  }
  const home = $('home-controls');
  if (home) {
    const k = keyName;
    home.innerHTML = `操作：<b>${k('left')}/${k('right')}</b> 移动 · <b>${k('jump')}</b> 跳跃 · `
      + `<b>${k('guard')}</b> 防御 · <b>${k('attack')}</b> 普攻 · <b>${k('dash')}</b> 冲刺 · `
      + `<b>${k('shunpo')}</b> 瞬步 · <b>${k('skill1')}/${k('skill2')}/${k('special')}</b> 技能 · `
      + `<b>${k('ultimate')}</b> 奥义 · <b>${k('domain')}</b> 领域 · <b>${k('blackflash')}</b> 黑闪 · `
      + `<b>${k('rct')}</b> 反转术式 · <b>${k('substitution')}</b> 替身术（可在⚙设置里改键）`;
  }
}
function openSettingsPanel() {
  // Battle keeps running online; drop held keys so the fighter stops.
  if (network.controller) network.controller.onBlur();
  openSettings();
}
initSettings(() => {
  hintEngine.enabled = settings.hintsEnabled;
  if (!settings.hintsEnabled) {
    hideHint();
    clearTimeout(controlsFadeTimer);
    clearTimeout(controlsCollapseTimer);
    controlsCollapseTimer = null;
    controlsMode = 'collapsed';
    renderControls();
  } else if (getState().inBattle) {
    showCompactControls();
  } else {
    renderControls();
  }
  if (skillBarCharacterId) buildSkillBar(skillBarCharacterId);
});
renderControls();
// Hovering the bottom edge (or the collapsed tab) expands the full
// controls; moving away collapses back to the tab.
document.addEventListener('mousemove', (event) => {
  if (!settings.hintsEnabled || !getState().inBattle) return;
  if (event.clientY >= window.innerHeight - 72) expandControls();
  else scheduleCollapseControls();
});
$('battle-controls-tab')?.addEventListener('mouseenter', expandControls);
$('battle-controls-tab')?.addEventListener('click', expandControls);
$('battle-controls')?.addEventListener('mouseenter', expandControls);
$('battle-controls')?.addEventListener('mouseleave', scheduleCollapseControls);
$('btn-settings-home').addEventListener('click', openSettingsPanel);
$('btn-settings-lobby').addEventListener('click', openSettingsPanel);
window.addEventListener('keydown', (event) => {
  if (event.code === 'Escape' && getState().inBattle && !isSettingsOpen()
      && !/INPUT|TEXTAREA/.test(document.activeElement?.tagName || '')) {
    openSettingsPanel();
  }
});

// Hint context from each snapshot: only at the relevant moment.
let fightStartedAt = null;
let wasActive = false;
function evaluateHints(snapshot) {
  if (!settings.hintsEnabled) return;
  const meFighter = snapshot.fighters.find((f) => f.slot === getState().youSlot);
  if (!meFighter) return;
  if (snapshot.phase === 'fight' && fightStartedAt === null) {
    fightStartedAt = performance.now();
  }
  if (snapshot.phase !== 'fight') fightStartedAt = null;
  const active = meFighter.active !== false && meFighter.hp > 0;
  const justBecameActive = active && !wasActive && snapshot.phase === 'fight'
    && fightStartedAt !== null && performance.now() - fightStartedAt > 6000;
  wasActive = active;
  const kit = skillBarKit;
  const domainWarning = Boolean(snapshot.domain
    && snapshot.domain.ownerSlot !== meFighter.slot
    && (snapshot.pendingAttacks || []).some((a) =>
      Math.abs(a.x - meFighter.x) < (a.radius || 60) + 50));
  const hintId = hintEngine.evaluate({
    phase: snapshot.phase,
    active,
    fightAgeMs: fightStartedAt === null ? null : performance.now() - fightStartedAt,
    energy: meFighter.energy,
    skillCost: kit ? Math.min(kit.skill1.cost, kit.skill2.cost) : null,
    ultimateCost: kit ? kit.ultimate.cost : null,
    blackFlashWindow: meFighter.buffs?.blackFlashInTicks != null,
    posture: meFighter.posture || 0,
    guardBroken: Boolean(meFighter.guardBroken),
    domainWarning,
    justBecameActive,
    pursuitWindow: (meFighter.pursuitWindow || 0) > 0,
    canSubstitute: ['hitstun', 'launched', 'blockstun'].includes(meFighter.state)
      && meFighter.energy >= 25 && !(meFighter.substitutionCd > 0),
    parryWindow: (meFighter.parryWindow || 0) > 0,
  }, performance.now());
  if (hintId) {
    showHint(hintText(hintId, keyName, { ultimateName: kit?.ultimate?.name, characterId: skillBarCharacterId }));
  }
}

const network = new NetworkSync(socket, {
  onStart: ({ youSlot, snapshot }) => {
    setState({ inBattle: true, youSlot });
    settlementShownFor = null;
    hideTeamSwap();
    stopGojoHalfBgm();
    $('battle-end').hidden = true;
    $('rematch-status').textContent = snapshot.fighters.length > 2
      ? '全员都点 REMATCH 即可重赛（保留队伍与选角）。'
      : '双方都点「再来一局」即可重赛。';
    lastCountdownSecond = null;
    soundFX.ensure();
    if (game) {
      battleScene = game.scene.getScene('BattleScene');
      battleScene.network = network;
      if (game.scene.isActive('BattleScene')) {
        battleScene.resetFx(); // rematch: scene already running
      } else {
        game.scene.stop('BackdropScene');
        game.scene.start('BattleScene');
      }
      // Scene create() runs async; layout once it is up.
      setTimeout(() => battleScene.layout && battleScene.layout(), 60);
    }
    const meFighter = snapshot.fighters.find((f) => f.slot === youSlot);
    if (meFighter) buildSkillBar(meFighter.characterId);
    updateHud(snapshot);
    hintEngine.reset();
    fightStartedAt = null;
    wasActive = false;
    showCompactControls(8000);
    if (settings.hintsEnabled) {
      toast(snapshot.fated
        ? `宿命对决！完成 QTE 吟唱/防御，双方各有一次免费领域（${keyName('domain')}）。${keyName('attack')} 普攻（第三击后 ${keyName('blackflash')} 黑闪），${keyName('skill1')}/${keyName('skill2')} 技能，${keyName('special')} 特殊，${keyName('ultimate')} 奥义，${keyName('rct')} 反转术式。`
        : snapshot.team?.kind === 'relay'
          ? (snapshot.fighters.find((f) => f.slot === youSlot)?.active === false
            ? '真人车轮战：你排队等待登场，先观战队友；队友倒下后你满血接替。'
            : `真人车轮战：你是首发！${keyName('attack')} 普攻，${keyName('skill1')}/${keyName('skill2')} 技能，${keyName('ultimate')} 奥义，${keyName('domain')} 领域。`)
          : `开战：${keyName('attack')} 普攻（第三击后 ${keyName('blackflash')} 黑闪），${keyName('skill1')}/${keyName('skill2')} 技能，${keyName('special')} 特殊，${keyName('ultimate')} 奥义，${keyName('domain')} 领域，${keyName('rct')} 反转术式，T 被动自动生效。`);
    }
  },
  // v2.32.4 antifreeze: HUD DOM writes at 30Hz (phase changes and
  // settlement always immediate) — 60Hz full HUD rewrites were a
  // jank/freeze source on weaker machines.
  onState: (snapshot) => {
    if (snapshot.phase !== 'fight' || (snapshot.tick || 0) % 2 === 0) {
      updateHud(snapshot);
    }
    evaluateHints(snapshot);
  },
  onStale: (stale) => {
    if (stale) showBanner('⚠ 连接中断，正在等待服务器…', 0);
    else showBanner('已恢复连接', 900);
  },
  onEvent: (event) => {
    if (battleScene) battleScene.handleEvent(event);
    if (event.type === 'team-swap') {
      showTeamSwap(event);
    }
    if (event.type === 'team-swap-done') {
      hideTeamSwap();
      if (event.fighters?.some((f) => f.slot === getState().youSlot)) {
        showHint(hintText('your-turn', keyName));
      }
      const mine = event.fighters?.find((f) => f.slot === getState().youSlot);
      if (mine) buildSkillBar(mine.characterId);
    }
    if (event.type === 'fighter-down') {
      showFighterDown(event);
      if (event.slot === getState().youSlot) {
        toast('你倒下了，观战队友打完这一局。');
      }
    }

    if (event.type === 'fight-start') {
      showBanner('FIGHT!', 650);
      soundFX.count(true);
    }
    if (event.type === 'skill-start'
        && ['ultimate', 'domain', 'awakening'].includes(event.kind)) {
      showBanner(event.name, 1100);
    }
    if (event.type === 'blackflash') {
      const ui = $('blackflash-ui');
      ui.hidden = false;
      $('bf-chain').textContent = `×${event.chain}`;
      $('bf-grade').textContent = event.grade;
      ui.classList.remove('is-pop');
      void ui.offsetWidth;
      ui.classList.add('is-pop');
      clearTimeout(ui._hideTimer);
      ui._hideTimer = setTimeout(() => { ui.hidden = true; }, 2600);
    }
    if (event.type === 'blackflash-miss') {
      $('blackflash-ui').hidden = true;
    }
    if (event.type === 'domain-clash') {
      if (event.clashImage) {
        // Gojo vs Sukuna only (server decides): manga panel, then 领域抵消.
        const overlay = $('domain-clash-overlay');
        overlay.hidden = false;
        overlay.classList.remove('is-pop');
        void overlay.offsetWidth;
        overlay.classList.add('is-pop');
        setTimeout(() => {
          overlay.hidden = true;
          showBanner('领域抵消！', 1100);
        }, 1600);
      } else {
        // Any other pairing: no image, just the cancellation banner.
        showBanner('领域抵消！', 1100);
      }
    }
    if (event.type === 'rct-heal') {
      showBanner(event.skillId === 'toji-body'
        ? `超常肉体！HP +${event.healed} · 体力 +${event.energyRestored || 40}`
        : event.skillId === 'maki-limit'
          ? '肉体极限！异常解除 · 体力回满'
          : event.skillId === 'megumi-round-deer'
            ? `圆鹿！HP +${event.healed}`
            : event.skillId === 'yuki-rct'
              ? `反转术式！HP +${event.healed} · 异常解除`
        : event.slot === getState().youSlot
          ? `反转术式！HP 回满（+${event.healed}）`
          : `反转术式！（+${event.healed}）`, 1200);
    }
    if (event.type === 'skill-denied' && event.slot === getState().youSlot) {
      soundFX.denied();
      const reasons = {
        energy: ['toji', 'maki'].includes(skillBarCharacterId) ? '体力不足' : '咒力不足', cooldown: '技能冷却中',
        passive: '被动触发，无法手动释放',
        'ground-only': '该技能只能地面释放', 'already-used': '该技能每局只能用一次',
        'fusion-missing': `虚式・茈需要苍（${keyName('skill1')}）与赫（${keyName('skill2')}）同时在场才能融合`,
        'rct-used': '反转术式本局已经用过了', 'rct-full': 'HP 已满，不需要反转术式',
        'rct-state': '反转术式只能在地面自由行动时使用', 'rct-dead': '已倒下，无法使用反转术式', burnout: '术式熔断中，暂时无法使用术式',
        confiscated: '术式已被诛伏赐死没收！只能普攻/格挡/移动，等审判',
        'executioner-locked': `处刑人一剑未解锁：敌人罪状需≥3（当前 ${event.charges ?? 0} 条），或等有罪判决`, 
      };
      toast(reasons[event.reason] || '技能无法释放');
    }
  },
  onClosed: (payload) => {
    hideTeamSwap();
    stopGojoHalfBgm();
    setState({ inBattle: false, youSlot: null });
    showBanner('');
    $('battle-end').hidden = true;
    if (game) {
      game.scene.stop('BattleScene');
      game.scene.start('BackdropScene');
    }
    if (payload && payload.reason === 'opponent-disconnected') {
      toast('一队玩家全部断开，战斗结束，已返回大厅。');
    }
  },
  onRematchVotes: (votes, snapshot) => {
    const fighters = snapshot?.fighters || [];
    const label = (f) => `${VOICE_NAMES[f.characterId] || f.characterId} ${votes.includes(f.slot) ? 'Ready ✓' : 'Waiting…'}`;
    $('rematch-status').textContent = fighters.length
      ? fighters.map(label).join(' · ')
      : `已确认 ${votes.length} 人`;
  },
});

$('btn-rematch').addEventListener('click', async () => {
  soundFX.ensure();
  await handle(await socket.rematch());
});

$('btn-battle-leave').addEventListener('click', async () => {
  await handle(await socket.leaveBattle());
});

// ---- Lobby wiring -------------------------------------------------------------

function playerName() {
  const name = $('player-name').value.trim();
  setState({ playerName: name });
  return name;
}

function requireName() {
  if (playerName()) return true;
  toast('先输入你的名字。');
  $('player-name').focus();
  return false;
}

async function handle(result, successMessage) {
  if (!result.ok) {
    toast(result.error || '操作失败，请重试。');
    return false;
  }
  if (result.room !== undefined) setState({ room: result.room });
  if (successMessage) toast(successMessage);
  return true;
}

async function onSelectCharacter(characterId) {
  await handle(await socket.selectCharacter(characterId));
}

async function onSelectMap(mapId) {
  await handle(await socket.selectMap(mapId));
}

async function onSelectMode(mode) {
  await handle(await socket.selectMode(mode));
}

async function onSelectSide(side) {
  await handle(await socket.selectSide(side));
}

async function onSwapSides() {
  await handle(await socket.swapSides());
}

async function onReorderTeam(team) {
  await handle(await socket.selectTeam(team));
}

async function onMoveQueue(slot, dir) {
  await handle(await socket.moveQueue(slot, dir));
}

async function onAddBot(side) {
  await handle(await socket.addBot(side), '人机已加入，选好角色点准备即可开打。');
}

async function onRemoveBot(slot) {
  await handle(await socket.removeBot(slot), '人机已移除。');
}

async function onSetBot(slot, patch) {
  await handle(await socket.setBot(slot, patch));
}

let homeMode = '1v1';
for (const btn of document.querySelectorAll('[data-home-mode]')) {
  btn.addEventListener('click', () => {
    homeMode = btn.dataset.homeMode;
    for (const b of document.querySelectorAll('[data-home-mode]')) {
      b.classList.toggle('is-selected', b === btn);
    }
  });
}

$('btn-create').addEventListener('click', async () => {
  soundFX.ensure();
  if (!requireName()) return;
  await handle(await socket.createRoom(playerName(), homeMode), '房间已创建，把邀请链接发给朋友吧。');
});

$('btn-join').addEventListener('click', async () => {
  soundFX.ensure();
  if (!requireName()) return;
  const code = $('join-code').value.trim().toUpperCase();
  if (code.length !== 6) {
    toast('请输入 6 位房间码。');
    $('join-code').focus();
    return;
  }
  await handle(await socket.joinRoom(code, playerName()), '已加入房间。');
});

$('join-code').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('btn-join').click();
});
$('player-name').addEventListener('keydown', (event) => {
  if (event.key === 'Enter') $('btn-create').click();
});

$('btn-leave').addEventListener('click', async () => {
  await handle(await socket.leaveRoom());
  history.replaceState(null, '', location.pathname);
});

$('btn-copy-invite').addEventListener('click', async () => {
  const room = getState().room;
  if (!room) return;
  const url = `${location.origin}${location.pathname}?room=${room.id}`;
  try {
    await navigator.clipboard.writeText(url);
    toast('邀请链接已复制，发给朋友即可加入。');
  } catch {
    toast(`邀请链接：${url}`);
  }
});

$('btn-ready').addEventListener('click', async () => {
  soundFX.ensure();
  const mine = me();
  if (!mine) return;
  await handle(await socket.setReady(!mine.ready));
});

// Restore saved name + prefill invite code from ?room=XXXXXX
$('player-name').value = getState().playerName;
const inviteCode = new URLSearchParams(location.search).get('room');
if (inviteCode) {
  $('join-code').value = inviteCode.toUpperCase().slice(0, 6);
  toast('已识别邀请房间码，输入名字后点「加入房间」。');
}

render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam, onMoveQueue, onAddBot, onRemoveBot, onSetBot });

// Version corner tag: reads the server's /health (which reports
// package.json), so the deployed build is identifiable at a glance.
fetch('/health').then((r) => r.json()).then((h) => {
  if (h && h.version) $('version-tag').textContent = `v${h.version}`;
}).catch(() => {});
