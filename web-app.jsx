/* 真正移动网页版：全屏、无手机边框、无微信外壳、无红色背景 */
const WEB_KEY = 'guandan-score-web-v4';
const WEB_PLACES = [{ key: 1, label: '头游' }, { key: 2, label: '二游' }, { key: 3, label: '三游' }, { key: 4, label: '末游' }];
const WEB_TABS = ['记分', '记录', '规则'];
const WEB_PAGES = { '记分': 'pages/index/index', '记录': 'pages/history/history', '规则': 'pages/rules/rules' };
const WEB_INK = '#151719';
const WEB_RED = '#B02F20';
const WEB_PAPER = '#F4EFE4';

function webLevelColor(s) {
  return s.currentTeam === 0 ? WEB_RED : WEB_INK;
}

function WebCardFace({ level, status, dark }) {
  const soft = dark ? '#B8B0A6' : '#FFE4DE';
  return <div style={{ background: dark ? WEB_INK : WEB_RED, color: WEB_PAPER, flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: 'center', padding: 'clamp(6px, 2vw, 14px) clamp(16px, 5vw, 22px)' }}>
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, fontSize: 10, letterSpacing: 2, color: soft }}>
      <span>{dark ? 'BLACK SUIT' : 'RED SUIT'}</span>
      <span style={{ letterSpacing: 0, whiteSpace: 'nowrap' }}>{status}</span>
    </div>
    <div style={{ fontSize: 'clamp(26px, 8vw, 36px)', fontWeight: 800, lineHeight: 1.12, marginTop: 4, whiteSpace: 'nowrap' }}>{dark ? '对方级' : '我方级'} {GD_LEVELS[level]}</div>
    <div style={{ position: 'absolute', right: -10, top: '50%', transform: 'translateY(-50%)', fontSize: 'clamp(64px, 17vw, 100px)', lineHeight: 1, color: dark ? 'rgba(244,239,228,.06)' : 'rgba(244,239,228,.14)', fontFamily: 'Georgia, serif', pointerEvents: 'none' }}>{dark ? '♠' : '♥'}</div>
  </div>;
}

/* 四个游数按钮：横排、加大，放在所属牌面正下方 */
function WebPlaceRow({ team, dark, picks, onPick }) {
  const ink = dark ? WEB_INK : WEB_RED;
  return <div style={{ flexShrink: 0, display: 'flex', gap: 'clamp(6px, 1.8vw, 10px)', padding: 'clamp(7px, 2vw, 10px) clamp(12px, 4vw, 18px)', background: dark ? WEB_INK : WEB_RED }}>
    {WEB_PLACES.map(p => {
      const selected = picks.some(x => x.team === team && x.place === p.key);
      return <button key={p.key} data-place={`${team}-${p.key}`} onClick={() => onPick(team, p.key)} style={{
        flex: 1, height: 'clamp(44px, 7vh, 60px)', borderRadius: 8,
        border: selected ? `2px solid ${WEB_PAPER}` : '1px solid rgba(244,239,228,.45)',
        background: selected ? WEB_PAPER : 'rgba(244,239,228,.13)',
        color: selected ? ink : WEB_PAPER,
        fontSize: 'clamp(15px, 4.4vw, 18px)', fontWeight: 800, cursor: 'pointer',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>{p.label}</button>;
    })}
  </div>;
}

function WebHome({ g }) {
  const s = g.state;
  const last = s.history[s.history.length - 1];
  const [picks, setPicks] = React.useState([]);
  const picksRef = React.useRef([]);
  const updatePicks = next => { picksRef.current = next; setPicks(next); };
  const onPick = (team, place) => {
    const prev = picksRef.current;
    let next;
    if (!prev.length || prev[0].team !== team) next = [{ team, place }];
    else if (prev.some(x => x.place === place)) next = [];
    else next = prev.concat({ team, place });
    updatePicks(next);
    if (next.length !== 2) return;
    const places = next.map(x => x.place);
    if (places.includes(1)) {
      const winner = next[0].team;
      const mate = places.find(x => x !== 1);
      g.record(winner, mate);
    } else {
      const winner = 1 - next[0].team;
      const mate = [2, 3, 4].find(x => !places.includes(x));
      g.record(winner, mate);
    }
    updatePicks([]);
  };
  const mode = gdMode(s.mode);
  const aLimit = mode.failLimit;
  const passTimes = mode.passTimes || 0;
  const aAttempts = passTimes
    ? s.names.map((n, i) => s.levels[i] === 12 ? n + '第 ' + Math.min(passTimes, ((s.aPass || [0, 0])[i] || 0) + 1) + ' 次' : n + '未到 A').join(' · ')
    : (s.aFails || [0, 0]).map((n, i) => s.names[i] + (aLimit ? ' ' + n + '/' + aLimit : (n ? '已冲 ' + n + ' 次' : '未冲'))).join(' · ');
  const pending = picks.length
    ? '已选 ' + s.names[picks[0].team] + '·' + WEB_PLACES.find(p => p.key === picks[0].place).label + '，再点同队一个游数'
    : (s.current === 12 ? (passTimes ? '三次过 A：' : 'A 局冲关：') + aAttempts
      : (last && last.passedA ? s.names[last.aTeam] + '刚过 A，这局拿下'
        : (last && last.gong ? last.gong
          : (last && last.failedA ? '上一副冲 A 没过，继续打 A'
            : '同队点两下游数，自动升级'))));
  /* 三次过 A：大数字就是 A，右边挂 A1/A2/A3 表示正在打第几次 */
  const aBadge = (passTimes && s.current === 12 && s.currentTeam !== null)
    ? String(Math.min(passTimes, ((s.aPass || [0, 0])[s.currentTeam] || 0) + 1))
    : '';
  return <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
    <div style={{ flex: '0 1 calc(20% + 20px)', minHeight: 130, display: 'flex', flexDirection: 'column' }}>
      <WebCardFace level={s.levels[0]} status={gdStatusText(s, 0)} dark={false} />
      <WebPlaceRow team={0} dark={false} picks={picks} onPick={onPick} />
    </div>
    <div style={{ flex: 1, minHeight: 0, background: WEB_PAPER, color: WEB_INK, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', borderTop: `2px solid ${WEB_INK}`, borderBottom: `2px solid ${WEB_INK}`, padding: 'clamp(8px, 2vw, 14px) clamp(16px, 5vw, 24px)' }}>
      <div style={{ fontSize: 11, color: '#6C655B', letterSpacing: 3 }}>本副全场打</div>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'center', margin: 'clamp(4px, 1.5vw, 10px) 0' }}>
        <div data-level-owner={s.currentTeam === null ? 'none' : (s.currentTeam === 0 ? 'we' : 'them')} style={{ fontSize: 'clamp(72px, 22vh, 168px)', fontWeight: 900, letterSpacing: -6, lineHeight: 0.95, color: webLevelColor(s) }}>{GD_LEVELS[s.current]}</div>
        {aBadge && <div data-a-badge={aBadge} style={{ minWidth: 22, marginLeft: 8, marginTop: 8, padding: '2px 6px', borderRadius: 4, background: s.currentTeam === 0 ? WEB_RED : WEB_INK, color: WEB_PAPER, fontSize: 15, fontWeight: 800, textAlign: 'center', lineHeight: 1.3 }}>{aBadge}</div>}
      </div>
      <div style={{ fontSize: 12, color: '#6C655B', textAlign: 'center' }}>{gdPlaySource(s)}</div>
      <div style={{ fontSize: 12, color: WEB_RED, fontWeight: 800, marginTop: 6, textAlign: 'center' }}>{pending}</div>
    </div>
    <div style={{ flex: '0 1 calc(20% + 20px)', minHeight: 130, display: 'flex', flexDirection: 'column' }}>
      <WebCardFace level={s.levels[1]} status={gdStatusText(s, 1)} dark />
      <WebPlaceRow team={1} dark picks={picks} onPick={onPick} />
    </div>
  </div>;
}

/* 级路和明细合成一页：上面看两队走到哪、当前打几，下面看每一副的流水 */
function WebLog({ g }) {
  const s = g.state;
  const groups = [];
  s.history.forEach(h => {
    const seg = h.seg || 1;
    let group = groups.find(x => x.seg === seg);
    if (!group) { group = { seg, items: [] }; groups.push(group); }
    group.items.push(h);
  });
  const logMode = gdMode(s.mode);
  const logBadge = (logMode.passTimes && s.current === 12 && s.currentTeam !== null)
    ? String(Math.min(logMode.passTimes, ((s.aPass || [0, 0])[s.currentTeam] || 0) + 1))
    : '';
  return <div style={{ height: '100%', overflow: 'auto', padding: '18px clamp(16px, 5vw, 22px) 28px' }}>
    <div style={{ fontSize: 10, color: '#F07059', letterSpacing: 2, fontWeight: 800 }}>ROUND LOG</div>
    <div style={{ fontSize: 24, fontWeight: 800, margin: '8px 0 16px' }}>全部记录</div>

    {/* 两队级路：一屏看清谁走到哪、还差几格到 A */}
    {[0, 1].map(t => <div key={t} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 7 }}>
      <div style={{ width: 62, flexShrink: 0, fontSize: 11, fontWeight: 800, color: t === 0 ? WEB_RED : WEB_PAPER, opacity: t === s.currentTeam ? 1 : 0.72 }}>
        {t === 0 ? '我方' : '对方'} {GD_LEVELS[s.levels[t]]}
      </div>
      <div style={{ flex: 1, display: 'flex', gap: 2 }}>
        {GD_LEVELS.map((lv, i) => {
          const isCur = i === s.levels[t];
          const isDone = i < s.levels[t];
          const bg = isCur ? (t === 0 ? WEB_RED : WEB_PAPER) : (isDone ? '#41474A' : '#2A2E30');
          const fg = isCur ? (t === 0 ? '#fff' : WEB_INK) : (isDone ? '#CFD3D4' : '#8B8F90');
          return <div key={lv} style={{ flex: 1, height: 24, background: bg, color: fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 10, fontWeight: isCur ? 800 : 500, borderRadius: isCur ? 3 : 0 }}>{lv}</div>;
        })}
      </div>
    </div>)}

    <div style={{ marginTop: 14, padding: '11px 14px', background: '#1E2224', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start' }}>
        <div data-level-owner={s.currentTeam === null ? 'none' : (s.currentTeam === 0 ? 'we' : 'them')} style={{ fontSize: 40, fontWeight: 900, lineHeight: 1, color: s.currentTeam === 0 ? '#F07059' : WEB_PAPER }}>{GD_LEVELS[s.current]}</div>
        {logBadge && <div data-a-badge={logBadge} style={{ minWidth: 18, marginLeft: 5, padding: '1px 4px', borderRadius: 3, background: s.currentTeam === 0 ? '#F07059' : WEB_PAPER, color: WEB_INK, fontSize: 10, fontWeight: 800, textAlign: 'center' }}>{logBadge}</div>}
      </div>
      <div style={{ fontSize: 11, lineHeight: 1.7, color: '#B8B0A6' }}>
        {gdPlaySource(s)}<br />共 {s.history.length} 副 · 第 {s.seg || 1} 局
      </div>
    </div>

    <div style={{ marginTop: 18 }}>
    {!s.history.length && <div style={{ padding: 28, border: '1px dashed #4A4540', textAlign: 'center', color: '#B8B0A6', fontSize: 13 }}>空空的，去首页点两下试试。</div>}
    {groups.slice().reverse().map((group, gi) => <React.Fragment key={group.seg}>
      {gi > 0 && <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0 10px', color: '#F07059', fontSize: 11, fontWeight: 800 }}>
        <span style={{ flex: 1, height: 1, background: '#F07059' }} /><span>过 A 后新局 · 从打 2 开始</span><span style={{ flex: 1, height: 1, background: '#F07059' }} />
      </div>}
      {group.items.slice().reverse().map(h => <div key={h.id} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid #2A2E30' }}>
        <div style={{ width: 34, height: 46, borderRadius: 3, background: h.passedA ? '#F07059' : (h.team === 0 ? WEB_RED : '#3A4043'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800 }}>{GD_LEVELS[h.to]}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 14, fontWeight: 700 }}>
            {s.names[h.team]} 头游 · {GD_PLACES.find(p => p.key === h.place).label}
            {h.passedA && <span style={{ marginLeft: 8, color: '#F07059', fontSize: 11 }}>{s.names[h.aTeam]} 过 A 获胜</span>}
          </div>
          <div style={{ fontSize: 11, color: '#B8B0A6', marginTop: 4 }}>
            {h.passedA
              ? '过关 · 本副打' + GD_LEVELS[h.play]
              : (h.aStep
                ? '第 ' + h.aStep + ' 次拿下 · 本副打' + GD_LEVELS[h.play]
                : (h.from === h.to
                  ? '打 A 没过去 · 本副打' + GD_LEVELS[h.play]
                  : GD_LEVELS[h.from] + '→' + GD_LEVELS[h.to] + ' +' + h.up + ' · 本副打' + GD_LEVELS[h.play]))}
          </div>
          {(h.failedA || h.aStep) && <div style={{ fontSize: 11, color: '#F07059', marginTop: 3 }}>
            {h.resetByLimit
              ? ('冲 A 失败 ' + h.attempt + ' 次 · ' + s.names[h.aTeam] + '回 2，' + s.names[1 - h.aTeam] + '仍在打' + GD_LEVELS[h.otherLevel])
              : (h.failedA
                ? ('冲 A 第 ' + h.attempt + ' 次没过 · ' + s.names[h.aTeam] + '继续打 A')
                : (h.passedA
                  ? ('三次过 A 第 ' + h.aStep + ' 次拿下 · 过关')
                  : ('三次过 A 第 ' + h.aStep + ' 次拿下 · 还差 ' + (h.passTimes - h.aStep) + ' 次')))}
          </div>}
        </div>
        <button data-undo-id={h.id} onClick={() => g.undoTo(h.id)} style={{ border: '1px solid #4A4540', background: 'transparent', color: '#F07059', borderRadius: 5, padding: '8px 10px', fontSize: 12, cursor: 'pointer', flexShrink: 0 }}>撤销</button>
      </div>)}
    </React.Fragment>)}
    </div>
  </div>;
}

function WebRules({ g }) {
  const sections = [
    ['首页怎么记', [['同队点两下', '红牌或黑牌下方，点两个游数'], ['自动算', '补齐另一队名次，只升上游方'], ['点错了', '去记录页点那一行的撤销，连同后面的一起撤掉']]],
    ['本级怎么来', [['两队', '各从 2 起，各记各的'], ['下一副', '全场打上副头游方的新级'], ['例子', '都打 2，对方头游 + 三游 → 全场打 4']]],
    ['升级', [['头游 + 二游', '+3'], ['头游 + 三游', '+2'], ['头游 + 末游', '+1']]],
    ['过 A / 进贡', [['过 A', '按当前模式判定'], ['过关后', '两队自动回到打 2'], ['进贡', '末游向头游贡最大牌，红桃级牌除外'], ['末游同队', '队内贡，对手二游三游不用贡'], ['抗贡', '两大王可抗贡']]],
  ];
  return <div style={{ height: '100%', overflow: 'auto', padding: '18px clamp(16px, 5vw, 22px) 28px' }}>
    <div style={{ fontSize: 10, color: '#F07059', letterSpacing: 2, fontWeight: 800 }}>RULES / QUICK CARD</div>
    <div style={{ fontSize: 24, fontWeight: 800, margin: '8px 0 14px' }}>几句话讲清规则</div>
    <div style={{ fontSize: 13, fontWeight: 800, marginBottom: 8 }}>过 A 模式</div>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8, marginBottom: 10 }}>
      {GD_A_MODES.map(m => <button key={m.key} data-mode={m.key} onClick={() => g.setMode(m.key)} style={{ border: `2px solid ${g.state.mode === m.key ? '#F07059' : '#4A4540'}`, background: g.state.mode === m.key ? '#2A1A18' : 'transparent', color: g.state.mode === m.key ? '#F07059' : '#B8B0A6', borderRadius: 6, padding: '10px 6px', fontSize: 12, fontWeight: g.state.mode === m.key ? 800 : 500, cursor: 'pointer' }}>{m.label}</button>)}
    </div>
    <div style={{ fontSize: 11, color: '#B8B0A6', lineHeight: 1.6, marginBottom: 16 }}>{gdMode(g.state.mode).rule}。切换只清冲 A 次数，不清级数。</div>
    {sections.map(sec => <div key={sec[0]} style={{ marginBottom: 18 }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: '#F07059', marginBottom: 6 }}>{sec[0]}</div>
      {sec[1].map(r => <div key={r[0]} style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '9px 0', borderBottom: '1px solid #2A2E30', fontSize: 12 }}>
        <span>{r[0]}</span><span style={{ color: '#F4EFE4', textAlign: 'right' }}>{r[1]}</span>
      </div>)}
    </div>)}
    <div style={{ fontSize: 12, color: '#B8B0A6', lineHeight: 1.7 }}>红桃级牌是「逢人配」，能当除大小王外的任意牌。</div>
  </div>;
}

function WebApp() {
  const g = gdUseGame(WEB_KEY);
  const s = g.state;
  const [tab, setTab] = React.useState('记分');
  const reset = () => g.reset();
  const body = { '记分': <WebHome g={g} />, '记录': <WebLog g={g} />, '规则': <WebRules g={g} /> }[tab];
  const wins = s.wins || [0, 0];
  const hasWin = wins[0] + wins[1] > 0;
  return <div style={{ height: '100dvh', minHeight: 0, background: '#0F1112', color: WEB_PAPER, display: 'flex', flexDirection: 'column', fontFamily: '-apple-system, "PingFang SC", sans-serif' }}>
    <header style={{ flexShrink: 0, minHeight: 46, padding: 'env(safe-area-inset-top) 14px 0', display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: '#0F1112' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 800, letterSpacing: 1 }}>掼蛋记分器</div>
        <div style={{ fontSize: 10, color: s.winner !== null ? '#F07059' : '#B8B0A6', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {s.winner !== null
            ? s.names[s.winner] + '过 A 获胜 · 第 ' + (s.seg || 1) + ' 局开始'
            : '第 ' + (s.seg || 1) + ' 局' + (hasWin ? ' · ' + s.names[0] + ' ' + wins[0] + ' : ' + wins[1] + ' ' + s.names[1] : ' · ' + gdMode(s.mode).label + '模式')}
        </div>
      </div>
      <div style={{ flexShrink: 0, display: 'flex', alignItems: 'center', gap: 6 }}>
        {/* 撤销、重开只属于记分页；记录页每行自带撤销，规则页只留规则 */}
        {tab === '记分' && s.history.length > 0 && <button data-web-undo onClick={() => g.undo()} style={{ border: '1px solid #F07059', background: 'transparent', color: '#F07059', borderRadius: 6, padding: '7px 10px', fontSize: 12, cursor: 'pointer' }}>撤销</button>}
        {tab === '记分' && <button data-web-reset onClick={reset} style={{ border: '1px solid #4A4540', background: 'transparent', color: '#F4EFE4', borderRadius: 6, padding: '7px 10px', fontSize: 12, cursor: 'pointer' }}>重开</button>}
      </div>
    </header>
    <main data-mp-page={WEB_PAGES[tab]} style={{ flex: 1, minHeight: 0, position: 'relative', overflow: 'hidden' }}>
      {tab === '记分' && <GdFlash text={g.state.flash} onDone={g.clearFlash} style={{ background: WEB_PAPER, color: WEB_INK, top: 'auto', bottom: 'calc(20% + 34px)', padding: '9px 12px', fontSize: 12 }} />}
      {body}
    </main>
    <nav style={{ flexShrink: 0, height: 56, paddingBottom: 'env(safe-area-inset-bottom)', display: 'flex', background: '#0F1112', borderTop: '1px solid #2A2E30' }}>
      {WEB_TABS.map(t => <button key={t} data-web-tab={t} onClick={() => setTab(t)} style={{ flex: 1, border: 'none', background: 'transparent', color: tab === t ? '#F07059' : '#8B8F90', fontSize: 12, fontWeight: tab === t ? 800 : 500, cursor: 'pointer' }}>{t}</button>)}
    </nav>
  </div>;
}
