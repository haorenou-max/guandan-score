const assert = require('assert');
let store = null;
global.wx = {
  getStorageSync: () => store,
  setStorageSync: (k, v) => { store = v; },
};
const game = require('../miniprogram/utils/game.js');

// 1. 首次默认打 2
let s = game.load() || game.baseState();
let v = game.buildView(s, []);
assert.strictEqual(v.current, '2', '首次应打 2');
assert.strictEqual(v.weLevel, '2');
assert.strictEqual(v.themLevel, '2');
assert.strictEqual(v.playSource, '首副，全场打 2');
assert.strictEqual(v.levelOwnerCls, 'none');

// 2. 我方头游 + 我方末游：我方 2→3，全场打 3，队内进贡
s = game.record(s, 0, 4);
v = game.buildView(s, []);
assert.strictEqual(v.weLevel, '3', '我方应 2→3');
assert.strictEqual(v.themLevel, '2', '对方不动');
assert.strictEqual(v.current, '3', '全场打 3');
assert.strictEqual(v.levelOwnerCls, 'we');
assert.ok(v.flash.includes('我方末游向我方头游进贡'), '队内进贡文案: ' + v.flash);
assert.ok(v.flash.includes('对方是二游三游，不用进贡'), '应说明对方不用贡');
console.log('✓ 头游+末游同队：我方升 1 级 → 打 3；队内进贡');

// 3. 撤销回到 2
s = game.undo(s);
v = game.buildView(s, []);
assert.strictEqual(v.weLevel, '2');
assert.strictEqual(v.current, '2');
assert.strictEqual(s.history.length, 0);
console.log('✓ 撤销回上一副');

// 4. 对方头游 + 对方末游：对方 2→3，队内进贡
s = game.record(s, 1, 4);
v = game.buildView(s, []);
assert.strictEqual(v.themLevel, '3');
assert.ok(v.flash.includes('对方末游向对方头游进贡'), v.flash);
assert.ok(v.flash.includes('我方是二游三游，不用进贡'), v.flash);
console.log('✓ 对方头游+末游：队内进贡，我方不用贡');

// 5. 用户例子：都打 2，对方头游 + 三游 → 对方升 2 到 4，打 4
s = game.baseState();
s = game.record(s, 1, 3);
v = game.buildView(s, []);
assert.strictEqual(v.themLevel, '4', '对方应 2→4');
assert.strictEqual(v.weLevel, '2');
assert.strictEqual(v.current, '4');
assert.ok(v.flash.includes('我方末游向对方头游进贡'), v.flash);
console.log('✓ 用户例子：对方头游+三游 → 升 2 → 打 4；我方末游贡对方头游');

// 6. 用户例子二：对方头游 + 二游 → 升 3 到 5，打 5；双下两人都贡
s = game.baseState();
s = game.record(s, 1, 2);
v = game.buildView(s, []);
assert.strictEqual(v.themLevel, '5', '对方应 2→5');
assert.strictEqual(v.current, '5');
assert.ok(v.flash.includes('双下'), v.flash);
assert.ok(v.flash.includes('两人（三游、末游）都要'), v.flash);
console.log('✓ 用户例子：对方头游+二游 → 升 3 → 打 5；双下两人都贡');

// 7. 正式模式：A 局头游+三游过 A，两队回 2，赢家记录
s = game.baseState();
s.levels = [12, 10];
s.current = 12;
s.currentTeam = 0;
s = game.record(s, 0, 3);
v = game.buildView(s, []);
assert.strictEqual(v.weLevel, '2', '过 A 后回 2');
assert.strictEqual(v.themLevel, '2');
assert.strictEqual(v.levelOwnerCls, 'we', '过 A 后打的是我方的 2，大数字应归我方（红）');
assert.ok(v.playSource.includes('我方的 2'), v.playSource);
assert.strictEqual(s.winner, 0);
assert.strictEqual(s.seg, 2, '应开新局');
assert.deepStrictEqual(s.wins, [1, 0], '赢一局应计入比分');
assert.ok(v.headerSub.includes('过 A 获胜'), v.headerSub);
assert.strictEqual(v.historyGroups.length, 1, '过 A 那副仍属第 1 局');
// 新局再记一副，才出现第二段与分割线
s = game.record(s, 0, 2);
v = game.buildView(s, []);
assert.strictEqual(v.historyGroups.length, 2, '新局记牌后应分两段');
assert.strictEqual(v.historyGroups[0].seg, 2, '最新段应是新局');
assert.strictEqual(v.historyGroups[1].showDivider, true, '两段之间要有分割线');
// 新局开打后，上一局的「刚过 A」标记要收起来，别一直挂着
assert.strictEqual(s.winner, null, '记了新一副就该清掉过 A 横幅');
assert.ok(v.headerSub.includes('第 2 局'), v.headerSub);
assert.ok(v.headerSub.includes('我方 1 : 0 对方'), v.headerSub);
console.log('✓ 正式模式过 A：自动回 2、开新局、比分 1:0、横幅自动收起、明细分割');

// 8. 双上模式：头游+三游不算过 A
s = game.baseState();
s.levels = [12, 10]; s.current = 12; s.currentTeam = 0; s.mode = 'double';
s = game.record(s, 0, 3);
assert.strictEqual(s.levels[0], 12, '双上模式不该过关');
assert.strictEqual(s.aFails[0], 1, '应记一次失败');
assert.strictEqual(s.winner, null);
console.log('✓ 双上模式：头游+三游不过 A，记失败 1 次');

// 9. 三次回 2：只有自己打回 2，对手级数原封不动、也不算新局
s = game.baseState();
s.levels = [12, 11]; s.current = 12; s.currentTeam = 0; s.mode = 'three';
for (let i = 0; i < 3; i += 1) s = game.record(s, 0, 4);
v = game.buildView(s, []);
assert.strictEqual(v.weLevel, '2', '失败方应回 2');
assert.strictEqual(v.themLevel, 'K', '对手级数不该被一起打回 2：' + v.themLevel);
assert.strictEqual(s.levels[1], 11, '对手仍是 K');
assert.strictEqual(s.seg, 1, '不是新局，不该开新局');
assert.strictEqual(s.winner, null, '三次失败不算赢');
assert.strictEqual(v.current, '2', '回 2 那队是上副头游，本副打 2');
assert.strictEqual(v.weStatus, '冲 A 失败，已回 2', v.weStatus);
assert.ok(v.playSource.includes('回 2'), v.playSource);
assert.ok(v.pending.includes('仍在打K'), '白区要写清对手还在 K：' + v.pending);
console.log('✓ 三次回 2：只有自己回 2，对手还在 K，比赛继续');

// 10. 三次过 A：每拿下一副记一次，第 3 次才过；白区显示 A1→A2→A3
s = game.baseState();
s.levels = [12, 10]; s.current = 12; s.currentTeam = 0;
s.mode = 'threeRound';
v = game.buildView(s, []);
assert.strictEqual(v.aBadge, '1', '刚上 A 角标应显示 1');
assert.strictEqual(v.aBadgeCls, 'we', '我方角标用红底');
assert.ok(v.pending.includes('三次过 A'), v.pending);
s = game.record(s, 0, 4);   // 头游 + 末游也算拿下一次
v = game.buildView(s, []);
assert.strictEqual(s.levels[0], 12, '第 1 次拿下不该过 A');
assert.strictEqual(v.aBadge, '2', '赢一次后角标应显示 2');
assert.ok(v.flash.includes('还差 2 次'), v.flash);
assert.strictEqual(v.historyGroups[0].items[0].sub.indexOf('第 1 次拿下'), 0, '明细要标第 1 次：' + v.historyGroups[0].items[0].sub);
s = game.record(s, 0, 2);
v = game.buildView(s, []);
assert.strictEqual(v.aBadge, '3', '赢两次后角标应显示 3');
assert.strictEqual(s.winner, null, '还没满 3 次不算过');
s = game.record(s, 0, 3);
assert.strictEqual(s.winner, 0, '第 3 次拿下应过 A');
assert.strictEqual(s.levels[0], 0, '过 A 后回 2');
assert.deepStrictEqual(s.wins, [1, 0]);
console.log('✓ 三次过 A：A1 → A2 → A3，第 3 次才过');

// 11. 存储往返
store = s;
const reloaded = game.load();
assert.ok(reloaded, '应能从存储恢复');
assert.strictEqual(reloaded.winner, 0);
console.log('✓ 本机存储往返正常');

// 12. 视图字段完整性（WXML 依赖）
v = game.buildView(s, []);
['weLevel','themLevel','current','aBadge','levelOwnerCls','playSource','pending','headerSub','weSel','themSel','trail','historyCount','historyGroups','hasHistory','modes','modeRule','flash','segLabel','modeLabel']
  .forEach(k => assert.ok(v[k] !== undefined, '缺字段 ' + k));
assert.strictEqual(v.trail.length, 2);
assert.strictEqual(v.trail[0].cells.length, 13);
assert.strictEqual(v.modes.length, 4);
console.log('✓ 视图字段齐全（WXML 依赖项全在）');

// 13. 进贡结论常驻：结算之后白区小字要一直写着谁贡谁，不能只闪 3 秒
s = game.baseState();
s = game.record(s, 1, 3);
v = game.buildView(s, []);
assert.ok(v.pending.includes('贡给'), '进贡应常驻在 pending：' + v.pending);
assert.ok(!v.pending.includes('同队点两下'), '不该退回默认引导：' + v.pending);
// 首副没进贡时才是默认引导
v = game.buildView(game.baseState(), []);
assert.ok(v.pending.includes('同队点两下'), v.pending);
console.log('✓ 进贡结论常驻白区，不再一闪就没');

// 14. 撤销要连比分一起退回去
s = game.baseState();
s.levels = [12, 10]; s.current = 12; s.currentTeam = 0;
s = game.record(s, 0, 3);
assert.deepStrictEqual(s.wins, [1, 0]);
s = game.undo(s);
assert.deepStrictEqual(s.wins, [0, 0], '撤销后比分应回退');
assert.strictEqual(s.winner, null, '撤销后过 A 横幅应收起');
assert.strictEqual(s.seg, 1, '撤销后回到第 1 局');
console.log('✓ 撤销同时回退级数、比分、局数');

// 15. 每行都能撤，而且撤的就是那一副（点第 2 副 = 把第 2 副及之后的都撤掉）
s = game.baseState();
s = game.record(s, 0, 2); // id 1，我方 2→5
s = game.record(s, 1, 3); // id 2，对方 2→4
s = game.record(s, 0, 2); // id 3，我方 5→8
v = game.buildView(s, []);
assert.strictEqual(v.historyGroups[0].items.length, 3, '列表应有三条');
s = game.undoTo(s, 2);
assert.strictEqual(s.history.length, 1, '应撤掉第 2、3 副');
assert.strictEqual(s.history[0].id, 1);
assert.strictEqual(s.levels[0], 3, '级数应回到第 1 副之后');
assert.strictEqual(s.levels[1], 0);
s = game.undoTo(s, 1);
assert.strictEqual(s.history.length, 0, '撤到第 1 副之前应清空');
assert.strictEqual(game.undoTo(s, 99), s, 'id 不存在应原样返回');
console.log('✓ 每行撤销真的撤到那一副，不是只撤最后一副');

// 16. 首局头部显示模式，出过比分后改显示比分
v = game.buildView(game.baseState(), []);
assert.strictEqual(v.headerSub, '第 1 局 · 正式模式');
assert.strictEqual(v.modeLabel, '正式');

// 17. A 局冲 A 失败：没有升级，就不能写「上副升 N 级」
s = game.baseState();
s.levels = [12, 10]; s.current = 12; s.currentTeam = 0;
s = game.record(s, 0, 4); // 正式模式：头游 + 末游 = 没过
v = game.buildView(s, []);
assert.strictEqual(v.current, 'A', '没过 A 应继续打 A');
assert.strictEqual(v.weStatus, '上副冲 A 没过', '失败方状态文案: ' + v.weStatus);
assert.strictEqual(v.themStatus, '上副没升级', '另一方状态文案: ' + v.themStatus);
const failedRow = v.historyGroups[0].items[0];
assert.ok(!failedRow.failedLabel.includes('/3'), '官方模式没有 3 次上限，不该写 /3：' + failedRow.failedLabel);
assert.ok(failedRow.failedLabel.includes('第 1 次没过'), failedRow.failedLabel);
assert.ok(failedRow.sub.includes('打 A 没过去'), 'A 局没升级别写成 A→A：' + failedRow.sub);
console.log('✓ A 局冲 A 失败：状态/明细文案都不再假装升级');

// 18. 三次过 A：前两次没过，第 3 次过；赢一次不算「失败」
s = game.baseState();
s.levels = [12, 10]; s.current = 12; s.currentTeam = 0; s.mode = 'threeRound';
s = game.record(s, 0, 4);
s = game.record(s, 0, 4);
assert.strictEqual(s.levels[0], 12, '第 2 次仍不该过');
assert.strictEqual(s.aFails[0], 0, '三次过 A 里赢一次不该记成失败');
s = game.record(s, 0, 4);
assert.strictEqual(s.winner, 0, '第 3 次拿下就该过 A');
assert.deepStrictEqual(s.wins, [1, 0]);
console.log('✓ 三次过 A：头游+末游也算拿下，攒满 3 次过关');

// 19. 三次回 2：第 3 次失败才回 2，明细写清「自己回 2、对手仍在打 X」
s = game.baseState();
s.levels = [12, 11]; s.current = 12; s.currentTeam = 0; s.mode = 'three';
for (let i = 0; i < 3; i += 1) s = game.record(s, 0, 4);
v = game.buildView(s, []);
assert.strictEqual(s.levels[0], 0, '三次失败后自己回 2');
assert.strictEqual(s.levels[1], 11, '对手不该被打回 2');
const backRow = v.historyGroups[0].items[0];
assert.ok(backRow.failedLabel.includes('我方回 2'), backRow.failedLabel);
assert.ok(backRow.failedLabel.includes('对方仍在打K'), backRow.failedLabel);
assert.ok(!backRow.failedLabel.includes('两队回 2'), '不能再说两队回 2：' + backRow.failedLabel);
console.log('✓ 三次回 2：明细写清只有自己回 2，对手仍在打 K');

// 20. 连续撤销不炸，撤到底回到初始态
s = game.baseState();
s = game.record(s, 0, 2);
s = game.record(s, 1, 3);
s = game.undo(s);
s = game.undo(s);
assert.strictEqual(s.history.length, 0);
assert.strictEqual(s.levels[0], 0);
assert.strictEqual(s.levels[1], 0);
const same = game.undo(s); // 空了再撤应原样返回
assert.strictEqual(same.history.length, 0);
v = game.buildView(same, []);
assert.strictEqual(v.headerSub, '第 1 局 · 正式模式');
console.log('✓ 连续撤销到底、空历史再撤不报错');

console.log('\n全部通过');
