# mini-projects

乱七八糟的小项目合集，全部公开可看。

| 项目 | 目录 | 说明 |
|---|---|---|
| NOVA P-116 拍立得相机 | [`polaroid/`](polaroid/) | 原生 WebGL2 + 手写 GLSL ES 3.00 的可交互 3D 拍立得；单文件 HTML，零依赖，双击即可在 Chrome 运行 |
| SONY α7 IV 微单模拟 | [`sony-a7m4/`](sony-a7m4/) | 同一套自研 WebGL2 引擎重构的全画幅微单：程序化生成机身 / 镜头 / 丝印，实时取景、菜单、回放、曝光模型与合成音效 |

## 项目 1：NOVA P-116 拍立得

- 文件：`polaroid/NOVA_P-116_polaroid.html`（单文件，零外部依赖，约 82 KB）
- 运行：下载后用最新版 Chrome 打开
- 在线看：在仓库 Settings → Pages 里把 Source 设为 `main` 分支根目录 `/`，之后访问 `https://linklin0123.github.io/mini-projects/polaroid/NOVA_P-116_polaroid.html`
- 交互：左键拖拽旋转、滚轮/双指缩放、1–4 切视角、R 复位；点橙色快门或按空格拍照；F 闪光、P 电源、D 仓门、V 取景器、M 静音；Esc 退出/收起
- 特性：逐像素 PBR 着色、程序化影棚光、SDF 点阵屏、10 类程序化相纸画面、Web Audio 合成音效

## 项目 2：SONY α7 IV · ILCE-7M4

- 入口：`sony-a7m4/index.html`（多文件工程，零依赖、零外部资源，`file://` 双击即可）
- 在线看：Pages 已开启时访问 `https://linklin0123.github.io/mini-projects/sony-a7m4/`
- 结构：`css/style.css` + `js/core.js`（数学库与程序化几何）/ `shaders.js`（PBR、地面、实时取景）/ `model.js`（机身、三支 E 卡口镜头、丝印贴图）/ `ui.js`（后屏 HUD、菜单、Fn、回放）/ `app.js`（曝光模型、拾取交互、音效、渲染循环）
- 交互：拖拽旋转、滚轮缩放、1–4 正/侧/背/顶视、R 复位；点机身任意部件（快门、模式盘、EV 盘、拨轮、电源、C1/C2、MENU、Fn、回放、删除、摇杆、镜头释放键、后屏、取景器、卡槽门）都有反应
- 功能：P/A/S/M 曝光模型与真实档位、ISO 100–51200、三支镜头可拆装、实时取景 10 个程序化场景、索尼式三栏菜单、Fn 快捷菜单、回放与删除、EVF 取景器、Web Audio 合成快门声
