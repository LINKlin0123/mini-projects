# mini-projects

乱七八糟的小项目合集，全部公开可看。

| 项目 | 目录 | 说明 |
|---|---|---|
| NOVA P-116 拍立得相机 | [`polaroid/`](polaroid/) | 原生 WebGL2 + 手写 GLSL ES 3.00 的可交互 3D 拍立得；单文件 HTML，零依赖，双击即可在 Chrome 运行 |

## 项目 1：NOVA P-116 拍立得

- 文件：`polaroid/NOVA_P-116_polaroid.html`（单文件，零外部依赖，约 82 KB）
- 运行：下载后用最新版 Chrome 打开
- 在线看：在仓库 Settings → Pages 里把 Source 设为 `main` 分支根目录 `/`，之后访问 `https://linklin0123.github.io/mini-projects/polaroid/NOVA_P-116_polaroid.html`
- 交互：左键拖拽旋转、滚轮/双指缩放、1–4 切视角、R 复位；点橙色快门或按空格拍照；F 闪光、P 电源、D 仓门、V 取景器、M 静音；Esc 退出/收起
- 特性：逐像素 PBR 着色、程序化影棚光、SDF 点阵屏、10 类程序化相纸画面、Web Audio 合成音效
