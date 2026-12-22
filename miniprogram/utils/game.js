/* 掼蛋记分核心逻辑：两队各自记级；全场每副打上一副上游方升到的级；过 A 后自动开新局 */
const LEVELS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K', 'A'];
/* 掼蛋里「对家」= 坐对面的队友，不是对手，故两队只称我方/对方 */
const TEAM_NAMES = ['我方', '对方'];
const PLACES = [
  { key: 1, label: '头游' },
  { key: 2, label: '二游' },
  { key: 3, label: '三游' },
  { key: 4, label: '末游' },
];
const A_MODES = [
  { key: 'official', label: '正式', rule: '头游 + 搭档不是末游即过 A；没过继续打 A', failLimit: 0 },
  { key: 'double', label: '双上', rule: '必须头游 + 二游才算过 A；没过继续打 A', failLimit: 0 },
  { key: 'three', label: '三次回 2', rule: '正式条件过 A；冲 A 失败 3 次只把自己打回 2，对手级数原样不动，比赛继续', failLimit: 3 },
  { key: 'threeRound', label: '三次过 A', rule: '在 A 上要拿下 3 次才算过 A；进度显示 A1 / A2 / A3', passTimes: 3, failLimit: 0 },
];

const STORAGE_KEY = 'guandan-score-mp-v1';

function modeOf(key) {
  /* 老存档里的 ladder 就是现在的「三次过 A」，别让它掉回正式模式 */
  const k = key === 'ladder' ? 'threeRound' : key;
  for (let i = 0; i < A_MODES.length; i += 1) {
    if (A_MODES[i].key === k) return A_MODES[i];
  }
  return A_MODES[0];
}

function placeLabel(place) {
  for (let i = 0; i < PLACES.length; i += 1) {
    if (PLACES[i].key === place) return PLACES[i].label;
  }
  return '头游';
}

/* 该模式这一次冲 A 算不算过（三次过 A 不走这里，它靠累计次数） */
function passA(mode, place, attempt) {
  if (mode === 'double') return place === 2;
  return place !== 4; /* official / three */
}

function baseState() {
  return {
    levels: [0, 0],
    current: 0,
    currentTeam: null,
    history: [],
    flash: '',
    mode: 'official',
    aFails: [0, 0],
    /* 三次过 A 模式：每队在 A 上已经拿下的次数 */
    aPass: [0, 0],
    winner: null,
    wins: [0, 0],
    seg: 1,
  };
}

function load() {
  try {
    const v = wx.getStorageSync(STORAGE_KEY);
    if (!v || typeof v !== 'object') return null;
    if (!Array.isArray(v.levels) || v.levels.length !== 2) return null;
    if (!Array.isArray(v.history)) return null;
    if (typeof v.current !== 'number') return null;
    const s = baseState();
    s.levels = v.levels.slice();
    s.current = v.current;
    s.currentTeam = v.currentTeam === 0 || v.currentTeam === 1 ? v.currentTeam : null;
    s.history = v.history;
    s.flash = '';
    s.mode = modeOf(v.mode).key;
    s.aFails = Array.isArray(v.aFails) && v.aFails.length === 2 ? v.aFails.slice() : [0, 0];
    s.aPass = Array.isArray(v.aPass) && v.aPass.length === 2 ? v.aPass.slice() : [0, 0];
    s.winner = v.winner === 0 || v.winner === 1 ? v.winner : null;
    s.wins = Array.isArray(v.wins) && v.wins.length === 2 ? v.wins.slice() : [0, 0];
    s.seg = typeof v.seg === 'number' && v.seg > 0 ? v.seg : 1;
    return s;
  } catch (e) {
    return null;
  }
}

function save(state) {
  try {
    wx.setStorageSync(STORAGE_KEY, state);
  } catch (e) {
    /* 存储异常不影响本局使用 */
  }
}

/* 记一副：只给上游方升级；A 局按模式判过 A（或累计 A 的次数） */
function record(prev, team, place) {
  const s = prev;
  const mode = modeOf(s.mode);
  const up = place === 2 ? 3 : (place === 3 ? 2 : 1);
  const from = s.levels[team];
  const atA = from === 12;
  const aFails = s.aFails.slice();
  const aPass = (s.aPass || [0, 0]).slice();
  const seg = s.seg || 1;
  const attempt = aFails[team] + 1;
  const aLimit = mode.failLimit;
  const passTimes = mode.passTimes || 0;
  let passedA = false;
  let failedA = false;
  let resetByLimit = false;
  let aStep = 0;

  if (atA) {
    if (passTimes) {
      /* 三次过 A：在 A 上每拿下一副记一次，赢满 3 次才算过关；赢一次不算失败 */
      aStep = aPass[team] + 1;
      aPass[team] = aStep;
      passedA = aStep >= passTimes;
    } else {
      passedA = passA(s.mode, place, attempt);
      if (!passedA) {
        failedA = true;
        aFails[team] = attempt;
        if (aLimit && attempt >= aLimit) resetByLimit = true;
      }
    }
  }

  const to = atA ? 12 : Math.min(12, from + up);
  const levels = s.levels.slice();
  levels[team] = to;
  const wins = (s.wins || [0, 0]).slice();
  if (passedA) wins[team] += 1;
  const before = {
    levels: s.levels.slice(),
    current: s.current,
    currentTeam: s.currentTeam,
    aFails: s.aFails.slice(),
    aPass: (s.aPass || [0, 0]).slice(),
    winner: s.winner,
    wins: (s.wins || [0, 0]).slice(),
    seg: seg,
  };
  const loser = 1 - team;
  let tip;
  let gong = '';
  if (passedA) {
    tip = TEAM_NAMES[team] + '过 A，赢下这一局；两队从打 2 重新开始';
  } else if (resetByLimit) {
    /* 只是这一队打回起点，对手的级数原封不动，也不算输 */
    tip = '冲 A 失败 ' + aLimit + ' 次，' + TEAM_NAMES[team] + '回 2，' + TEAM_NAMES[loser] + '仍在打' + LEVELS[s.levels[loser]] + '，比赛继续';
    gong = '冲 A 失败：' + TEAM_NAMES[team] + '回 2，' + TEAM_NAMES[loser] + '仍在打' + LEVELS[s.levels[loser]];
  } else if (failedA) {
    tip = mode.label + '模式：' + TEAM_NAMES[team] + '第 ' + attempt + ' 次冲 A 没过，继续打 A';
  } else if (aStep) {
    tip = '三次过 A：' + TEAM_NAMES[team] + '第 ' + aStep + ' 次拿下 A 局，还差 ' + (passTimes - aStep) + ' 次';
  } else if (place === 2) {
    tip = '双下：' + TEAM_NAMES[loser] + '两人（三游、末游）都要向' + TEAM_NAMES[team] + '头游进贡最大牌（红桃级牌除外）';
    gong = '上一副双下：' + TEAM_NAMES[loser] + '两人都贡给' + TEAM_NAMES[team] + '头游';
  } else if (place === 4) {
    /* 末游是上游方自己的搭档：队内进贡，对手是二游三游，不进贡 */
    tip = TEAM_NAMES[team] + '末游向' + TEAM_NAMES[team] + '头游进贡最大牌（红桃级牌除外）；' + TEAM_NAMES[loser] + '是二游三游，不用进贡';
    gong = '上一副队内贡：' + TEAM_NAMES[team] + '末游贡给自家头游';
  } else {
    tip = TEAM_NAMES[loser] + '末游向' + TEAM_NAMES[team] + '头游进贡最大牌（红桃级牌除外）';
    gong = '上一副：' + TEAM_NAMES[loser] + '末游贡给' + TEAM_NAMES[team] + '头游';
  }

  const h = {
    id: (s.history[s.history.length - 1] || { id: 0 }).id + 1,
    seg: seg,
    team: team,
    place: place,
    up: up,
    from: from,
    to: to,
    play: s.current,
    passedA: passedA,
    failedA: failedA,
    resetByLimit: resetByLimit,
    aLimit: aLimit,
    passTimes: passTimes,
    aStep: aStep,
    attempt: atA ? attempt : 0,
    aTeam: atA ? team : null,
    /* 回 2 时记下对手那一副的级数，明细里要写清「对手仍在打 X」 */
    otherLevel: atA ? s.levels[loser] : -1,
    gong: gong,
    before: before,
  };

  const next = Object.assign({}, s, {
    levels: levels,
    current: to,
    /* 冲 A 没过，本级没变，归属方也不该跳到失败方 */
    currentTeam: (atA && failedA) ? s.currentTeam : team,
    history: s.history.concat([h]),
    aFails: aFails,
    aPass: aPass,
    wins: wins,
    winner: null,
    flash: tip,
  });

  if (passedA) {
    /* 过 A 后新局打的是过 A 那队的 2，所以归属方跟着队伍走，颜色才对 */
    return Object.assign({}, next, {
      levels: [0, 0],
      current: 0,
      currentTeam: team,
      aFails: [0, 0],
      aPass: [0, 0],
      winner: team,
      seg: seg + 1,
    });
  }
  if (resetByLimit) {
    const lv = levels.slice();
    lv[team] = 0;                 /* 只有冲 A 失败这队回 2 */
    const fails = aFails.slice();
    fails[team] = 0;
    return Object.assign({}, next, {
      levels: lv,
      current: 0,                 /* 上副头游就是这队，回到 2，本副打 2 */
      currentTeam: team,
      aFails: fails,
      aPass: aPass,
      seg: seg,                   /* 不是新局，不画「过 A 后新局」分割线 */
      winner: null,
    });
  }
  return next;
}

function undo(prev) {
  if (!prev.history.length) return prev;
  const h = prev.history[prev.history.length - 1];
  const b = h.before;
  if (!b) return prev;
  return Object.assign({}, prev, {
    levels: b.levels.slice(),
    current: b.current,
    currentTeam: b.currentTeam,
    aFails: b.aFails.slice(),
    aPass: (b.aPass || [0, 0]).slice(),
    winner: b.winner,
    wins: (b.wins || [0, 0]).slice(),
    seg: b.seg,
    history: prev.history.slice(0, -1),
    flash: '已撤销，回到上一副',
  });
}

/* 撤到某一副之前：把这一副以及它之后的都撤掉。
   每副都存了 before 快照，所以可以从末尾逐条回退，结果和一次一次点撤销完全一致。 */
function undoTo(prev, id) {
  let s = prev;
  let n = 0;
  while (s.history.length && s.history[s.history.length - 1].id >= id) {
    const next = undo(s);
    if (next === s) break;
    s = next;
    n += 1;
  }
  if (!n) return prev;
  return Object.assign({}, s, {
    flash: n > 1 ? ('已撤销 ' + n + ' 副，回到打 ' + LEVELS[s.current]) : '已撤销，回到上一副',
  });
}

function resetMode(prev, mode) {
  return Object.assign({}, prev, {
    mode: modeOf(mode).key,
    aFails: [0, 0],
    aPass: [0, 0],
    flash: '已切换到「' + modeOf(mode).label + '」模式',
  });
}

function statusText(s, team) {
  const last = s.history.length ? s.history[s.history.length - 1] : null;
  if (!last) return '尚未开始';
  /* 回 2 只回自己这一队，对手的牌面文案不受影响 */
  if (last.resetByLimit && last.aTeam === team) return '冲 A 失败，已回 2';
  if (last.passedA && last.aTeam === team) return '上局过 A 获胜';
  /* 冲 A 没过没有升级，不能写成「上副升 N 级」 */
  if (last.failedA && last.team === team) return '上副冲 A 没过';
  if (s.currentTeam === team) return '本级由这队升级';
  if (last.team === team) return '上副升 ' + last.up + ' 级';
  return '上副没升级';
}

/* 把状态拍平成 WXML 能直接渲染的数据，WXML 里不做函数调用与复杂计算 */
function buildView(s, picks) {
  picks = picks || [];
  const last = s.history.length ? s.history[s.history.length - 1] : null;
  const mode = modeOf(s.mode);
  const owner = s.currentTeam === null ? 'none' : (s.currentTeam === 0 ? 'we' : 'them');
  let playSource;
  if (s.currentTeam === null) {
    playSource = (s.seg || 1) > 1 ? ('第 ' + s.seg + ' 局开始，两队从打 2 起') : '首副，全场打 2';
  } else if (last && last.passedA) {
    playSource = TEAM_NAMES[last.aTeam] + '过 A 后新局，本副打' + TEAM_NAMES[last.aTeam] + '的 2';
  } else if (last && last.resetByLimit && s.currentTeam === last.aTeam) {
    playSource = '冲 A 失败回 2，本级从 2 起';
  } else if (last && last.failedA) {
    playSource = '上副没过去，本级仍是 ' + LEVELS[s.current];
  } else {
    playSource = '上副由' + TEAM_NAMES[s.currentTeam] + '升到本级';
  }

  /* 三次过 A 模式：白区大数字旁边挂 A1 / A2 / A3，表示正在打第几次 */
  let aBadge = '';
  let aBadgeCls = '';
  if (mode.passTimes && s.current === 12 && s.currentTeam !== null) {
    const done = (s.aPass || [0, 0])[s.currentTeam] || 0;
    aBadge = String(Math.min(mode.passTimes, done + 1));
    aBadgeCls = s.currentTeam === 0 ? 'we' : 'them';
  }

  let pending;
  if (picks.length) {
    pending = '已选 ' + TEAM_NAMES[picks[0].team] + '·' + placeLabel(picks[0].place) + '，再点同队一个游数';
  } else if (s.current === 12) {
    /* 只有本副真的在打 A 才提示冲关；对方在 A 但我方打 K 时不该跳这段 */
    const limit = mode.failLimit;
    const passTimes = mode.passTimes || 0;
    const parts = [];
    for (let i = 0; i < 2; i += 1) {
      if (passTimes) {
        parts.push(s.levels[i] === 12
          ? TEAM_NAMES[i] + '第 ' + Math.min(passTimes, ((s.aPass || [0, 0])[i] || 0) + 1) + ' 次'
          : TEAM_NAMES[i] + '未到 A');
      } else {
        parts.push(TEAM_NAMES[i] + (limit
          ? ' ' + s.aFails[i] + '/' + limit
          : (s.aFails[i] ? '已冲 ' + s.aFails[i] + ' 次' : '未冲')));
      }
    }
    pending = (passTimes ? '三次过 A：' : 'A 局冲关：') + parts.join(' · ');
  } else if (last && last.passedA) {
    pending = TEAM_NAMES[last.aTeam] + '刚过 A，这局拿下';
  } else if (last && last.gong) {
    /* 进贡结论常驻到下一副，别只闪 3 秒 */
    pending = last.gong;
  } else if (last && last.failedA) {
    pending = '上一副冲 A 没过，继续打 A';
  } else {
    pending = '同队点两下游数，自动升级';
  }

  const trail = [];
  for (let t = 0; t < 2; t += 1) {
    const cells = [];
    for (let i = 0; i < LEVELS.length; i += 1) {
      let cellCls = '';
      if (i === s.levels[t]) cellCls = t === 0 ? 'cur we' : 'cur them';
      else if (i < s.levels[t]) cellCls = 'done';
      cells.push({ lv: LEVELS[i], cls: cellCls });
    }
    trail.push({
      team: t,
      cls: t === 0 ? 'we' : 'them',
      active: t === s.currentTeam,
      label: TEAM_NAMES[t] + (t === s.currentTeam ? ' · 本级由这队升级' : ''),
      levelLabel: (t === 0 ? '我方级' : '对方级') + ' ' + LEVELS[s.levels[t]],
      cells: cells,
    });
  }

  const groups = [];
  for (let i = 0; i < s.history.length; i += 1) {
    const h = s.history[i];
    const seg = h.seg || 1;
    let g = null;
    for (let j = 0; j < groups.length; j += 1) {
      if (groups[j].seg === seg) g = groups[j];
    }
    if (!g) {
      g = { seg: seg, items: [] };
      groups.push(g);
    }
    g.items.push(h);
  }
  const historyView = [];
  for (let gi = groups.length - 1; gi >= 0; gi -= 1) {
    const g = groups[gi];
    const items = [];
    for (let i = g.items.length - 1; i >= 0; i -= 1) {
      const h = g.items[i];
      let sub;
      if (h.passedA) {
        sub = '过关 · 本副打' + LEVELS[h.play];
      } else if (h.aStep) {
        /* 三次过 A：赢了一副但还没满次数，不是「没过去」 */
        sub = '第 ' + h.aStep + ' 次拿下 · 本副打' + LEVELS[h.play];
      } else if (h.from === h.to) {
        sub = '打 A 没过去 · 本副打' + LEVELS[h.play];
      } else {
        sub = LEVELS[h.from] + '→' + LEVELS[h.to] + ' +' + h.up + ' · 本副打' + LEVELS[h.play];
      }
      let extra = '';
      if (h.resetByLimit) {
        extra = '冲 A 失败 ' + h.attempt + ' 次 · ' + TEAM_NAMES[h.aTeam] + '回 2，'
          + TEAM_NAMES[1 - h.aTeam] + '仍在打' + LEVELS[h.otherLevel];
      } else if (h.failedA) {
        extra = '冲 A 第 ' + h.attempt + ' 次没过 · ' + TEAM_NAMES[h.aTeam] + '继续打 A';
      } else if (h.aStep) {
        extra = h.passedA
          ? ('三次过 A 第 ' + h.aStep + ' 次拿下 · 过关')
          : ('三次过 A 第 ' + h.aStep + ' 次拿下 · 还差 ' + (h.passTimes - h.aStep) + ' 次');
      }
      items.push({
        id: h.id,
        badge: LEVELS[h.to],
        badgeCls: h.passedA ? 'a' : (h.team === 0 ? 'we' : 'them'),
        title: TEAM_NAMES[h.team] + ' 头游 · ' + placeLabel(h.place),
        passedLabel: h.passedA ? TEAM_NAMES[h.aTeam] + ' 过 A 获胜' : '',
        sub: sub,
        failedLabel: extra,
      });
    }
    historyView.push({ seg: g.seg, showDivider: gi < groups.length - 1, items: items });
  }

  const weSel = [];
  const themSel = [];
  for (let i = 0; i < PLACES.length; i += 1) {
    weSel.push(picks.some(function (x) { return x.team === 0 && x.place === PLACES[i].key; }));
    themSel.push(picks.some(function (x) { return x.team === 1 && x.place === PLACES[i].key; }));
  }

  const winsArr = s.wins || [0, 0];
  const hasWin = winsArr[0] + winsArr[1] > 0;
  return {
    weLevel: LEVELS[s.levels[0]],
    themLevel: LEVELS[s.levels[1]],
    weStatus: statusText(s, 0),
    themStatus: statusText(s, 1),
    current: LEVELS[s.current],
    aBadge: aBadge,
    aBadgeCls: aBadgeCls,
    levelOwnerCls: owner,
    playSource: playSource,
    pending: pending,
    headerSub: s.winner !== null
      ? TEAM_NAMES[s.winner] + '过 A 获胜 · 第 ' + s.seg + ' 局开始'
      : '第 ' + s.seg + ' 局' + (hasWin ? ' · ' + TEAM_NAMES[0] + ' ' + winsArr[0] + ' : ' + winsArr[1] + ' ' + TEAM_NAMES[1] : ' · ' + modeOf(s.mode).label + '模式'),
    isWinnerLine: s.winner !== null,
    segLabel: '第 ' + s.seg + ' 局',
    winsLabel: hasWin ? (TEAM_NAMES[0] + ' ' + winsArr[0] + ' : ' + winsArr[1] + ' ' + TEAM_NAMES[1]) : '',
    modeLabel: modeOf(s.mode).label,
    weSel: weSel,
    themSel: themSel,
    trail: trail,
    historyCount: s.history.length,
    historyGroups: historyView,
    hasHistory: s.history.length > 0,
    mode: s.mode,
    modes: A_MODES.map(function (m) { return { key: m.key, label: m.label }; }),
    modeRule: modeOf(s.mode).rule,
    flash: s.flash || '',
  };
}

module.exports = {
  LEVELS: LEVELS,
  TEAM_NAMES: TEAM_NAMES,
  PLACES: PLACES,
  A_MODES: A_MODES,
  STORAGE_KEY: STORAGE_KEY,
  modeOf: modeOf,
  placeLabel: placeLabel,
  baseState: baseState,
  load: load,
  save: save,
  record: record,
  undo: undo,
  undoTo: undoTo,
  resetMode: resetMode,
  buildView: buildView,
};
