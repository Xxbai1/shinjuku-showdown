/**
 * Victory settlement copy + themes (presentation only).
 *
 * The server decides the winner; this module only turns the synced
 * result into a title, a bragging one-liner and a colour theme.
 * The line is picked deterministically from the result data itself
 * (battle time / damage / combo / HP), so both clients always show
 * the exact same line without any extra network traffic.
 *
 * Gojo vs Sukuna keeps Le's pinned history lines verbatim; every
 * other matchup rotates through the per-character pools below.
 */

export const VICTORY = {
  gojo: {
    name: '五条悟',
    title: '是五条悟赢了！',
    accent: '#57c8ff', accent2: '#9b6bff', glow: 'rgba(80,140,255,.55)',
    ink: '#eaf7ff',
    lines: [
      '没办法，我就是最强嘛。',
      '刚才那下，我只用了……算了，说了你也不信。',
      '赢得太轻松，甜点都还没吃完。',
    ],
  },
  sukuna: {
    name: '宿傩',
    title: '宿傩赢了！',
    accent: '#ff3355', accent2: '#8f0f2e', glow: 'rgba(255,40,70,.5)',
    ink: '#ffe3e9',
    lines: [
      '无聊。下一个，站着进来，躺着出去。',
      '你已经很努力了——努力让我多看了你一眼。',
      '这就是你们所谓的最强？呵。',
    ],
  },
  yuji: {
    name: '虎杖悠仁',
    title: '是虎杖悠仁赢了！',
    accent: '#ff7a59', accent2: '#3a7bff', glow: 'rgba(255,110,70,.5)',
    ink: '#fff0e6',
    lines: [
      '赢啦！……等下，我刚才是不是帅过头了？',
      '拳头比脑子快，这就是我的战斗方式！',
      '宿傩你看好了，我还能打十个！',
    ],
  },
  yuta: {
    name: '乙骨忧太',
    title: '是乙骨忧太赢了！',
    accent: '#7fd4ff', accent2: '#7a2bff', glow: 'rgba(110,160,255,.5)',
    ink: '#eaf6ff',
    lines: [
      '里香，我们赢了哦。谁都不许把我们分开。',
      '对不起……但为了里香，我什么都做得出来。',
      '纯爱，是无敌的。',
    ],
  },
  kashimo: {
    name: '鹿紫云一',
    title: '是鹿紫云一赢了！',
    accent: '#ffe14d', accent2: '#2fb9ff', glow: 'rgba(255,220,70,.5)',
    ink: '#fffbe0',
    lines: [
      '哈哈！这才叫战斗！再来！再来！！',
      '雷电不会等你，倒下的人也没资格抱怨！',
      '爽！四百年的等待，就为了这一刻！',
    ],
  },
  mahito: {
    name: '真人',
    title: '是真人赢了！',
    accent: '#8fb4ff', accent2: '#6a3df0', glow: 'rgba(120,110,255,.5)',
    ink: '#e9efff',
    lines: [
      '哎呀，灵魂的形状……原来这么脆弱啊。',
      '别露出那种表情嘛，我只是玩玩而已。',
      '人类的灵魂，捏起来手感真不错。',
    ],
  },
  jogo: {
    name: '漏瑚',
    title: '是漏瑚赢了！',
    accent: '#ff8a3c', accent2: '#c22e12', glow: 'rgba(255,120,40,.55)',
    ink: '#ffeedd',
    lines: [
      '看见了吗！这就是大地的怒火！',
      '烧成灰吧！咒灵的时代到了！',
      '哼，人类终究只是柴火而已。',
    ],
  },
  toji: {
    name: '伏黑甚尔',
    title: '是伏黑甚尔赢了！',
    accent: '#8fb8d8', accent2: '#232c44', glow: 'rgba(120,160,200,.5)',
    ink: '#eaf3fb',
    lines: [
      '术师什么的，杀起来最顺手了。',
      '没有咒力？那又怎样——你连我的影子都抓不住。',
      '钱到位，人倒下。就这么简单。',
    ],
  },
  nanami: {
    name: '七海建人', title: '是七海建人赢了！',
    accent: '#2fd4c4', accent2: '#b89b6e', glow: 'rgba(47,212,196,.5)',
    ink: '#eafffb',
    lines: ['加班费，记得结一下。', '准时下班，是成年人的自律。', '劳动……就是狗屎。但这一刀，很准。'],
  },
  maki: {
    name: '禅院真希', title: '是禅院真希赢了！',
    accent: '#3fae6a', accent2: '#123d26', glow: 'rgba(63,174,106,.5)',
    ink: '#eafff2',
    lines: ['没有咒力？那我就用这具身体，把你们全部砍翻。', '禅院家的人听好了——我回来了。', '完全觉醒的身体，连领域都碰不到。'],
  },
  megumi: {
    name: '伏黑惠', title: '是伏黑惠赢了！',
    accent: '#5a7aff', accent2: '#141a30', glow: 'rgba(90,122,255,.5)',
    ink: '#eaf0ff',
    lines: ['玉犬，回来。……打得不错。', '不平等的现实，只救该救的人。', '影子里的家伙们，今天都很听话。'],
  },
  nobara: {
    name: '钉崎野蔷薇', title: '是钉崎野蔷薇赢了！',
    accent: '#ff8a4a', accent2: '#a83a1e', glow: 'rgba(255,138,74,.5)',
    ink: '#fff2e8',
    lines: ['钉子钉下去，就是我的胜利宣言！', '乡下姑娘？呵，我可是钉崎野蔷薇！', '共鸣的声音，听见了吗？那是你的败北。'],
  },
  yuki: {
    name: '九十九由基', title: '是九十九由基赢了！',
    accent: '#ffd94d', accent2: '#8a6a1e', glow: 'rgba(255,217,77,.5)',
    ink: '#fffbe8',
    lines: ['你喜欢什么样的女人？……算了，赢了再聊。', '星之怒的质量，可不是开玩笑的。', '凰轮，辛苦了。黑洞就不开了——这次。'],
  },
  higuruma: {
    name: '日车宽见', title: '是日车宽见赢了！',
    accent: '#e8c85e', accent2: '#5e4a1e', glow: 'rgba(232,200,94,.5)',
    ink: '#fffbe8',
    lines: ['本案——结审。', '罪状确凿，无可辩驳。……下班。', '法庭之上，没有侥幸。'],
  },
  kenjaku: {
    name: '羂索',
    title: '是羂索赢了！',
    accent: '#c792ff', accent2: '#4a1e7a', glow: 'rgba(170,110,255,.5)',
    ink: '#f4eaff',
    lines: [
      '千年布局，岂会输在这一局。',
      '你以为你在跟我打？不，你在我的计划里。',
      '呵呵，这副身体，越来越顺手了。',
    ],
  },
};

export const DRAW = {
  name: '平局',
  title: '平局！',
  accent: '#cfd6e4', accent2: '#5a6478', glow: 'rgba(190,200,220,.45)',
  ink: '#f2f5fb',
  lines: [
    '历史……暂时没变。',
    '谁都没倒下？那就再打一局！',
    '平局？哼，双方都留了一手啊。',
  ],
};

// Le's pinned lines for the Gojo vs Sukuna fated matchup. Do not edit.
const FATED_LINES = {
  gojo: '你成功改变了历史。。。',
  sukuna: '看来这次历史没有改变。。。',
};

function pickLine(lines, result) {
  const fighters = result.fighters || [];
  const seed = Math.abs(
    (result.battleSeconds || 0) * 31
    + fighters.reduce((sum, f) => sum + (f.damageDealt || 0), 0)
    + fighters.reduce((sum, f) => sum + (f.maxCombo || 0), 0) * 7
    + fighters.reduce((sum, f) => sum + (f.hp || 0), 0),
  );
  return lines[seed % lines.length];
}

/**
 * Turn a server result into settlement presentation.
 * Pure and deterministic: same result in, same text out, both clients.
 */
export function settlementText(result) {
  const winner = result?.winner || null;
  if (!winner) {
    return {
      isDraw: true, fated: false, winnerId: null,
      title: DRAW.title, line: pickLine(DRAW.lines, result || {}),
      theme: DRAW,
    };
  }
  const entry = VICTORY[winner.characterId] || {
    name: winner.characterId, title: `是${winner.characterId}赢了！`,
    accent: '#cfd6e4', accent2: '#5a6478', glow: 'rgba(190,200,220,.45)',
    ink: '#f2f5fb', lines: ['赢了就是赢了。'],
  };
  const ids = (result.fighters || []).map((f) => f.characterId);
  const fated = ids.includes('gojo') && ids.includes('sukuna')
    && Boolean(FATED_LINES[winner.characterId]);
  return {
    isDraw: false,
    fated,
    winnerId: winner.characterId,
    title: entry.title,
    line: fated ? FATED_LINES[winner.characterId] : pickLine(entry.lines, result),
    theme: entry,
  };
}

export function victoryName(characterId) {
  return VICTORY[characterId]?.name || characterId;
}
