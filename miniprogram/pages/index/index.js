const game = require('../../utils/game.js');

/* 结算时给一下轻震，桌面上不用抬头看屏幕也知道记上了 */
function buzz() {
  if (!wx.vibrateShort) return;
  try {
    wx.vibrateShort({ type: 'light' });
  } catch (e) {
    /* 部分机型不支持，忽略 */
  }
}

Page({
  data: {
    tab: 'score',
    tabs: [
      { key: 'score', label: '记分' },
      { key: 'log', label: '记录' },
      { key: 'rules', label: '规则' },
    ],
    ruleSections: [
      {
        title: '首页怎么记',
        rows: [
          { k: '同队点两下', v: '红牌或黑牌下方点两个游数' },
          { k: '自动算', v: '补齐另一队名次，只升上游方' },
          { k: '点错了', v: '去记录页点那一行的撤销，连同后面的一起撤掉' },
        ],
      },
      {
        title: '本级怎么来',
        rows: [
          { k: '两队', v: '各从 2 起，各记各的' },
          { k: '下一副', v: '全场打上副头游方的新级' },
          { k: '例子', v: '都打 2，对方头游 + 三游 → 全场打 4' },
        ],
      },
      {
        title: '升级',
        rows: [
          { k: '头游 + 二游', v: '+3' },
          { k: '头游 + 三游', v: '+2' },
          { k: '头游 + 末游', v: '+1' },
        ],
      },
      {
        title: '过 A / 进贡',
        rows: [
          { k: '过 A', v: '按当前模式判定' },
          { k: '过关后', v: '两队自动回到打 2' },
          { k: '进贡', v: '末游向头游贡最大牌，红桃级牌除外' },
          { k: '末游同队', v: '队内贡，对手二游三游不用贡' },
          { k: '抗贡', v: '两大王可抗贡' },
        ],
      },
    ],
    historyCount: 0,
    places: game.PLACES,
    weLevel: '2',
    themLevel: '2',
    weStatus: '尚未开始',
    themStatus: '尚未开始',
    current: '2',
    levelOwnerCls: 'none',
    playSource: '首副，全场打 2',
    pending: '同队点两下游数，自动升级',
    headerSub: '第 1 局 · 正式模式',
    isWinnerLine: false,
    weSel: [false, false, false, false],
    themSel: [false, false, false, false],
    trail: [],
    historyGroups: [],
    hasHistory: false,
    mode: 'official',
    modes: game.A_MODES.map(function (m) { return { key: m.key, label: m.label }; }),
    modeRule: game.A_MODES[0].rule,
    flash: '',
  },

  onLoad() {
    this.state = game.load() || game.baseState();
    this.picks = [];
    this.refresh();
  },

  onUnload() {
    if (this.flashTimer) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
  },

  refresh(extra) {
    const view = game.buildView(this.state, this.picks);
    this.setData(Object.assign({}, view, extra || {}));
    game.save(this.state);
    this.scheduleFlash();
  },

  scheduleFlash() {
    if (this.flashTimer) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    if (!this.state.flash) return;
    this.flashTimer = setTimeout(() => {
      this.flashTimer = null;
      this.state = Object.assign({}, this.state, { flash: '' });
      this.setData({ flash: '' });
      game.save(this.state);
    }, 3200);
  },

  dismissFlash() {
    if (this.flashTimer) {
      clearTimeout(this.flashTimer);
      this.flashTimer = null;
    }
    this.state = Object.assign({}, this.state, { flash: '' });
    this.setData({ flash: '' });
    game.save(this.state);
  },

  switchTab(event) {
    this.setData({ tab: event.currentTarget.dataset.tab });
  },

  /* 同队点两下游数：补齐另一队名次，只升上游方 */
  onPick(event) {
    const dataset = event.currentTarget.dataset;
    const team = Number(dataset.team);
    const place = Number(dataset.place);
    const prev = this.picks;
    let next;
    if (!prev.length || prev[0].team !== team) {
      next = [{ team: team, place: place }];
    } else {
      const same = prev.some(function (x) { return x.place === place; });
      next = same ? [] : prev.concat([{ team: team, place: place }]);
    }
    this.picks = next;
    if (next.length !== 2) {
      this.refresh();
      return;
    }

    const picked = next.map(function (x) { return x.place; });
    let winner;
    let mate;
    if (picked.indexOf(1) >= 0) {
      winner = next[0].team;
      mate = picked[0] === 1 ? picked[1] : picked[0];
    } else {
      winner = 1 - next[0].team;
      const rest = [2, 3, 4].filter(function (x) { return picked.indexOf(x) < 0; });
      mate = rest[0];
    }
    this.state = game.record(this.state, winner, mate);
    this.picks = [];
    buzz();
    this.refresh();
  },

  onUndo() {
    this.state = game.undo(this.state);
    this.picks = [];
    this.refresh();
  },

  /* 点某一行「撤销」：这一副以及它之后的都撤掉 */
  onUndoTo(event) {
    const id = Number(event.currentTarget.dataset.id);
    this.state = game.undoTo(this.state, id);
    this.picks = [];
    this.refresh();
  },

  onReset() {
    wx.showModal({
      title: '重开一局',
      content: '会清空全部副数记录，两队回到打 2。确定吗？',
      confirmText: '重开',
      confirmColor: '#B02F20',
      success: (res) => {
        if (!res.confirm) return;
        const fresh = game.baseState();
        /* 重开不该把牌局惯用的过 A 模式也一起重置掉 */
        fresh.mode = this.state.mode;
        fresh.flash = '已重开，两队从打 2 开始';
        this.state = fresh;
        this.picks = [];
        this.refresh();
      },
    });
  },

  onMode(event) {
    this.state = game.resetMode(this.state, event.currentTarget.dataset.mode);
    this.refresh();
  },

  onShareAppMessage() {
    return {
      title: '掼蛋记分器 · 别再说记不住打几了',
      path: '/pages/index/index',
    };
  },

  onShareTimeline() {
    return { title: '掼蛋记分器 · 点两下就知道打几' };
  },
});
