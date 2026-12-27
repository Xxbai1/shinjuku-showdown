import { SocketClient } from './network/SocketClient.js';
import { getState, setState, subscribe, me } from './state/store.js';
import { render, toast } from './ui/render.js';
import { startBackdrop } from './game/BackdropScene.js';
import { NetworkSync } from './game/battle/NetworkSync.js';
import { soundFX } from './game/battle/SoundFX.js';
import { characterById } from './data/characters.js';
import { portraitSvg } from './ui/portraits.js';
import { settlementText, victoryName } from './ui/victory.js';
import { skillsFor, SKILL_KINDS } from '/shared/CharacterSkills.mjs';
import { CHARACTER_MECHANICS, STATUS_EFFECTS } from '/shared/status.mjs';

const $ = (id) => document.getElementById(id);
window.addEventListener('error', (e) => console.error('[shinjuku] client error', e.message, e.filename, e.lineno));
window.addEventListener('unhandledrejection', (e) => console.error('[shinjuku] unhandled', e.reason));

const game = startBackdrop();

const socket = new SocketClient({
  onConnectionChange: (connected) => setState({ connected }),
  onRoomState: (room) => setState({ room }),
});

subscribe(() => render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam }));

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

// ---- 团战倒下播报 / 车轮换人演出（缓速字幕+分段音频+登场特写）----
const VOICE_NAMES = { gojo: '五条悟', yuji: '虎杖悠仁', yuta: '乙骨忧太',
  sukuna: '宿傩', mahito: '真人', jogo: '漏瑚', kenjaku: '羂索', kashimo: '鹿紫云一' };
const voiceCache = {};
function voiceClip(kind, characterId) {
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
    clip.currentTime = 0;
    clip.play().catch(() => {});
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
  ];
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
  $('skill-bar').innerHTML = passiveSlot + SKILL_KINDS.map((kind) => {
    const skill = skillBarKit[kind];
    return `<div class="skill-slot is-${kind}" id="skill-${kind}" title="${skill.name}：${skill.description}">
      <span class="skill-key">${skill.key}</span>
      <span class="skill-icon">${skill.icon}</span>
      <span class="skill-cost">${skill.cost > 0 ? skill.cost : '1次'}</span>
      <div class="skill-cd" id="skill-cd-${kind}"></div>
    </div>`;
  }).join('');
}

function updateSkillBar(snapshot) {
  if (!skillBarKit) return;
  const meFighter = snapshot.fighters.find((f) => f.slot === getState().youSlot);
  if (!meFighter) return;
  for (const kind of SKILL_KINDS) {
    const skill = skillBarKit[kind];
    const slotEl = $(`skill-${kind}`);
    if (!slotEl) continue;
    const remaining = meFighter.cooldowns ? meFighter.cooldowns[kind] : 0;
    const total = skill.cooldownTicks || 1;
    $(`skill-cd-${kind}`).style.height = remaining > 0
      ? `${Math.min(100, (remaining / total) * 100)}%` : '0%';
    const rctSpent = kind === 'rct' && meFighter.buffs?.rctUsed;
    const freeDomain = kind === 'domain' && meFighter.buffs?.freeDomain;
    const costEl = slotEl.querySelector('.skill-cost');
    if (costEl) costEl.textContent = freeDomain ? '免费' : (skill.cost > 0 ? skill.cost : '1次');
    slotEl.classList.toggle('is-unaffordable',
      (!freeDomain && meFighter.energy < skill.cost) || remaining > 0 || rctSpent);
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
  const hudFighters = snapshot.team
    ? [snapshot.fighters.find((f) => f.side === 'school' && f.active !== false),
       snapshot.fighters.find((f) => f.side === 'curse' && f.active !== false)].filter(Boolean)
    : snapshot.fighters;
  hudFighters.forEach((fighter, hudIndex) => {
    const hudSlot = hudIndex + 1;
    const character = characterById(fighter.characterId);
    const hpPct = Math.max(0, (fighter.hp / fighter.maxHp) * 100);
    $(`hud-name-${hudSlot}`).textContent =
      `${fighter.name} · ${character ? character.nameZh : ''}${fighter.slot === getState().youSlot ? '（你）' : ''}`;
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
  // 车轮 HUD: roster pips under each HP bar (active/waiting/down).
  // 团战 HUD: every member's name + HP bar, both sides.
  const teamHud = $('team-hud');
  if (snapshot.team) {
    teamHud.hidden = false;
    for (const side of snapshot.team.sides) {
      const row = $(`team-hud-${side.side}`);
      const html = `<div class="team-hud-title">${side.side === 'school' ? '咒术高专' : '诅咒方'} · 存活 ${side.remaining}</div>`
        + side.members.map((m) => {
          const c = characterById(m.characterId);
          const pct = Math.max(0, Math.round((m.hp / m.maxHp) * 100));
          const you = m.slot === getState().youSlot;
          const stateLabel = m.state === 'down' ? '倒下'
            : m.state === 'waiting' ? '等待登场' : m.hp;
          return `<div class="team-member is-${m.state}${you ? ' is-you' : ''}">
            <span class="tm-name">${m.order ? `${m.order}.` : ''}${c?.nameZh || m.characterId}（${m.name}）${you ? '（你）' : ''}${m.disconnected ? '·断线' : ''}</span>
            <span class="tm-track"><i style="width:${pct}%"></i></span>
            <span class="tm-hp">${stateLabel}</span>
          </div>`;
        }).join('');
      if (row.innerHTML !== html) row.innerHTML = html;
    }
    // Roster pips under HP bars: school left (team-1), curse right (team-2).
    for (const side of snapshot.team.sides) {
      const row = $(side.side === 'school' ? 'team-1' : 'team-2');
      const html = side.members.map((entry) => {
        const c = characterById(entry.characterId);
        return `<span class="team-pip is-${entry.state}" title="${entry.name} · ${c?.nameZh || entry.characterId}"
          style="--accent:${c?.accent || '#888'}">${portraitSvg(entry.characterId)}<i>${entry.state === 'down' ? '✕' : ''}</i></span>`;
      }).join('');
      if (row.innerHTML !== html) row.innerHTML = html;
    }
  } else {
    teamHud.hidden = true;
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
    toast(snapshot.fated
      ? '宿命对决！五条玩家完成吟唱 QTE，宿傩玩家完成防御 QTE；双方各有一次免费领域（G）。J 普攻（命中后空格黑闪），U/I 技能，L 特殊，H 奥义，R 反转术式，T 为被动自动生效。'
      : snapshot.team?.kind === 'relay'
        ? (snapshot.fighters.find((f) => f.slot === youSlot)?.active === false
          ? '真人车轮战：你排队等待登场，先观战队友；队友倒下后你满血接替。'
          : '真人车轮战：你是首发！倒下后队友满血接替，赢家保留血量。J 普攻，U/I 技能，L 特殊，H 奥义，G 领域，R 反转术式。')
        : snapshot.team
          ? '多人团战：友军无伤害，集火敌人！倒下后观战，全队倒下判负。J 普攻，U/I 技能，L 特殊，H 奥义，G 领域，R 反转术式。'
        : '普通对局直接开战：J 普攻（命中后空格黑闪），U/I 技能，L 特殊，H 奥义，G 领域，R 反转术式，T 为被动自动生效。');
  },
  onState: (snapshot) => updateHud(snapshot),
  onEvent: (event) => {
    if (battleScene) battleScene.handleEvent(event);
    if (event.type === 'team-swap') {
      showTeamSwap(event);
    }
    if (event.type === 'team-swap-done') {
      hideTeamSwap();
      if (event.fighters?.some((f) => f.slot === getState().youSlot)) {
        toast('轮到你登场了！满血接替队友，赢家保留血量。');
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
      showBanner(event.slot === getState().youSlot
        ? `反转术式！HP 回满（+${event.healed}）`
        : `反转术式！（+${event.healed}）`, 1200);
    }
    if (event.type === 'skill-denied' && event.slot === getState().youSlot) {
      soundFX.denied();
      const reasons = {
        energy: '咒力不足', cooldown: '技能冷却中',
        'ground-only': '该技能只能地面释放', 'already-used': '该技能每局只能用一次',
        'fusion-missing': '虚式・茈需要苍（U）与赫（I）同时在场才能融合',
        'rct-used': '反转术式本局已经用过了', 'rct-full': 'HP 已满，不需要反转术式',
        'rct-state': '反转术式只能在地面自由行动时使用', 'rct-dead': '已倒下，无法使用反转术式', burnout: '术式熔断中，暂时无法使用术式',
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

$('btn-mute').addEventListener('click', (event) => {
  const muted = soundFX.toggleMute();
  gojoHalfBgm.muted = muted;
  event.currentTarget.textContent = muted ? '音效：关' : '音效：开';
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

render({ onSelectCharacter, onSelectMap, onSelectMode, onSelectSide, onSwapSides, onReorderTeam });

// Version corner tag: reads the server's /health (which reports
// package.json), so the deployed build is identifiable at a glance.
fetch('/health').then((r) => r.json()).then((h) => {
  if (h && h.version) $('version-tag').textContent = `v${h.version}`;
}).catch(() => {});
