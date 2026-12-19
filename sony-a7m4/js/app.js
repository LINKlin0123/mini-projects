"use strict";
/* =====================================================================
   app.js — SONY α7 IV 全功能模拟：曝光模型 / 交互 / 菜单 / 渲染循环
   ===================================================================== */
const errBox = document.getElementById('err');
function fail(msg){ errBox.style.display = 'block'; errBox.textContent += msg + '\n'; console.error(msg); }
window.addEventListener('error', function(e){ fail('[error] ' + e.message + ' @ line ' + e.lineno); });

const canvas = document.getElementById('gl');
const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance' });
if(!gl){ document.getElementById('nogl').style.display = 'flex'; throw new Error('no webgl2'); }

/* ---------------- 常量 / 设置 ---------------- */
const SCENES = [
  { name: '日落海边', ev100: 9.5 }, { name: '晴天海边', ev100: 13.0 }, { name: '雪山', ev100: 14.5 },
  { name: '几何棚拍', ev100: 10.5 }, { name: '夜景城市', ev100: 4.5 }, { name: '森林', ev100: 11.0 },
  { name: '沙漠沙丘', ev100: 14.0 }, { name: '极光夜', ev100: 3.0 }, { name: '田野乡间', ev100: 13.5 },
  { name: '樱花', ev100: 12.5 }
];
const SHUTTERS = [1/8000,1/6400,1/5000,1/4000,1/3200,1/2500,1/2000,1/1600,1/1250,1/1000,1/800,1/640,1/500,1/400,1/320,1/250,1/200,1/160,1/125,1/100,1/80,1/60,1/50,1/40,1/30,1/25,1/20,1/15,1/13,1/10,1/8,1/6,1/5,1/4,0.3,0.4,0.5,0.6,0.8,1,1.3,1.6,2,2.5,3.2,4,5,6.3,8,10,13,15,20,25,30];
const ISOS = [100,125,160,200,250,320,400,500,640,800,1000,1250,1600,2000,2500,3200,4000,5000,6400,8000,10000,12800,16000,20000,25600,32000,40000,51200];
const MODES = ['P', 'A', 'S', 'M'];
const WB_TINT = [[1,1,1],[1.04,1.0,0.95],[1.09,1.0,0.91],[0.86,0.97,1.14]];

const settings = {
  quality:   { label: '图像质量', vals: ['RAW', 'JPEG', 'RAW+JPEG'], v: 2, hint: '选择静止影像的记录格式。RAW+JPEG 同时记录 14bit 原始数据与 JPEG，可拍张数减半。' },
  imgSize:   { label: '图像尺寸', vals: ['L:33M', 'M:20M', 'S:10M'], v: 0, hint: '33MP 全画幅 Exmor R CMOS 的图像尺寸。L 为 7008×4672。' },
  aspect:    { label: '纵横比', vals: ['3:2', '16:9', '1:1'], v: 0, hint: '选择静止影像的纵横比。' },
  drive:     { label: '拍摄模式', vals: ['单张拍摄', '连续拍摄'], v: 0, hint: '连续拍摄：约 10 张/秒高速连拍（本模拟每次快门连拍 3 张）。' },
  flashMode: { label: '闪光模式', vals: ['禁止闪光', '自动闪光', '强制闪光'], v: 0, hint: '内置无闪光灯，仅兼容外接闪光灯（热靴）。强制闪光会在曝光模拟中补充面部补光。' },
  creative:  { label: '创意外观', vals: ['ST', 'VV', 'PT', 'NT', 'BW'], v: 0, hint: 'ST 标准 / VV 生动 / PT 人像 / NT 中性 / BW 黑白。实时作用于取景画面。' },
  metering:  { label: '测光模式', vals: ['多重', '中心', '点测光'], v: 0, hint: '多重测光将画面分区加权；点测光只测中心约 3% 区域（本模拟中用于提示）。' },
  wb:        { label: '白平衡', vals: ['自动', '日光', '阴天', '白炽灯'], v: 0, hint: '调整取景画面的色温倾向。' },
  dro:       { label: 'DRO 动态范围', vals: ['关', 'Lv1', 'Lv2', 'Lv3', 'Lv4'], v: 0, hint: '动态范围优化：提亮暗部并抑制高光溢出。' },
  colorSpace:{ label: '色彩空间', vals: ['sRGB', 'Adobe RGB'], v: 0, hint: '选择色彩空间。Adobe RGB 适合印刷输出。' },
  afMode:    { label: '对焦模式', vals: ['AF-S', 'AF-C', 'MF'], v: 0, hint: 'AF-S 单次对焦 / AF-C 连续对焦（移动对焦点自动合焦）/ MF 手动对焦（不显示 AF 框）。' },
  afArea:    { label: '对焦区域', vals: ['广域', '区', '单点'], v: 0, hint: '广域 / 区 / 单点。在放大后的后屏上点击即可移动对焦点，或点机身摇杆逐格移动。' },
  afLight:   { label: 'AF 辅助照明', vals: ['自动', '关'], v: 0, hint: '暗光下点亮机身正面 AF 辅助灯。' },
  peaking:   { label: '峰值显示', vals: ['关', '开'], v: 0, hint: 'MF 手动对焦时用彩色峰值标示合焦区域。' },
  dispQuality: { label: '显示质量', vals: ['标准', '高'], v: 0, hint: '设置显示屏 / 取景器显示质量。' },
  touch:     { label: '触屏操作', vals: ['开', '关'], v: 0, hint: '开启后可在放大屏幕上触控选择对焦点与菜单。' },
  beep:      { label: '音频信号', vals: ['开', '关'], v: 0, hint: '合焦提示音 / 菜单提示音的开关。' },
  playAction:{ label: '播放影像', vals: ['执行', '取消'], v: 1, act: true, hint: '进入回放模式，查看已拍摄的影像与 EXIF 信息。' },
  delAction: { label: '删除当前影像', vals: ['执行', '取消'], v: 1, act: true, hint: '删除最近一张影像（回放模式下删除当前显示的影像）。' },
  format:    { label: '格式化存储卡', vals: ['执行', '取消'], v: 1, act: true, hint: '格式化 64GB SDXC UHS-II 卡（卡槽 1）。会清空所有已拍影像。' },
  reset:     { label: '重置设置', vals: ['执行', '取消'], v: 1, act: true, hint: '将曝光参数、模式和所有菜单项恢复为出厂默认值。' },
  version:   { label: '固件版本', vals: ['ILCE-7M4 · Ver.2.00'], v: 0, ro: true, hint: '机身固件版本。BIONZ XR 影像处理器。' }
};
const MENU_TABS = [
  { name: '拍摄', glyph: '拍', color: '#D8452B', items: ['quality', 'imgSize', 'aspect', 'drive', 'flashMode', 'creative'] },
  { name: '曝光/颜色', glyph: '曝', color: '#D98A1C', items: ['metering', 'wb', 'dro', 'colorSpace'] },
  { name: '对焦', glyph: '焦', color: '#2F86D8', items: ['afMode', 'afArea', 'afLight', 'peaking'] },
  { name: '播放', glyph: '播', color: '#2FA65A', items: ['playAction', 'delAction'] },
  { name: '设置', glyph: '设', color: '#7C5CD6', items: ['dispQuality', 'touch', 'beep', 'format', 'reset', 'version'] }
];
const FN_ITEMS = ['afMode', 'afArea', 'drive', 'wb', 'creative', 'dro'];

/* ---------------- 状态 ---------------- */
const CAM_DEF = { az: 0.60, el: 0.22, dist: 430 };
const state = {
  time: 0, power: true, mode: 'P',
  aperture: 4, shutter: 1/125, iso: 100, ev: 0,
  focal: 50, lens: 0, scene: 0,
  battery: 86, remaining: 1248, doorTgt: 0,
  photos: [], nextNo: 1, playIdx: 0,
  view: 'live', big: false, vf: false, disp: 0, muted: false,
  af: { x: 0.5, y: 0.46 }, afIdx: 0, afLock: false, afPending: 0, pendingShot: false,
  menu: { tab: 0, item: 0 }, fn: { idx: 0 },
  driving: 0, burstT: 0,
  hover: null,
  az: CAM_DEF.az, el: CAM_DEF.el, dist: CAM_DEF.dist, taz: CAM_DEF.az, tel: CAM_DEF.el, tdist: CAM_DEF.dist
};
const anim = { mode: 135 * DEG, evd: 0, pwr: 0, press: 0, door: 0 };

let exp = null;
let forceUI = true;

/* ---------------- 程序化音效 ---------------- */
let actx = null, masterGain = null;
function audio(){
  if(!actx){
    const AC = window.AudioContext || window.webkitAudioContext;
    if(!AC) return null;
    actx = new AC(); masterGain = actx.createGain(); masterGain.gain.value = 0.45; masterGain.connect(actx.destination);
  }
  if(actx.state === 'suspended') actx.resume();
  return actx;
}
function tone(freq, dur, opt = {}){
  if(state.muted) return; const ac = audio(); if(!ac) return;
  const delay = opt.delay || 0, type = opt.type || 'sine', vol = opt.vol || 0.3, slide = opt.slide || 0;
  const t0 = ac.currentTime + delay;
  const o = ac.createOscillator(), gn = ac.createGain();
  gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.004); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if(slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
  o.connect(gn); gn.connect(masterGain); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, opt = {}){
  if(state.muted) return; const ac = audio(); if(!ac) return;
  const delay = opt.delay || 0, freq = opt.freq || 1200, q = opt.q || 1, vol = opt.vol || 0.3, type = opt.type || 'lowpass';
  const t0 = ac.currentTime + delay;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate); const d = buf.getChannelData(0);
  for(let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = type; f.frequency.value = freq; f.Q.value = q;
  const gn = ac.createGain();
  gn.gain.setValueAtTime(0.0001, t0); gn.gain.linearRampToValueAtTime(vol, t0 + 0.003); gn.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(f); f.connect(gn); gn.connect(masterGain); src.start(t0);
}
const sfx = {
  tick(){ tone(2100, 0.022, { type: 'square', vol: 0.07 }); },
  modeClick(){ tone(1600, 0.025, { type: 'square', vol: 0.12 }); tone(1200, 0.03, { type: 'square', vol: 0.10, delay: 0.025 }); },
  shutter(){ noiseBurst(0.028, { vol: 0.55, freq: 3200, type: 'highpass' }); noiseBurst(0.055, { vol: 0.42, freq: 1400, delay: 0.018 }); tone(160, 0.07, { type: 'triangle', vol: 0.22, delay: 0.03, slide: -60 }); noiseBurst(0.05, { vol: 0.30, freq: 2200, delay: 0.085 }); },
  focusStart(){ if(settings.beep.v === 1) return; tone(2400, 0.02, { type: 'square', vol: 0.08 }); },
  focusOK(){ if(settings.beep.v === 1) return; tone(2050, 0.05, { type: 'sine', vol: 0.16 }); tone(2050, 0.05, { type: 'sine', vol: 0.16, delay: 0.075 }); },
  ok(){ if(settings.beep.v === 1) return; tone(1320, 0.045, { type: 'triangle', vol: 0.14 }); },
  deny(){ tone(150, 0.10, { type: 'square', vol: 0.16 }); tone(128, 0.12, { type: 'square', vol: 0.16, delay: 0.12 }); },
  blip(on){ tone(on ? 660 : 360, 0.06, { type: 'triangle', vol: 0.16 }); if(on) tone(880, 0.05, { type: 'triangle', vol: 0.12, delay: 0.05 }); },
  powerOn(){ tone(440, 0.09, { type: 'triangle', vol: 0.20 }); tone(660, 0.12, { type: 'triangle', vol: 0.20, delay: 0.09 }); },
  powerOff(){ tone(520, 0.09, { type: 'triangle', vol: 0.16 }); tone(330, 0.13, { type: 'triangle', vol: 0.16, delay: 0.09 }); },
  lensOff(){ noiseBurst(0.06, { vol: 0.30, freq: 2600, type: 'bandpass', q: 2 }); tone(190, 0.09, { type: 'triangle', vol: 0.22, delay: 0.04, slide: -70 }); },
  lensOn(){ noiseBurst(0.05, { vol: 0.30, freq: 1800, type: 'bandpass', q: 1.6 }); tone(150, 0.10, { type: 'triangle', vol: 0.28, delay: 0.06, slide: -40 }); },
  zoom(){ noiseBurst(0.05, { vol: 0.10, freq: 900, type: 'bandpass', q: 1.2 }); },
  menuOpen(){ tone(980, 0.05, { type: 'triangle', vol: 0.14 }); },
  trash(){ noiseBurst(0.10, { vol: 0.22, freq: 1200, type: 'bandpass', q: 1.4 }); tone(240, 0.08, { type: 'triangle', vol: 0.14, delay: 0.05, slide: -70 }); }
};

/* ---------------- GL 初始化 ---------------- */
const progMain = makeProg(gl, VS_MAIN, FS_MAIN_A, 'main', fail);
const U = {};
['uModel','uView','uProj','uNrm','uCam','uMat','uHover','uTime','uPower','uScreen','uDecal'].forEach(n => U[n] = gl.getUniformLocation(progMain, n));
const progBg = makeProg(gl, VS_BG, FS_BG, 'bg', fail);
const UB = {};
['uCam','uRight','uUp','uFwd','uRes','uTan','uAspect','uLensLen'].forEach(n => UB[n] = gl.getUniformLocation(progBg, n));
const emptyVAO = gl.createVertexArray();

/* 实时取景离屏 GL（768×512） */
const lvW = 768, lvH = 512;
const lvCanvas = document.createElement('canvas'); lvCanvas.width = lvW; lvCanvas.height = lvH;
const lvGL = lvCanvas.getContext('webgl2', { antialias: false, alpha: false, depth: false, preserveDrawingBuffer: true });
let progLV = null, ULV = {}, lvVAO = null;
if(lvGL){
  progLV = makeProg(lvGL, VS_LV, FS_LV, 'lv', fail);
  ['uRes','uScene','uLook','uGain','uBlur','uNoise','uZoom','uFlash','uDro','uSeed','uTint'].forEach(n => ULV[n] = lvGL.getUniformLocation(progLV, n));
  lvVAO = lvGL.createVertexArray();
}
const uiCanvas = document.createElement('canvas'); uiCanvas.width = 880; uiCanvas.height = 586;
const uiCtx = uiCanvas.getContext('2d');
const bigCanvas = document.getElementById('bigCanvas'), bigCtx = bigCanvas.getContext('2d');
const evfCanvas = document.getElementById('evfCanvas'), evfCtx = evfCanvas.getContext('2d');
const flashEl = document.getElementById('flash');
const toastEl = document.getElementById('toast');

/* 后屏纹理 */
const screenTex = gl.createTexture();
gl.bindTexture(gl.TEXTURE_2D, screenTex);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
function uploadScreen(){
  gl.bindTexture(gl.TEXTURE_2D, screenTex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, uiCanvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
}

/* 建模（需要 gl） */
buildModel(gl);

/* ---------------- 小工具 ---------------- */
let toastTimer = 0;
function toast(msg){
  toastEl.textContent = msg; toastEl.classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('show'), 1900);
}
const pad2 = n => String(n).padStart(2, '0');
function fmtEvStr(v){ if(Math.abs(v) < 0.05) v = 0; const s = v > 0 ? '+' : (v < 0 ? '−' : '±'); return s + Math.abs(v).toFixed(1); }
function fmtShutter(t){
  if(t >= 1) return (Math.abs(t - Math.round(t)) < 1e-6 ? String(Math.round(t)) : t.toFixed(1)) + '″';
  return '1/' + Math.round(1 / t);
}
function snapShutter(t){
  let best = SHUTTERS[0], bd = 1e9;
  for(const s of SHUTTERS){
    if(s >= 1 && t < 1) continue;
    if(s < 1 && t >= 1) continue;
    const d = Math.abs(Math.log(s / t));
    if(d < bd){ bd = d; best = s; }
  }
  return best;
}
function availAps(){
  const L = LENSES[state.lens]; if(!L) return [22];
  const minA = L.apAt(state.focal);
  return APERTURES.filter(a => a >= minA - 1e-6 && a <= L.apMax + 1e-6);
}
function isoIdx(){ return ISOS.indexOf(state.iso); }
function shIdx(){ return SHUTTERS.indexOf(state.shutter); }

/* ---------------- 曝光模型 ---------------- */
function computeExposure(){
  const L = LENSES[state.lens];
  const iso = state.iso, ev = state.ev, Es = SCENES[state.scene].ev100;
  const base = { mode: state.mode, iso, ev, focal: state.focal, scene: state.scene };
  if(!L) return Object.assign(base, { N: 0, t: 0, over: 0, gain: 1, blur: 0, shLab: '--', apLab: '--', ok: false });
  const aps = availAps();
  let N = aps.reduce((b, a) => Math.abs(a - state.aperture) < Math.abs(b - state.aperture) ? a : b, aps[0]);
  let t = state.shutter;
  const targetLog = Es - ev + Math.log2(iso / 100);
  if(state.mode === 'P'){
    N = aps.includes(4) ? 4 : aps[0];
    t = N * N / Math.pow(2, targetLog);
    while(t < 1 / 8000 && N < aps[aps.length - 1]){ N = aps[Math.min(aps.length - 1, aps.indexOf(N) + 1)]; t = N * N / Math.pow(2, targetLog); }
    while(t > 30 && N > aps[0]){ N = aps[Math.max(0, aps.indexOf(N) - 1)]; t = N * N / Math.pow(2, targetLog); }
    t = clamp(t, 1 / 8000, 30);
    t = snapShutter(t);
  } else if(state.mode === 'A'){
    t = snapShutter(clamp(N * N / Math.pow(2, targetLog), 1 / 8000, 30));
  } else if(state.mode === 'S'){
    const Nraw = Math.sqrt(t * Math.pow(2, targetLog));
    N = aps.reduce((b, a) => Math.abs(Math.log(a / Nraw)) < Math.abs(Math.log(b / Nraw)) ? a : b, aps[0]);
  }
  const over = Math.log2(N * N / t) - targetLog;
  const blur = clamp((1 / N - 0.045) * 2.4 * Math.pow(state.focal / 50, 1.4), 0, 1);
  state.aperture = N; state.shutter = t;
  return Object.assign(base, { N, t, over, gain: Math.pow(2, clamp(over, -8, 8)), blur, shLab: fmtShutter(t), apLab: 'F' + N.toFixed(1), ok: true });
}

/* ---------------- 动作 ---------------- */
function togglePower(){
  state.power = !state.power;
  if(!state.power){ state.vf = false; state.big = false; state.view = 'live'; state.driving = 0; state.pendingShot = false; sfx.powerOff(); }
  else sfx.powerOn();
  anim.pwr = state.power ? 0 : -0.55;
  toast(state.power ? '电源 ON · α7 IV 已开机' : '电源 OFF');
  forceUI = true;
}
function cycleMode(d){
  if(!state.power){ sfx.deny(); return; }
  const i = (MODES.indexOf(state.mode) + d + 4) % 4;
  state.mode = MODES[i];
  anim.mode = (135 + i * 45) * DEG;
  sfx.modeClick();
  const desc = { P: '程序自动', A: '光圈优先', S: '快门优先', M: '手动曝光' }[state.mode];
  toast('曝光模式  ' + state.mode + ' · ' + desc);
  forceUI = true;
}
function evStep(d){
  if(!state.power){ sfx.deny(); return; }
  const nv = clamp(Math.round((state.ev + d * 0.3) * 10) / 10, -3, 3);
  if(nv === state.ev) return;
  state.ev = nv;
  anim.evd = -state.ev * 0.45;
  if(settings.beep.v === 0) sfx.tick();
  toast('曝光补偿  ' + fmtEvStr(state.ev) + ' EV');
  forceUI = true;
}
function stepAperture(d){
  if(!state.power){ sfx.deny(); return; }
  if(state.lens === null){ sfx.deny(); toast('未安装镜头'); return; }
  if(state.mode !== 'A' && state.mode !== 'M'){ sfx.deny(); toast('光圈由相机自动设定 · 切到 A（光圈优先）或 M（手动）可手动调整'); return; }
  const aps = availAps();
  const cur = aps.reduce((b, a) => Math.abs(a - state.aperture) < Math.abs(b - state.aperture) ? a : b, aps[0]);
  const i = clamp(aps.indexOf(cur) + d, 0, aps.length - 1);
  if(aps[i] === cur){ sfx.tick(); return; }
  state.aperture = aps[i];
  sfx.tick();
  toast('光圈  F' + aps[i].toFixed(1) + (aps[i] === aps[0] ? '（最大光圈）' : ''));
  forceUI = true;
}
function stepShutter(d){
  if(!state.power){ sfx.deny(); return; }
  if(state.mode !== 'S' && state.mode !== 'M'){ sfx.deny(); toast('快门速度由相机自动设定 · 切到 S（快门优先）或 M（手动）可手动调整'); return; }
  const i = clamp(shIdx() + d, 0, SHUTTERS.length - 1);
  if(SHUTTERS[i] === state.shutter){ sfx.tick(); return; }
  state.shutter = SHUTTERS[i];
  sfx.tick();
  toast('快门速度  ' + fmtShutter(state.shutter));
  forceUI = true;
}
function stepISO(d){
  if(!state.power){ sfx.deny(); return; }
  const i = clamp(isoIdx() + d, 0, ISOS.length - 1);
  if(ISOS[i] === state.iso){ sfx.tick(); return; }
  state.iso = ISOS[i];
  sfx.tick();
  toast('ISO  ' + state.iso + (state.iso >= 6400 ? ' · 高感噪点增加' : ''));
  forceUI = true;
}
function dialStep(which, d){
  if(!state.power){ sfx.deny(); return; }
  if(state.view === 'play'){ playStep(d); return; }
  if(state.view === 'menu'){ menuMove(which === 'front' ? -1 : 1); sfx.tick(); return; }
  if(state.view === 'fn'){ fnMove(d); return; }
  if(which === 'rear'){
    if(state.mode === 'S' || state.mode === 'M') stepShutter(d);
    else if(state.mode === 'A') stepAperture(d);
    else { sfx.tick(); toast('P 程序自动 · 快门与光圈由相机设定（按 M 切换模式）'); }
  } else {
    if(state.mode === 'A' || state.mode === 'M') stepAperture(d);
    else { sfx.tick(); toast('前拨轮 · 当前 ' + state.mode + ' 模式由相机自动设定'); }
  }
}
function zoomStep(){
  if(!state.power){ sfx.deny(); return; }
  if(state.lens === null){ sfx.deny(); return; }
  const L = LENSES[state.lens];
  if(!L.zoom){ sfx.tick(); toast(L.name + ' · 定焦镜头'); return; }
  const list = [24, 28, 35, 50, 70].filter(f => f >= L.fMin && f <= L.fMax);
  let i = list.indexOf(state.focal); if(i < 0) i = 0;
  state.focal = list[(i + 1) % list.length];
  const aps = availAps();
  if(state.aperture < aps[0]) state.aperture = aps[0];
  sfx.zoom();
  toast('焦距  ' + state.focal + 'mm');
  forceUI = true;
}
function toggleLensMount(){
  if(!state.power){ sfx.deny(); return; }
  if(state.lens !== null){
    state.lens = null; sfx.lensOff(); toast('镜头已拆下 · 露出 35mm 全画幅传感器 · 请选择镜头安装');
  } else attachLens(0);
  forceUI = true;
}
function attachLens(i){
  const L = LENSES[i]; if(!L) return;
  state.lens = i;
  state.focal = L.zoom ? (i === 2 ? 35 : 28) : L.fMin;
  const aps = availAps();
  state.aperture = clamp(state.aperture, aps[0], aps[aps.length - 1]);
  sfx.lensOn(); toast('已安装  ' + L.name);
  forceUI = true;
}
function toggleCardDoor(){
  if(!state.power){ sfx.deny(); return; }
  state.doorTgt = state.doorTgt ? 0 : 1;
  if(state.doorTgt){ sfx.tick(); toast('卡槽门开启 · 双 SD 卡槽（卡槽 1 使用中 · 64GB）'); }
  else { sfx.lensOff(); toast('卡槽门关闭'); }
  forceUI = true;
}
function cycleDisp(){
  if(!state.power){ sfx.deny(); return; }
  state.disp = (state.disp + 1) % 3;
  sfx.tick();
  toast(['显示信息：完整', '显示信息：简洁', '显示信息：关闭'][state.disp]);
  forceUI = true;
}
function cycleAfArea(){
  if(!state.power){ sfx.deny(); return; }
  settings.afArea.v = (settings.afArea.v + 1) % settings.afArea.vals.length;
  sfx.tick(); toast('对焦区域  ' + settings.afArea.vals[settings.afArea.v]);
  forceUI = true;
}
function setAF(x, y){
  state.af.x = clamp(x, 0.07, 0.93); state.af.y = clamp(y, 0.08, 0.86);
  state.afLock = false;
  if(settings.afMode.v === 1){ state.afPending = 0.22; sfx.focusStart(); }
  else sfx.tick();
  forceUI = true;
}
function cycleAfPoint(){
  if(!state.power){ sfx.deny(); return; }
  const pts = [[0.5,0.46],[0.32,0.46],[0.68,0.46],[0.5,0.28],[0.5,0.64],[0.32,0.28],[0.68,0.28],[0.32,0.64],[0.68,0.64]];
  state.afIdx = (state.afIdx + 1) % pts.length;
  const p = pts[state.afIdx]; setAF(p[0], p[1]); sfx.tick(); toast('对焦点  ' + ['中央','左','右','上','下','左上','右上','左下','右下'][state.afIdx]);
}
function focusNow(manualBtn){
  if(!state.power){ sfx.deny(); return; }
  if(state.lens === null){ sfx.deny(); toast('未安装镜头'); return; }
  if(settings.afMode.v === 2){ state.pendingShot = false; sfx.tick(); toast('MF 手动对焦 · 手动调整对焦'); return; }
  state.afLock = false; state.afPending = 0.18; sfx.focusStart();
  if(manualBtn) toast('AF-ON · 正在对焦…');
}

/* ---------------- 拍摄 ---------------- */
function noiseOf(e){ return 0.016 * Math.pow(e.iso / 100, 0.5) * clamp(Math.pow(e.gain, 0.55), 0.5, 3.0); }
function renderLV(e){
  if(!lvGL) return;
  lvGL.viewport(0, 0, lvW, lvH);
  lvGL.disable(lvGL.DEPTH_TEST); lvGL.disable(lvGL.BLEND);
  lvGL.useProgram(progLV);
  lvGL.uniform2f(ULV.uRes, lvW, lvH);
  lvGL.uniform1i(ULV.uScene, state.scene);
  lvGL.uniform1i(ULV.uLook, settings.creative.v);
  lvGL.uniform1f(ULV.uGain, clamp(e.gain, 0.0005, 70));
  lvGL.uniform1f(ULV.uBlur, e.blur);
  lvGL.uniform1f(ULV.uNoise, noiseOf(e));
  lvGL.uniform1f(ULV.uZoom, clamp(50 / e.focal, 0.5, 2.4));
  lvGL.uniform1f(ULV.uFlash, settings.flashMode.v === 2 ? 1 : (settings.flashMode.v === 1 ? 0.5 : 0));
  lvGL.uniform1f(ULV.uDro, [0, 0.35, 0.55, 0.75, 1.0][settings.dro.v]);
  lvGL.uniform1f(ULV.uSeed, 7.3);
  const tn = WB_TINT[settings.wb.v];
  lvGL.uniform3f(ULV.uTint, tn[0], tn[1], tn[2]);
  lvGL.bindVertexArray(lvVAO);
  lvGL.drawArrays(lvGL.TRIANGLES, 0, 3);
}
function nowStr(){
  const d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes()) + ':' + pad2(d.getSeconds());
}
function shootOne(fromBurst){
  if(state.remaining <= 0){ sfx.deny(); toast('存储卡已满 · 在菜单中格式化存储卡'); return; }
  const e = exp || computeExposure();
  anim.press = 1;
  renderLV(e);
  const c = document.createElement('canvas'); c.width = lvW; c.height = lvH;
  c.getContext('2d').drawImage(lvCanvas, 0, 0);
  const q = settings.quality.vals[settings.quality.v];
  const ph = {
    id: state.nextNo, no: state.nextNo, canvas: c, shLab: e.shLab, apLab: e.apLab, iso: e.iso, focal: e.focal,
    quality: q, sceneName: SCENES[state.scene].name,
    info: q + ' · ' + settings.imgSize.vals[settings.imgSize.v] + ' · ' + settings.aspect.vals[settings.aspect.v] + ' · ' + settings.creative.vals[settings.creative.v] + ' · ' + nowStr()
  };
  state.nextNo++; state.remaining = Math.max(0, state.remaining - (q === 'RAW+JPEG' ? 2 : 1));
  state.photos.push(ph); if(state.photos.length > 60) state.photos.shift();
  state.playIdx = state.photos.length - 1;
  state.battery = Math.max(1, state.battery - 1);
  sfx.shutter();
  flashEl.style.transition = 'none'; flashEl.style.opacity = '0.55';
  requestAnimationFrame(() => { flashEl.style.transition = 'opacity .22s ease-out'; flashEl.style.opacity = '0'; });
  if(!fromBurst) toast('● 已拍摄  ' + e.shLab + ' · ' + e.apLab + ' · ISO ' + e.iso);
  forceUI = true;
}
function fire(){
  if(!state.power){ sfx.deny(); return; }
  if(state.lens === null){ sfx.deny(); toast('未安装镜头 · 无法拍摄'); return; }
  if(state.remaining <= 0){ sfx.deny(); toast('存储卡已满 · 菜单 → 格式化存储卡'); return; }
  if(state.afPending > 0){ state.pendingShot = true; return; }
  if(settings.afMode.v !== 2 && !state.afLock){ state.pendingShot = true; focusNow(); return; }
  beginShoot();
}
function beginShoot(){
  if(settings.drive.v === 1){
    if(state.driving <= 0){ state.driving = 3; state.burstT = 0; }
  } else shootOne(false);
}

/* ---------------- 回放 / 删除 ---------------- */
function togglePlay(){
  if(!state.power){ sfx.deny(); return; }
  if(state.view === 'play'){ state.view = 'live'; sfx.tick(); }
  else { state.view = 'play'; state.playIdx = Math.max(0, state.photos.length - 1); sfx.blip(true); }
  forceUI = true;
}
function playStep(d){
  if(state.view !== 'play' || !state.photos.length) return;
  const ni = clamp(state.playIdx + d, 0, state.photos.length - 1);
  if(ni === state.playIdx){ sfx.tick(); return; }
  state.playIdx = ni; sfx.tick(); forceUI = true;
}
function deleteAction(){
  if(!state.power){ sfx.deny(); return; }
  if(state.view !== 'play' || !state.photos.length){ sfx.deny(); toast('回放模式下（B）可删除当前显示的照片'); return; }
  state.photos.splice(state.playIdx, 1);
  if(state.playIdx >= state.photos.length) state.playIdx = Math.max(0, state.photos.length - 1);
  sfx.trash(); toast('已删除影像');
  forceUI = true;
}

/* ---------------- 菜单 / Fn ---------------- */
function toggleMenu(){
  if(!state.power){ sfx.deny(); return; }
  if(state.view === 'menu'){ state.view = 'live'; sfx.tick(); }
  else { state.view = 'menu'; state.menu.item = Math.min(state.menu.item, MENU_TABS[state.menu.tab].items.length - 1); sfx.menuOpen(); }
  forceUI = true;
}
function toggleFn(){
  if(!state.power){ sfx.deny(); return; }
  if(state.view === 'fn'){ state.view = 'live'; sfx.tick(); }
  else if(state.view === 'live'){ state.view = 'fn'; state.fn.idx = 0; sfx.menuOpen(); }
  forceUI = true;
}
function menuGoTab(i){ state.menu.tab = i; state.menu.item = 0; sfx.tick(); forceUI = true; }
function menuMove(d){
  const items = MENU_TABS[state.menu.tab].items;
  state.menu.item = clamp(state.menu.item + d, 0, items.length - 1);
  forceUI = true;
}
function fnMove(d){
  state.fn.idx = clamp(state.fn.idx + d, 0, FN_ITEMS.length - 1);
  sfx.tick(); forceUI = true;
}
function fnClick(i){
  if(state.fn.idx === i) applySettingCycle(FN_ITEMS[i]);
  else { state.fn.idx = i; sfx.tick(); forceUI = true; }
}
function menuClickRow(i){
  if(state.menu.item === i) menuEnter();
  else { state.menu.item = i; sfx.tick(); forceUI = true; }
}
function menuEnter(){
  if(state.view === 'menu'){
    const k = MENU_TABS[state.menu.tab].items[state.menu.item];
    applySettingCycle(k);
  } else if(state.view === 'fn') applySettingCycle(FN_ITEMS[state.fn.idx]);
}
function menuEnterOrToggle(){
  if(state.view === 'menu' || state.view === 'fn') menuEnter();
  else if(state.view === 'play') togglePlay();
  else toggleMenu();
}
function cycleSetting(k){ applySettingCycle(k); }
function applySettingCycle(k){
  const st = settings[k]; if(!st) return;
  if(st.ro){ sfx.deny(); toast(st.label + ' · ' + st.vals[0] + '（只读）'); return; }
  if(st.act){
    st.v = (st.v + 1) % 2;
    if(st.v === 0){ runSettingAction(k); st.v = 1; }
    else { sfx.tick(); forceUI = true; }
    return;
  }
  st.v = (st.v + 1) % st.vals.length;
  sfx.ok(); toast(st.label + '  ' + st.vals[st.v]);
  forceUI = true;
}
function runSettingAction(k){
  if(k === 'playAction'){ if(state.view === 'menu'){ state.view = 'play'; state.playIdx = Math.max(0, state.photos.length - 1); } else togglePlay(); sfx.blip(true); }
  else if(k === 'delAction'){
    if(state.photos.length){ state.photos.splice(state.view === 'play' ? clamp(state.playIdx, 0, state.photos.length - 1) : state.photos.length - 1, 1); if(state.playIdx >= state.photos.length) state.playIdx = Math.max(0, state.photos.length - 1); sfx.trash(); toast('已删除 1 张影像'); }
    else { sfx.deny(); toast('没有可删除的影像'); }
  }
  else if(k === 'format'){
    state.photos = []; state.nextNo = 1; state.playIdx = 0;
    state.remaining = settings.quality.v === 0 ? 2480 : (settings.quality.v === 2 ? 1240 : 4960);
    sfx.ok(); toast('存储卡已格式化 · 64GB SDXC · 可拍 ' + state.remaining + ' 张');
  }
  else if(k === 'reset'){
    state.mode = 'P'; state.aperture = 4; state.shutter = 1 / 125; state.iso = 100; state.ev = 0; anim.mode = 135 * DEG; anim.evd = 0;
    Object.values(settings).forEach((s, i) => { if(!s.act && !s.ro && s !== settings.format) s.v = 0; });
    settings.reset.v = 1; sfx.ok(); toast('已重置设置 · 恢复出厂默认');
  }
  forceUI = true;
}

/* ---------------- 屏幕放大 / EVF / 场景 / 声音 ---------------- */
function toggleBig(){
  if(!state.power){ sfx.deny(); return; }
  state.big = !state.big; if(state.big) state.vf = false;
  sfx.blip(state.big);
  toast(state.big ? '后屏放大 · 可直接点击对焦点 / 菜单项' : '收起后屏');
  forceUI = true;
}
function openBig(){ if(!state.power){ sfx.deny(); return; } if(!state.big){ state.big = true; sfx.blip(true); toast('后屏放大 · 点击画面选择对焦点'); forceUI = true; } }
function toggleEVF(){
  if(!state.power){ sfx.deny(); return; }
  state.vf = !state.vf; if(state.vf){ state.big = false; if(state.view === 'play') state.view = 'live'; }
  sfx.blip(state.vf);
  toast(state.vf ? 'EVF 取景器 · 0.78× 368 万点 OLED · Space / 点击画面拍摄' : '退出取景器');
  forceUI = true;
}
function cycleScene(){
  state.scene = (state.scene + 1) % SCENES.length;
  sfx.tick();
  toast('试拍场景  ' + SCENES[state.scene].name + '  ·  场景亮度 EV' + SCENES[state.scene].ev100.toFixed(1) + '（ISO100）');
  forceUI = true;
}
function toggleMute(){
  state.muted = !state.muted; toast(state.muted ? '声音已关' : '声音已开');
}

/* ---------------- 相机轨道 ---------------- */
const FOV = 32 * DEG;
const cam = { target: [0, 37, 24], eye: [0, 150, 500], view: m4id(), proj: m4id(), fwd: [0, 0, -1], right: [1, 0, 0], up: [0, 1, 0], aspect: 1, w: 1, h: 1, tanHalf: Math.tan(FOV / 2) };
function resetView(){ state.taz = CAM_DEF.az; state.tel = CAM_DEF.el; state.tdist = CAM_DEF.dist; }
function setView(n){
  if(n === 1){ state.taz = 0.0; state.tel = 0.08; state.tdist = 400; }
  else if(n === 2){ state.taz = Math.PI / 2; state.tel = 0.08; state.tdist = 400; }
  else if(n === 3){ state.taz = Math.PI; state.tel = 0.10; state.tdist = 390; }
  else { state.taz = 0.0; state.tel = 1.30; state.tdist = 470; }
  sfx.tick(); toast('视角 ' + n + ' · ' + ['', '正面', '左侧', '背面', '俯视'][n]);
}

/* ---------------- 拾取 ---------------- */
function getPicks(){
  const list = [];
  for(const p of parts){
    if(!p.pick) continue;
    if(p.pick.cond && !p.pick.cond()) continue;
    if(p.cond && !p.cond()) continue;
    const m = (typeof p.model === 'function') ? p.model() : p.model;
    const c = m4point(m, p.pick.c[0], p.pick.c[1], p.pick.c[2]);
    list.push({ name: p.name, c, r: p.pick.r, inner: p.pick.inner, prio: p.pick.prio, act: p.pick.act });
  }
  return list;
}
function projectNdc(x, y, z){
  const V = cam.view, P = cam.proj;
  const tx = V[0] * x + V[4] * y + V[8] * z + V[12];
  const ty = V[1] * x + V[5] * y + V[9] * z + V[13];
  const tz = V[2] * x + V[6] * y + V[10] * z + V[14];
  const cx = P[0] * tx + P[4] * ty + P[8] * tz + P[12];
  const cy = P[1] * tx + P[5] * ty + P[9] * tz + P[13];
  const cw = P[3] * tx + P[7] * ty + P[11] * tz + P[15];
  return [cx / cw, cy / cw];
}
function pickAt(clientX, clientY){
  const rct = canvas.getBoundingClientRect();
  const nx = ((clientX - rct.left) / rct.width) * 2 - 1;
  const ny = -(((clientY - rct.top) / rct.height) * 2 - 1);
  const dir = v3norm(v3add(cam.fwd, v3add(v3scale(cam.right, nx * cam.tanHalf * cam.aspect), v3scale(cam.up, ny * cam.tanHalf))));
  let best = null, bs = 1e9;
  for(const pk of getPicks()){
    const oc = v3sub(pk.c, cam.eye);
    const tca = v3dot(oc, dir);
    if(tca <= 0) continue;
    const d2 = v3dot(oc, oc) - tca * tca;
    const r2 = pk.r * pk.r;
    if(d2 > r2) continue;
    /* 命中多个球体时：按“点击点投影中心距离 / 该球投影半径”打分，取最小者 */
    const nd = projectNdc(pk.c[0], pk.c[1], pk.c[2]);
    const radN = pk.r / (tca * cam.tanHalf);
    const dxn = (nx - nd[0]) / cam.aspect, dyn = (ny - nd[1]);
    let score = Math.sqrt(dxn * dxn + dyn * dyn) / Math.max(1e-4, radN);
    /* 空心环（如电源环）：中心区域不响应，避免抢走同轴快门键的点击 */
    if(pk.inner && score < pk.inner) continue;
    /* 优先级修正：同轴紧邻部件中，更“关键”的部件优先命中 */
    if(pk.prio) score *= (1 - 0.22 * pk.prio);
    if(score < bs){ bs = score; best = pk; }
  }
  return best;
}

/* ---------------- 指针交互 ---------------- */
const pointers = new Map();
let drag = null;
function pinchDist(){ const a = [...pointers.values()]; if(a.length < 2) return 0; return Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); }
canvas.addEventListener('pointerdown', e => {
  try { canvas.setPointerCapture(e.pointerId); } catch(_){}
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if(pointers.size === 1){
    drag = { x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, moved: false, mode: 'orbit', lastSteps: 0 };
    canvas.classList.add('grabbing');
  } else if(pointers.size === 2){
    drag = { mode: 'pinch', d0: pinchDist() || 1, dist0: state.tdist };
  }
});
canvas.addEventListener('pointermove', e => {
  if(pointers.has(e.pointerId)) pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if(drag){
    if(drag.mode === 'orbit'){
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if(Math.abs(e.clientX - drag.x0) + Math.abs(e.clientY - drag.y0) > 5) drag.moved = true;
      if(drag.moved){
        state.taz -= dx * 0.0062;
        state.tel = clamp(state.tel + dy * 0.0052, 0.03, 1.42);
      }
      drag.x = e.clientX; drag.y = e.clientY;
    } else if(drag.mode === 'pinch' && pointers.size >= 2){
      const d = pinchDist() || 1;
      state.tdist = clamp(drag.dist0 * drag.d0 / d, 300, 900);
    }
  } else {
    const pk = pickAt(e.clientX, e.clientY);
    state.hover = pk ? pk.name : null;
    canvas.classList.toggle('pointing', !!pk);
  }
});
function endPointer(e){
  const had = pointers.has(e.pointerId);
  pointers.delete(e.pointerId);
  if(!had) return;
  if(pointers.size === 0){
    canvas.classList.remove('grabbing');
    const d = drag; drag = null;
    if(d && d.mode === 'orbit' && !d.moved){
      const pk = pickAt(e.clientX, e.clientY);
      if(pk && pk.act) pk.act();
    }
  } else if(pointers.size === 1){
    const p = [...pointers.values()][0];
    drag = { x: p.x, y: p.y, x0: p.x, y0: p.y, moved: true, mode: 'orbit', lastSteps: 0 };
  }
}
canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);
canvas.addEventListener('wheel', e => {
  e.preventDefault();
  state.tdist = clamp(state.tdist * Math.exp(e.deltaY * 0.0011), 300, 900);
}, { passive: false });
canvas.addEventListener('contextmenu', e => e.preventDefault());
canvas.addEventListener('dblclick', () => resetView());

/* 后屏放大：点击命中 */
bigCanvas.addEventListener('pointerdown', e => {
  const r = bigCanvas.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width * 880, y = (e.clientY - r.top) / r.height * 586;
  if(settings.touch.v === 1 && state.view !== 'menu' && state.view !== 'play'){ /* 触屏关闭时仅禁止选 AF 点，不拦菜单 */ uiHit(x, y); return; }
  const z = uiHit(x, y);
  if(z && z.data === 'af' && settings.touch.v === 0) setAF(x / 880, y / 586);
});
evfCanvas.addEventListener('pointerdown', () => fire());
document.querySelectorAll('#lensPick button').forEach(btn => btn.addEventListener('click', () => attachLens(+btn.getAttribute('data-lens'))));

/* 侧栏按钮 */
document.querySelectorAll('#bar button').forEach(btn => {
  btn.addEventListener('click', () => {
    const act = btn.getAttribute('data-act');
    if(act === 'fire') fire();
    else if(act === 'mode') cycleMode(1);
    else if(act === 'apdown') stepAperture(-1);
    else if(act === 'apup') stepAperture(1);
    else if(act === 'shdown') stepShutter(-1);
    else if(act === 'shup') stepShutter(1);
    else if(act === 'isodown') stepISO(-1);
    else if(act === 'isoup') stepISO(1);
    else if(act === 'evdown') evStep(-1);
    else if(act === 'evup') evStep(1);
    else if(act === 'menu') toggleMenu();
    else if(act === 'fn') toggleFn();
    else if(act === 'play') togglePlay();
    else if(act === 'vf') toggleEVF();
    else if(act === 'screen') toggleBig();
    else if(act === 'lens') toggleLensMount();
    else if(act === 'focus') focusNow(true);
    else if(act === 'scene') cycleScene();
    else if(act === 'power') togglePower();
    else if(act === 'door') toggleCardDoor();
    else if(act === 'sound') toggleMute();
    else if(act === 'reset') resetView();
    btn.blur();
  });
});

/* 键盘 */
window.addEventListener('keydown', e => {
  if(e.repeat) return;
  const k = e.code;
  const inMenu = state.view === 'menu', inFn = state.view === 'fn', inPlay = state.view === 'play';
  /* 菜单 / Fn 导航 */
  if(inMenu){
    if(k === 'ArrowUp'){ e.preventDefault(); menuMove(-1); sfx.tick(); return; }
    if(k === 'ArrowDown'){ e.preventDefault(); menuMove(1); sfx.tick(); return; }
    if(k === 'ArrowLeft'){ e.preventDefault(); menuGoTab((state.menu.tab + MENU_TABS.length - 1) % MENU_TABS.length); return; }
    if(k === 'ArrowRight'){ e.preventDefault(); menuGoTab((state.menu.tab + 1) % MENU_TABS.length); return; }
    if(k === 'Enter'){ e.preventDefault(); menuEnter(); return; }
    if(k === 'Escape' || k === 'KeyF'){ state.view = 'live'; sfx.tick(); forceUI = true; return; }
    return;
  }
  if(inFn){
    if(k === 'ArrowLeft'){ e.preventDefault(); state.fn.idx = (state.fn.idx + 5) % 6; sfx.tick(); forceUI = true; return; }
    if(k === 'ArrowRight'){ e.preventDefault(); state.fn.idx = (state.fn.idx + 1) % 6; sfx.tick(); forceUI = true; return; }
    if(k === 'ArrowUp'){ e.preventDefault(); if(state.fn.idx >= 3){ state.fn.idx -= 3; sfx.tick(); forceUI = true; } return; }
    if(k === 'ArrowDown'){ e.preventDefault(); if(state.fn.idx < 3){ state.fn.idx += 3; sfx.tick(); forceUI = true; } return; }
    if(k === 'Enter'){ e.preventDefault(); menuEnter(); return; }
    if(k === 'Escape' || k === 'KeyF'){ state.view = 'live'; sfx.tick(); forceUI = true; return; }
    return;
  }
  if(inPlay){
    if(k === 'ArrowLeft' || k === 'ArrowUp'){ e.preventDefault(); playStep(-1); return; }
    if(k === 'ArrowRight' || k === 'ArrowDown'){ e.preventDefault(); playStep(1); return; }
    if(k === 'Delete' || k === 'Backspace'){ e.preventDefault(); deleteAction(); return; }
    if(k === 'Escape' || k === 'KeyB' || k === 'Enter'){ state.view = 'live'; sfx.tick(); forceUI = true; return; }
    return;
  }
  switch(k){
    case 'Space': e.preventDefault(); fire(); break;
    case 'Enter': e.preventDefault(); if(state.big && state.view === 'live') toggleMenu(); else toggleMenu(); break;
    case 'Escape':
      if(state.view !== 'live'){ state.view = 'live'; forceUI = true; }
      else if(state.big){ state.big = false; forceUI = true; }
      else if(state.vf){ state.vf = false; forceUI = true; }
      else if(state.lens !== null && state.doorTgt){}
      break;
    case 'ArrowLeft':
      e.preventDefault();
      if(state.big && state.view === 'live') setAF(state.af.x - 0.06, state.af.y);
      else evStep(-1);
      break;
    case 'ArrowRight':
      e.preventDefault();
      if(state.big && state.view === 'live') setAF(state.af.x + 0.06, state.af.y);
      else evStep(1);
      break;
    case 'ArrowUp':
      e.preventDefault();
      if(state.big && state.view === 'live') setAF(state.af.x, state.af.y - 0.05);
      break;
    case 'ArrowDown':
      e.preventDefault();
      if(state.big && state.view === 'live') setAF(state.af.x, state.af.y + 0.05);
      break;
    case 'KeyM': cycleMode(1); break;
    case 'BracketLeft': stepAperture(-1); break;
    case 'BracketRight': stepAperture(1); break;
    case 'Comma': stepShutter(-1); break;
    case 'Period': stepShutter(1); break;
    case 'Minus': stepISO(-1); break;
    case 'Equal': stepISO(1); break;
    case 'KeyB': togglePlay(); break;
    case 'KeyF': toggleFn(); break;
    case 'KeyV': toggleEVF(); break;
    case 'KeyS': toggleBig(); break;
    case 'KeyP': togglePower(); break;
    case 'KeyD': toggleCardDoor(); break;
    case 'KeyL': toggleLensMount(); break;
    case 'KeyC': focusNow(true); break;
    case 'KeyN': cycleScene(); break;
    case 'KeyK': toggleMute(); break;
    case 'KeyR': resetView(); break;
    case 'Digit1': setView(1); break;
    case 'Digit2': setView(2); break;
    case 'Digit3': setView(3); break;
    case 'Digit4': setView(4); break;
  }
});

/* ---------------- HUD ---------------- */
let hudCache = '';
function updateHud(){
  const e = exp || computeExposure();
  const key = [state.power, state.mode, e.shLab, e.apLab, e.iso, e.over.toFixed(1), state.remaining, state.battery, state.lens, state.big, state.vf, state.doorTgt, state.view, state.driving].join('|');
  if(key !== hudCache){
    hudCache = key;
    document.getElementById('st-mode').textContent = state.power ? state.mode : 'OFF';
    document.getElementById('st-shutter').textContent = state.power && state.lens !== null ? e.shLab : '--';
    document.getElementById('st-ap').textContent = state.power && state.lens !== null ? e.apLab : '--';
    document.getElementById('st-iso').textContent = 'ISO ' + e.iso;
    const sev = document.getElementById('st-ev');
    sev.textContent = '曝光 ' + fmtEvStr(state.power && state.lens !== null ? e.over : 0);
    sev.classList.toggle('warn', state.power && state.lens !== null && Math.abs(e.over) > 1.2);
    document.getElementById('st-remain').textContent = state.remaining;
    const sb = document.getElementById('st-batt');
    sb.textContent = '电量 ' + state.battery + '%'; sb.classList.toggle('warn', state.battery <= 15);
    document.getElementById('st-lens').textContent = state.lens !== null ? LENSES[state.lens].short : '无镜头';
    document.getElementById('bMode').textContent = state.mode;
    document.body.classList.toggle('big', state.big);
    document.body.classList.toggle('vf', state.vf);
    document.body.classList.toggle('detached', state.lens === null && state.power);
  }
}

/* ---------------- 更新 ---------------- */
function update(dt){
  const azDiff = Math.atan2(Math.sin(state.taz - state.az), Math.cos(state.taz - state.az));
  state.az += azDiff * Math.min(1, dt * 9);
  state.el += (state.tel - state.el) * Math.min(1, dt * 9);
  state.dist += (state.tdist - state.dist) * Math.min(1, dt * 8);
  anim.press *= Math.exp(-dt * 11); if(anim.press < 0.002) anim.press = 0;
  anim.door += ((state.doorTgt ? 1 : 0) - anim.door) * Math.min(1, dt * 7.5);
  if(Math.abs(anim.door - (state.doorTgt ? 1 : 0)) < 0.002) anim.door = state.doorTgt ? 1 : 0;
  /* AF 合焦计时 */
  if(state.afPending > 0){
    state.afPending -= dt;
    if(state.afPending <= 0){
      state.afPending = 0; state.afLock = true; sfx.focusOK(); forceUI = true;
      if(state.pendingShot){ state.pendingShot = false; beginShoot(); }
    }
  }
  /* 连拍 */
  if(state.driving > 0){
    state.burstT -= dt;
    if(state.burstT <= 0){
      state.burstT = 0.11;
      if(state.remaining > 0) shootOne(true);
      state.driving--;
      if(state.driving === 0) toast('连拍结束 · 3 张');
    }
  }
}

/* ---------------- 3D 渲染 ---------------- */
function drawOne(mesh, mat, model, hover){
  gl.uniformMatrix4fv(U.uModel, false, model);
  gl.uniformMatrix3fv(U.uNrm, false, m3of(model));
  gl.uniform1i(U.uMat, mat);
  gl.uniform1f(U.uHover, hover ? 1 : 0);
  gl.bindVertexArray(mesh.vao);
  gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
}
function render3D(){
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const cw = Math.max(1, Math.floor(canvas.clientWidth * dpr)), ch = Math.max(1, Math.floor(canvas.clientHeight * dpr));
  if(canvas.width !== cw || canvas.height !== ch){ canvas.width = cw; canvas.height = ch; }
  gl.viewport(0, 0, cw, ch);
  gl.clearColor(236 / 255, 234 / 255, 228 / 255, 1);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  const el = state.el, az = state.az, fitK = (cw / ch) < 1.05 ? Math.pow(1.05 / (cw / ch), 0.55) : 1;
  const dist = state.dist * fitK;
  const eye = [cam.target[0] + dist * Math.cos(el) * Math.sin(az), cam.target[1] + dist * Math.sin(el), cam.target[2] + dist * Math.cos(el) * Math.cos(az)];
  const view = m4lookAt(eye, cam.target, [0, 1, 0]);
  const proj = m4persp(FOV, cw / ch, 5, 4000);
  const fwd = v3norm(v3sub(cam.target, eye));
  const right = v3norm(v3cross(fwd, [0, 1, 0]));
  const up = v3cross(right, fwd);
  cam.eye = eye; cam.view = view; cam.proj = proj; cam.fwd = fwd; cam.right = right; cam.up = up;
  cam.aspect = cw / ch; cam.w = cw; cam.h = ch;

  /* 地面 */
  gl.disable(gl.DEPTH_TEST); gl.depthMask(false); gl.disable(gl.BLEND);
  gl.useProgram(progBg);
  gl.uniform3fv(UB.uCam, eye); gl.uniform3fv(UB.uRight, right); gl.uniform3fv(UB.uUp, up); gl.uniform3fv(UB.uFwd, fwd);
  gl.uniform2f(UB.uRes, cw, ch); gl.uniform1f(UB.uTan, cam.tanHalf); gl.uniform1f(UB.uAspect, cam.aspect);
  gl.uniform1f(UB.uLensLen, state.lens !== null ? LENSES[state.lens].len + 26 : 0);
  gl.bindVertexArray(emptyVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  /* 不透明 */
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
  gl.useProgram(progMain);
  gl.uniformMatrix4fv(U.uView, false, view); gl.uniformMatrix4fv(U.uProj, false, proj);
  gl.uniform3fv(U.uCam, eye); gl.uniform1f(U.uTime, state.time); gl.uniform1f(U.uPower, state.power ? 1 : 0);
  gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, screenTex); gl.uniform1i(U.uScreen, 1);
  gl.activeTexture(gl.TEXTURE0); gl.uniform1i(U.uDecal, 0);
  for(const p of parts){
    if(p.blend) continue;
    if(p.cond && !p.cond()) continue;
    const m = (typeof p.model === 'function') ? p.model() : p.model;
    drawOne(p.mesh, p.mat, m, state.hover === p.name);
  }
  /* 半透明：丝印 / 镜头文字环 */
  gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
  for(const p of parts){
    if(!p.blend) continue;
    if(p.cond && !p.cond()) continue;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, p.tex || screenTex);
    const m = (typeof p.model === 'function') ? p.model() : p.model;
    drawOne(p.mesh, p.mat, m, state.hover === p.name);
  }
  gl.depthMask(true); gl.disable(gl.BLEND);
  gl.bindVertexArray(null);
}

/* ---------------- UI 重绘 key ---------------- */
function uiKey(){
  const e = exp || computeExposure();
  let sv = ''; for(const k in settings) sv += settings[k].v;
  return [state.power, state.view, state.disp, state.mode, e.shLab, e.apLab, e.iso, e.ev, e.over.toFixed(1),
    state.af.x.toFixed(3), state.af.y.toFixed(3), state.afLock, state.menu.tab, state.menu.item, state.fn.idx,
    state.playIdx, state.photos.length, state.remaining, state.battery, state.driving, state.lens, state.ev, sv, state.scene].join('|');
}
let uiCache = '';

/* ---------------- 帧循环 ---------------- */
let lastT = 0, frames = 0;
function frame(now){
  if(!lastT) lastT = now;
  const dt = Math.min(0.05, Math.max(0.001, (now - lastT) / 1000));
  lastT = now;
  state.time += dt;
  update(dt);
  exp = computeExposure();
  if(state.power && state.lens !== null && (state.view === 'live' || state.view === 'fn')) renderLV(exp);
  const key = uiKey();
  if(key !== uiCache || forceUI){ uiCache = key; forceUI = false; paintUI(uiCtx, 880, 586); uploadScreen(); }
  if(state.big){ bigCtx.drawImage(uiCanvas, 0, 0); }
  if(state.vf){ paintEVF(evfCtx); }
  updateHud();
  render3D();
  frames++;
  if(frames === 2) window.__glReady = true;
  requestAnimationFrame(frame);
}

/* 启动 */
exp = computeExposure();
updateHud();
requestAnimationFrame(frame);
setTimeout(() => { toast('SONY α7 IV · 点击机身部件 / 按 Space 快门 · 按 S 放大后屏 · V 取景器'); }, 800);

/* 调试接口 */
window.__a7 = {
  state, anim, settings, cam, parts, LENSES, SCENES, MENU_TABS,
  get exp(){ return exp; }, computeExposure, renderLV, pickAt, getPicks,
  fire, beginShoot, shootOne, togglePower, cycleMode, evStep, stepAperture, stepShutter, stepISO, dialStep, zoomStep,
  toggleLensMount, attachLens, toggleCardDoor, toggleMenu, toggleFn, togglePlay, playStep, deleteAction,
  cycleDisp, cycleAfArea, cycleAfPoint, setAF, focusNow, toggleBig, openBig, toggleEVF, cycleScene, toggleMute,
  toggleCardDoor, menuGoTab, menuMove, menuEnter, menuClickRow, fnClick, fnMove, applySettingCycle, cycleSetting,
  resetView, setView, uiHit, resetSettings: () => runSettingAction('reset'),
  frames: () => frames
};
