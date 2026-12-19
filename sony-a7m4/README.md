# SONY α7 IV · ILCE-7M4 — 原生 WebGL2 交互模拟（多文件工程）

零依赖、零外部资源，所有几何体在 JavaScript 中程序化生成，所有贴图在着色器中程序化绘制。

## 运行
直接用最新版 Chrome / Edge 打开 `index.html`（file:// 即可，无需服务器）。

## 文件结构
- `index.html` — 页面骨架与 DOM
- `css/style.css` — HUD、侧栏、后屏放大、EVF 样式
- `js/core.js` — 数学库 + 几何生成器 + GL 工具
- `js/shaders.js` — 主 PBR 着色器、地面、实时取景着色器（10 个程序化场景）
- `js/model.js` — α7 IV 机身 / 镜头 / 丝印贴图
- `js/ui.js` — 后屏与 EVF：实时取景 HUD、索尼菜单、Fn、回放
- `js/app.js` — 曝光模型、交互、拾取、音效、渲染循环

## 操作
- 拖拽旋转 · 滚轮缩放 · 1–4 正/侧/背/顶视 · R 复位
- 点击机身：快门 / 模式盘 / EV 盘 / 拨轮 / 电源 / C1 / C2 / MENU / Fn / 回放 / 删除 / 摇杆 / 镜头释放键 / 后屏 / 取景器 / 卡槽门
- Space 快门 · M 模式 · [ ] 光圈 · , . 快门 · - = ISO · ← → EV · B 回放 · F Fn · V 取景器 · S 放大后屏 · L 拆/装镜头 · C 对焦 · N 切场景 · D 卡槽门 · K 静音 · P 电源
