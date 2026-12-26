import { SocketClient } from './network/SocketClient.js';
import { getState, setState, subscribe, me } from './state/store.js';
import { render, toast } from './ui/render.js';
import { startBackdrop } from './game/BackdropScene.js';
import { NetworkSync } from './game/battle/NetworkSync.js';
import { soundFX } from './game/battle/SoundFX.js';
import { characterById } from './data/characters.js';
import { portraitSvg } from './ui/portraits.js';
import { skillsFor, SKILL_KINDS } from '/shared/CharacterSkills.mjs';

const $ = (id) => document.getElementById(id);

const game = startBackdrop();

const socket = new SocketClient({
  onConnectionChange: (connected) => setState({ connected }),
  onRoomState: (room) => setState({ room }),
});

subscribe(() => render({ onSelectCharacter }));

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
  const gojo = snapshot.fighters.find((f) => f.characterId === 'gojo');
  if (gojo && gojo.hp <= gojo.maxHp / 2 && gojo.hp > 0) {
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
  $('skill-bar').innerHTML = SKILL_KINDS.map((kind) => {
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
    slotEl.classList.toggle('is-unaffordable',
      meFighter.energy < skill.cost || remaining > 0 || rctSpent);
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

function updateHud(snapshot) {
  updateGojoHalfBgm(snapshot);
  updateSkillBar(snapshot);
  for (const fighter of snapshot.fighters) {
    const character = characterById(fighter.characterId);
    const hpPct = Math.max(0, (fighter.hp / fighter.maxHp) * 100);
    $(`hud-name-${fighter.slot}`).textContent =
      `${fighter.name} · ${character ? character.nameZh : ''}${fighter.slot === getState().youSlot ? '（你）' : ''}`;
    const hpFill = $(`hp-${fighter.slot}`);
    hpFill.style.width = `${hpPct}%`;
    hpFill.classList.toggle('is-low', hpPct <= 30);
    hpFill.classList.toggle('is-regenerating', Boolean(fighter.buffs?.passiveRegen));
    $(`hp-ghost-${fighter.slot}`).style.width = `${hpPct}%`;
    const energyFill = $(`energy-${fighter.slot}`);
    energyFill.style.width = `${fighter.energy}%`;
    energyFill.classList.toggle('is-full', fighter.energy >= 100);
    const comboEl = $(`combo-${fighter.slot}`);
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
  }
  const timer = $('hud-timer');
  timer.textContent = snapshot.timeLeft;
  timer.classList.toggle('is-low', snapshot.timeLeft <= 10);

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
  box.hidden = false;
  box.classList.toggle('is-gojo', winner?.characterId === 'gojo');
  box.classList.toggle('is-sukuna', winner?.characterId === 'sukuna');
  $('result-portrait').innerHTML = winner ? portraitSvg(winner.characterId) : '';
  $('battle-result').textContent = !winner ? '平局！'
    : winner.characterId === 'gojo' ? '是五条悟赢了！' : '宿傩赢了！';
  $('result-joke').textContent = !winner ? '历史……暂时没变。'
    : winner.characterId === 'gojo'
      ? '你成功改变了历史。。。'
      : '看来这次历史没有改变。。。';
  const name = (f) => (f.characterId === 'gojo' ? '五条悟' : '宿傩');
  const maxCombo = Math.max(...result.fighters.map((f) => f.maxCombo));
  $('result-brief').innerHTML = winner
    ? `获胜：${name(winner)}（${winner.name}）<br>`
      + result.fighters.map((f) => `${name(f)} HP ${f.hp}`).join(' · ')
      + `<br>战斗时间 ${result.battleSeconds}s · 最高 COMBO ${maxCombo}`
    : `战斗时间 ${result.battleSeconds}s · 最高 COMBO ${maxCombo}`;
  soundFX.gradeSting(true);
}

const network = new NetworkSync(socket, {
  onStart: ({ youSlot, snapshot }) => {
    setState({ inBattle: true, youSlot });
    settlementShownFor = null;
    stopGojoHalfBgm();
    $('battle-end').hidden = true;
    $('rematch-status').textContent = '双方都点「再来一局」即可重赛。';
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
    toast('新宿决战开场：五条玩家完成吟唱 QTE，宿傩玩家完成防御 QTE；之后正式战斗（J 普攻，U/I 技能，L 特殊，H 奥义，G 领域，T 觉醒，R 反转术式）。');
  },
  onState: (snapshot) => updateHud(snapshot),
  onEvent: (event) => {
    if (battleScene) battleScene.handleEvent(event);
    if (event.type === 'fight-start') {
      showBanner('FIGHT!', 650);
      soundFX.count(true);
    }
    if (event.type === 'skill-start'
        && ['ultimate', 'domain', 'awakening'].includes(event.kind)) {
      showBanner(event.name, 1100);
    }
    if (event.type === 'domain-clash') showBanner('领域抵消！', 1000);
    if (event.type === 'rct-heal') {
      showBanner(event.slot === getState().youSlot
        ? `反转术式！HP 回满（+${event.healed}）`
        : `对方反转术式！HP 回满（+${event.healed}）`, 1200);
    }
    if (event.type === 'skill-denied' && event.slot === getState().youSlot) {
      soundFX.denied();
      const reasons = {
        energy: '咒力不足', cooldown: '技能冷却中',
        'ground-only': '该技能只能地面释放', 'already-used': '觉醒每局只能用一次',
        'fusion-missing': '虚式・茈需要苍（U）与赫（I）同时在场才能融合',
        'rct-used': '反转术式本局已经用过了', 'rct-full': 'HP 已满，不需要反转术式',
        'rct-state': '反转术式只能在地面自由行动时使用', 'rct-dead': '已倒下，无法使用反转术式',
      };
      toast(reasons[event.reason] || '技能无法释放');
    }
  },
  onClosed: (payload) => {
    stopGojoHalfBgm();
    setState({ inBattle: false, youSlot: null });
    showBanner('');
    $('battle-end').hidden = true;
    if (game) {
      game.scene.stop('BattleScene');
      game.scene.start('BackdropScene');
    }
    if (payload && payload.reason === 'opponent-disconnected') {
      toast('对方已断开连接，已返回大厅。');
    }
  },
  onRematchVotes: (votes, snapshot) => {
    const label = (slot) => {
      const f = snapshot?.fighters?.find((x) => x.slot === slot);
      const name = f ? (f.characterId === 'gojo' ? 'Gojo' : 'Sukuna')
        : `P${slot}`;
      return `${name} ${votes.includes(slot) ? 'Ready ✓' : 'Waiting…'}`;
    };
    $('rematch-status').textContent = `${label(1)} · ${label(2)}`;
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

$('btn-create').addEventListener('click', async () => {
  soundFX.ensure();
  if (!requireName()) return;
  await handle(await socket.createRoom(playerName()), '房间已创建，把邀请链接发给朋友吧。');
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

render({ onSelectCharacter });
