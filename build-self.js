#!/usr/bin/env node
/* 把 shared-core.jsx + web-app.jsx 编译成一个不依赖 CDN 的单文件页面
   用法：node build-self.js
   依赖 @babel/standalone + react@18 + react-dom@18（放在项目 node_modules，或 /tmp/gd-build/node_modules） */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const LOCAL = path.join(ROOT, 'node_modules');
const MOD = fs.existsSync(path.join(LOCAL, '@babel/standalone')) ? LOCAL : '/tmp/gd-build/node_modules';
const Babel = require(path.join(MOD, '@babel/standalone'));
const TITLE = '掼蛋记分器';

const core = fs.readFileSync(path.join(ROOT, 'shared-core.jsx'), 'utf8');
const app = fs.readFileSync(path.join(ROOT, 'web-app.jsx'), 'utf8');
const bundle = core + '\n' + app + '\n' +
  "const root = ReactDOM.createRoot(document.getElementById('root'));\nroot.render(<WebApp />);\n";

const compiled = Babel.transform(bundle, {
  /* 必须 classic：新版 preset-react 默认 automatic，会产出 import "react/jsx-runtime"，
     普通 <script> 里跑不了（React 是 UMD 全局，不是 ESM） */
  presets: [['react', { runtime: 'classic' }]],
  filename: 'app.jsx',
  compact: false,
  comments: true,
}).code;

const react = fs.readFileSync(path.join(MOD, 'react/umd/react.production.min.js'), 'utf8');
const reactDom = fs.readFileSync(path.join(MOD, 'react-dom/umd/react-dom.production.min.js'), 'utf8');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0F1112">
<title>${TITLE}</title>
<script>${react}</script>
<script>${reactDom}</script>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
  html, body { margin: 0; padding: 0; height: 100%; background: #0F1112; overflow: hidden; }
  html { height: 100vh; height: 100dvh; }
  body { height: 100vh; height: 100dvh; }
  #root { width: 100%; height: 100vh; height: 100dvh; }
  button { font-family: inherit; touch-action: manipulation; }
</style>
</head>
<body>
<div id="root"></div>
<script>${compiled}</script>
</body>
</html>
`;

const targets = [
  path.join(ROOT, 'web/index.html'),
  path.join(ROOT, 'web/dist/index.html'),
  path.join(ROOT, `${TITLE}.html`),
];
targets.forEach((p) => {
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(p, html);
  console.log('✓', p, (html.length / 1024).toFixed(0) + 'K');
});
