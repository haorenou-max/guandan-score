# 掼蛋记分器

打掼蛋老记不住「现在打几」？两队各点两下游数就自动升级，全场打几一屏看清。

同一套规则逻辑有两种形态：

- **网页版**（单文件 HTML，不用装、打开就用）：https://haorenou-max.github.io/guandan-score/
- **微信小程序**（WXML/WXSS + 纯 JS 核心，已上传开发版）

## 它解决什么

- 两队各自记级，从 2 起；每副只给上游方升级：搭档二游 +3、三游 +2、末游 +1。
- 全场每副只有一个级牌 = 上一副头游方升到的点数，白区大数字就是它。
- 同队点两下游数（如「我方 + 我方」），自动补齐另一队名次，不用算、不跳页。
- 进贡只认末游：末游向头游贡最大牌（红桃级牌除外）；头游末游同队时就是队内贡；双下两人都贡。
- 本地保存，不登录、不联网、不上传。

## 四种过 A 模式

| 模式 | 过关条件 |
|---|---|
| 正式 | 头游 + 搭档不是末游 |
| 双上 | 必须头游 + 二游 |
| 三次回 2 | 按正式条件；冲 A 失败 3 次，**只有自己回 2**，对手级数原封不动，不算输，比赛继续 |
| 三次过 A | 在 A 上每拿下一副记 1 次，攒满 3 次才过 A；白区 A 旁角标 1 → 2 → 3 |

任一模式过关：该队获胜、两队回 2 开新局（seg+1），header 记比分；过 A 后新局打的是过 A 那队的 2，大数字归属它、跟着红/黑配色。

## 撤销

记录页每一副右侧都有「撤销」：点哪一行就撤到那一副之前（这一副及之后的全部撤掉），级数、局数、比分、冲 A 次数、角标进度一并回退。

## 仓库结构

```
index.html            网页版单文件（GitHub Pages 入口，构建产物）
shared-core.jsx       两端共用的记分逻辑（React hook + 纯函数）
web-app.jsx           网页版界面（记分 / 记录 / 规则 三页）
build-self.js         把两个 jsx 编译成单文件 index.html
miniprogram/          微信小程序源码
  utils/game.js       纯函数核心（record / undo / undoTo / buildView），可 Node 直接测
  pages/index/        WXML + WXSS + 页面逻辑
tests/test-mp-game.js 小程序核心 18 组逻辑断言
verify-web.py         网页版 Playwright 冒烟（含多次撤销、模式、进贡常驻等断言）
```

规则只在两处实现：`miniprogram/utils/game.js` 和 `shared-core.jsx`，改动必须同步，否则两端行为会分叉；测试分别覆盖这两份。

## 本地开发

网页版构建（需要 Node）：

```bash
npm i @babel/standalone react@18 react-dom@18
node build-self.js          # 产出 web/index.html、web/dist/index.html、掼蛋记分器.html
```

测试：

```bash
node tests/test-mp-game.js  # 小程序核心逻辑
python3 verify-web.py       # 网页版冒烟（需 playwright + chromium）
```

小程序：用微信开发者工具导入 `miniprogram/` 目录即可（AppID 在 `project.config.json`）。

## 说明

- 规则采用 2022《竞技掼蛋竞赛规则（试行）》的通用部分；「三次回 2」「三次过 A」是民间常见变体，由用户按牌局习惯在规则页切换。
- 界面里「我方 / 对方」两队，没有「对家」——掼蛋里对家是队友。
