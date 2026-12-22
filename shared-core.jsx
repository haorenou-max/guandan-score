/* 三版共用记分逻辑：两队各自记级；全场每副打上一副上游方升到的级；过 A 后自动开新局 */
const GD_TEAM_NAMES = ['我方', '对方']; // 掼蛋里「对家」=队友，故两队只称我方/对方
const GD_LEVELS = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const GD_PLACES = [
  { key: 2, label: '二游', up: 3 },
  { key: 3, label: '三游', up: 2 },
  { key: 4, label: '末游', up: 1 },
];
const GD_A_MODES = [
  { key: 'official', label: '正式', rule: '头游 + 搭档不是末游即过 A；没过继续打 A', failLimit: null },
  { key: 'double', label: '双上', rule: '必须头游 + 二游才算过 A；没过继续打 A', failLimit: null },
  { key: 'three', label: '三次回 2', rule: '正式条件过 A；冲 A 失败 3 次只把自己打回 2，对手级数原样不动，比赛继续', failLimit: 3 },
  { key: 'threeRound', label: '三次过 A', rule: '在 A 上要拿下 3 次才算过 A；进度显示 A1 / A2 / A3', passTimes: 3, failLimit: 0 },
];

function gdMode(key) {
  /* 老存档里的 ladder 就是现在的「三次过 A」 */
  const k = key === 'ladder' ? 'threeRound' : key;
  return GD_A_MODES.find(m => m.key === k) || GD_A_MODES[0];
}

/* 三次过 A 不靠单次判定，而是累计次数，所以这里不处理 */
function gdPassA(mode, place) {
  if (mode === 'double') return place === 2;
  return place !== 4; // official / three
}

function gdBaseState() {
  return {
    levels: [0, 0],
    current: 0,
    currentTeam: null,
    history: [],
    names: GD_TEAM_NAMES.slice(),
    flash: '',
    mode: 'official',
    aFails: [0, 0],
    aPass: [0, 0],   // 三次过 A：每队在 A 上已经拿下的次数
    winner: null,
    wins: [0, 0],
    seg: 1,
  };
}

function gdUseGame(persistKey) {
  const loadSaved = () => {
    if (!persistKey || typeof localStorage === 'undefined') return null;
    try {
      const raw = localStorage.getItem(persistKey);
      if (!raw) return null;
      const v = JSON.parse(raw);
      if (!v || !Array.isArray(v.levels) || v.levels.length !== 2 || !Array.isArray(v.history) || !Array.isArray(v.names) || v.names.length !== 2 || typeof v.current !== 'number') return null;
      return {
        ...gdBaseState(), ...v, names: GD_TEAM_NAMES.slice(),
        mode: gdMode(v.mode).key,
        aFails: Array.isArray(v.aFails) && v.aFails.length === 2 ? v.aFails.slice() : [0, 0],
        aPass: Array.isArray(v.aPass) && v.aPass.length === 2 ? v.aPass.slice() : [0, 0],
        winner: (v.winner === 0 || v.winner === 1) ? v.winner : null,
        wins: Array.isArray(v.wins) && v.wins.length === 2 ? v.wins.slice() : [0, 0],
        seg: typeof v.seg === 'number' && v.seg > 0 ? v.seg : 1,
      };
    } catch (e) { return null; }
  };
  const [state, setState] = React.useState(() => loadSaved() || gdBaseState());
  React.useEffect(() => {
    if (!persistKey || typeof localStorage === 'undefined') return;
    try { localStorage.setItem(persistKey, JSON.stringify(state)); } catch (e) { /* 隐私模式下忽略 */ }
  }, [state, persistKey]);

  const record = (team, place) => setState(s => {
    const mode = gdMode(s.mode);
    const up = place === 2 ? 3 : place === 3 ? 2 : 1;
    const from = s.levels[team];
    const atA = from === 12;
    const aFails = (s.aFails || [0, 0]).slice();
    const aPass = (s.aPass || [0, 0]).slice();
    const seg = s.seg || 1;
    const attempt = aFails[team] + 1;
    const aLimit = mode.failLimit;
    const passTimes = mode.passTimes || 0;
    let passedA = false, failedA = false, resetByLimit = false, aStep = 0;
    if (atA) {
      if (passTimes) {
        /* 三次过 A：在 A 上每拿下一副记一次，赢满 3 次才过关；赢一次不算失败 */
        aStep = aPass[team] + 1;
        aPass[team] = aStep;
        passedA = aStep >= passTimes;
      } else {
        passedA = gdPassA(s.mode, place);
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
      levels: s.levels.slice(), current: s.current, currentTeam: s.currentTeam,
      aFails: (s.aFails || [0, 0]).slice(), aPass: (s.aPass || [0, 0]).slice(),
      winner: s.winner === undefined ? null : s.winner,
      wins: (s.wins || [0, 0]).slice(), seg,
    };
    const loser = 1 - team;
    const otherLevel = atA ? s.levels[loser] : -1;
    let tip;
    let gong = '';
    if (passedA) tip = s.names[team] + '过 A，赢下这一局；两队从打 2 重新开始';
    else if (resetByLimit) {
      /* 只是这一队打回起点，对手级数原封不动，也不算输 */
      tip = '冲 A 失败 ' + aLimit + ' 次，' + s.names[team] + '回 2，' + s.names[loser] + '仍在打' + GD_LEVELS[otherLevel] + '，比赛继续';
      gong = '冲 A 失败：' + s.names[team] + '回 2，' + s.names[loser] + '仍在打' + GD_LEVELS[otherLevel];
    }
    else if (failedA) tip = mode.label + '模式：' + s.names[team] + '第 ' + attempt + ' 次冲 A 没过，继续打 A';
    else if (aStep) tip = '三次过 A：' + s.names[team] + '第 ' + aStep + ' 次拿下 A 局，还差 ' + (passTimes - aStep) + ' 次';
    /* 进贡只看谁末游：末游向头游贡。末游是上游方自己的搭档时，就是队内进贡，对手不贡 */
    else if (place === 2) {
      tip = '双下：' + s.names[loser] + '两人（三游、末游）都要向' + s.names[team] + '头游进贡最大牌（红桃级牌除外）';
      gong = '上一副双下：' + s.names[loser] + '两人都贡给' + s.names[team] + '头游';
    }
    else if (place === 4) {
      tip = s.names[team] + '末游向' + s.names[team] + '头游进贡最大牌（红桃级牌除外）；' + s.names[loser] + '是二游三游，不用进贡';
      gong = '上一副队内贡：' + s.names[team] + '末游贡给自家头游';
    }
    else {
      tip = s.names[loser] + '末游向' + s.names[team] + '头游进贡最大牌（红桃级牌除外）';
      gong = '上一副：' + s.names[loser] + '末游贡给' + s.names[team] + '头游';
    }

    const h = {
      id: (s.history[s.history.length - 1] || { id: 0 }).id + 1,
      seg, team, place, up, from, to, play: s.current, playTeam: s.currentTeam,
      beforeLevels: s.levels.slice(), levels: levels.slice(), current: to, currentTeam: (atA && failedA) ? s.currentTeam : team,
      passed: passedA, passedA, failedA, resetByLimit, aLimit, passTimes, aStep,
      attempt: atA ? attempt : 0, otherLevel,
      aTeam: atA ? team : null, gong, aFails: aFails.slice(), aPass: aPass.slice(), before,
    };

    const next = { ...s, levels, current: to, currentTeam: (atA && failedA) ? s.currentTeam : team, history: s.history.concat(h), aFails, aPass, wins, winner: null, flash: tip };
    if (passedA) {
      return { ...next, levels: [0, 0], current: 0, currentTeam: team, aFails: [0, 0], aPass: [0, 0], winner: team, seg: seg + 1,
        flash: s.names[team] + '过 A，赢下这一局；两队从打 2 重新开始' };
    }
    if (resetByLimit) {
      const lv = levels.slice();
      lv[team] = 0;                       /* 只有冲 A 失败这队回 2 */
      const fails = aFails.slice();
      fails[team] = 0;
      return { ...next, levels: lv, current: 0, currentTeam: team, aFails: fails, aPass, seg,
        flash: '冲 A 失败 ' + aLimit + ' 次，' + s.names[team] + '回 2，' + s.names[loser] + '仍在打' + GD_LEVELS[otherLevel] + '，比赛继续' };
    }
    return next;
  });

  /* 撤掉最后一副（纯函数，undo 和 undoTo 共用） */
  const gdUndoOnce = (s) => {
    if (!s.history.length) return s;
    const h = s.history[s.history.length - 1];
    const b = h.before;
    if (b) {
      return { ...s, levels: b.levels.slice(), current: b.current, currentTeam: b.currentTeam,
        aFails: b.aFails.slice(), aPass: (b.aPass || [0, 0]).slice(),
        winner: b.winner, wins: (b.wins || [0, 0]).slice(), seg: b.seg,
        history: s.history.slice(0, -1) };
    }
    const before = h.beforeLevels || h.levels;
    return { ...s, levels: before.slice(), current: h.play, currentTeam: h.playTeam,
      history: s.history.slice(0, -1) };
  };

  const undo = () => setState(s => {
    if (!s.history.length) return s;
    return { ...gdUndoOnce(s), flash: '已撤销，回到上一副' };
  });

  /* 撤到某一副之前：这一副以及它之后的都撤掉 */
  const undoTo = (id) => setState(s => {
    let cur = s;
    let n = 0;
    while (cur.history.length && cur.history[cur.history.length - 1].id >= id) {
      cur = gdUndoOnce(cur);
      n += 1;
    }
    if (!n) return s;
    return { ...cur, flash: n > 1 ? ('已撤销 ' + n + ' 副，回到打 ' + GD_LEVELS[cur.current]) : '已撤销，回到上一副' };
  });

  /* 重开只清牌局，不重置玩家惯用的过 A 模式 */
  const reset = () => setState(s => ({ ...gdBaseState(), mode: s.mode, flash: '已重开，两队从打 2 开始' }));
  const setMode = mode => setState(s => ({ ...s, mode: gdMode(mode).key, aFails: [0, 0], aPass: [0, 0], flash: '已切换到「' + gdMode(mode).label + '」模式' }));
  const rename = (i, v) => setState(s => {
    const n = s.names.slice(); n[i] = v || s.names[i];
    return { ...s, names: n };
  });
  const clearFlash = () => setState(s => ({ ...s, flash: '' }));
  return { state, record, undo, undoTo, reset, setMode, rename, clearFlash };
}

/* 全场本副统一打这个点数；这里只说明本级由哪队上副升级得到，不写成“属于谁” */
function gdPlaySource(s) {
  const last = s.history[s.history.length - 1];
  if (s.currentTeam === null) {
    return (s.seg || 1) > 1 ? '第 ' + s.seg + ' 局开始，两队从打 2 起' : '首副，全场打 2';
  }
  if (last && last.passedA) return s.names[last.aTeam] + '过 A 后新局，本副打' + s.names[last.aTeam] + '的 2';
  if (last && last.resetByLimit && s.currentTeam === last.aTeam) return '冲 A 失败回 2，本级从 2 起';
  if (last && last.failedA) return '上副没过去，本级仍是 ' + GD_LEVELS[s.current];
  return '上副由' + s.names[s.currentTeam] + '升到本级';
}

/* 牌面右上角状态：冲 A 没过并没有升级，不能写成「上副升 N 级」 */
function gdStatusText(s, team) {
  const last = s.history[s.history.length - 1];
  if (!last) return '尚未开始';
  /* 回 2 只回自己这一队，对手的牌面文案不受影响 */
  if (last.resetByLimit && last.aTeam === team) return '冲 A 失败，已回 2';
  if (last.passedA && last.aTeam === team) return '上局过 A 获胜';
  if (last.failedA && last.team === team) return '上副冲 A 没过';
  if (s.currentTeam === team) return '本级由这队升级';
  if (last.team === team) return '上副升 ' + last.up + ' 级';
  return '上副没升级';
}

function GdFlash({ text, onDone, style }) {
  React.useEffect(() => {
    if (!text) return;
    const t = setTimeout(onDone, 3200);
    return () => clearTimeout(t);
  }, [text]);
  if (!text) return null;
  return <div style={{ position: 'absolute', left: 14, right: 14, top: 96, zIndex: 45, padding: '12px 14px', borderRadius: 10, fontSize: 13, lineHeight: 1.5, cursor: 'pointer', boxShadow: '0 8px 24px rgba(0,0,0,.22)', ...style }} onClick={onDone}>{text}</div>;
}
