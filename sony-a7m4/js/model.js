"use strict";
/* =====================================================================
   model.js — SONY α7 IV (ILCE-7M4) 程序化机体 + E 卡口镜头组 + 丝印贴图
   坐标：+z 朝前（镜头方向），-z 朝后（屏幕方向），+x 为正面视角右侧，y 向上，y≈0 落地
   ===================================================================== */
const MX = 8, MY = 42;                 // E 卡口中心
const MD = [-27, 76.8, -8];            // 模式拨盘
const ED = [-48, 76.8, -19];           // 曝光补偿拨盘
const SH = [-47, 76.2, 27];            // 快门 / 电源环
const parts = [];
const DECAL = {};
const lensGeoParts = [];               // 每支镜头一个数组

const LENSES = [
  { name: 'FE 28-70mm F3.5-5.6 OSS', short: '28-70', zoom: true, fMin: 28, fMax: 70, apAt: f => f <= 35 ? 3.5 : (f <= 50 ? 4.5 : 5.6), apMax: 22, len: 59, ring: 'FE 3.5-5.6/28-70 OSS' },
  { name: 'FE 50mm F1.8', short: '50/1.8', zoom: false, fMin: 50, fMax: 50, apAt: f => 1.8, apMax: 22, len: 51, ring: 'FE 1.8/50  ·  Ø49mm' },
  { name: 'FE 24-70mm F2.8 GM II', short: '24-70 GM', zoom: true, fMin: 24, fMax: 70, apAt: f => 2.8, apMax: 22, len: 95, ring: 'FE 2.8/24-70 GM II  ·  Ø82mm' }
];
LENSES.forEach((L, i) => { L.id = i; });
const APERTURES = [1.8, 2, 2.2, 2.5, 2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22];

/* ---------------- Canvas 2D 贴图 ---------------- */
function mkCanvas(w, h, fn){
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d');
  fn(x, w, h);
  return c;
}
function trackingText(ctx, str, x, y, size, weight, track, color, align){
  ctx.font = weight + ' ' + size + 'px "Helvetica Neue",Helvetica,Arial,sans-serif';
  ctx.fillStyle = color || '#fff';
  ctx.textBaseline = 'alphabetic';
  let total = 0; for(const ch of str) total += ctx.measureText(ch).width + track;
  total -= track;
  let px = x; if(align === 'center') px -= total / 2; else if(align === 'right') px -= total;
  ctx.textAlign = 'left';
  for(const ch of str){ ctx.fillText(ch, px, y); px += ctx.measureText(ch).width + track; }
  return total;
}
function circularText(ctx, cx, cy, radius, text, centerAngle, size, step, bottom){
  ctx.font = '700 ' + size + 'px "Helvetica Neue",Helvetica,Arial,sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const chars = [...text];
  if(bottom){
    /* 下弧文字：从左侧向右侧递减排布，字形朝上可读 */
    let b = centerAngle + step * (chars.length - 1) / 2;
    for(const ch of chars){
      ctx.save();
      ctx.translate(cx + Math.cos(b) * radius, cy + Math.sin(b) * radius);
      ctx.rotate(b - Math.PI / 2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
      b -= step;
    }
    return;
  }
  let a = centerAngle - step * (chars.length - 1) / 2;
  for(const ch of chars){
    ctx.save();
    ctx.translate(cx + Math.cos(a) * radius, cy + Math.sin(a) * radius);
    ctx.rotate(a + Math.PI / 2);
    ctx.fillText(ch, 0, 0);
    ctx.restore();
    a += step;
  }
}
function rr(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}

function makeDecals(gl){
  /* SONY（EVF 军舰部正面） */
  DECAL.sony = canvasTexture(gl, mkCanvas(512, 128, (x) => {
    x.fillStyle = '#F4F4F2'; trackingText(x, 'SONY', 256, 96, 92, 800, 10, '#F4F4F2', 'center');
  }));
  /* α7 徽标（正面右肩） */
  DECAL.alpha7 = canvasTexture(gl, mkCanvas(256, 256, (x) => {
    x.fillStyle = '#EFEFED';
    x.font = '700 150px Georgia,"Times New Roman",serif'; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
    x.fillText('α', 128, 140);
    x.strokeStyle = '#EFEFED'; x.lineWidth = 8; rr(x, 78, 168, 100, 70, 8); x.stroke();
    x.font = '800 58px "Helvetica Neue",Arial,sans-serif'; x.textBaseline = 'middle';
    x.fillText('7', 128, 205);
  }));
  /* E-mount */
  DECAL.emount = canvasTexture(gl, mkCanvas(256, 64, (x) => {
    trackingText(x, 'E-mount', 128, 46, 40, 600, 2, 'rgba(40,42,46,0.9)', 'center');
  }));
  /* OFF / ON */
  DECAL.onoff = canvasTexture(gl, mkCanvas(256, 128, (x) => {
    x.font = '700 42px "Helvetica Neue",Arial,sans-serif'; x.fillStyle = '#EDEDEA'; x.textBaseline = 'middle';
    x.fillText('OFF', 10, 34); x.fillText('ON', 10, 92);
  }));
  /* 背面按键丝印（131×74mm → 1310×740px） */
  DECAL.back = canvasTexture(gl, mkCanvas(1310, 740, (x) => {
    const X = wx => (65.5 - wx) * 10, Y = wy => (76 - wy) * 10;
    const lab = (s, wx, wy, size, align) => {
      x.font = '700 ' + size + 'px "Helvetica Neue",Arial,sans-serif'; x.fillStyle = 'rgba(236,236,232,0.92)';
      x.textAlign = align || 'center'; x.textBaseline = 'middle';
      x.fillText(s, X(wx), Y(wy));
    };
    lab('C3', 54, 65.2, 22); lab('MENU', 37, 65.4, 20); lab('C1', -22, 65.4, 22); lab('AF-ON', -38, 65.3, 20); lab('AEL', -53, 65.4, 22);
    lab('Fn', -34.5, 45.5, 24); lab('DISP', -35.5, 38.5, 20);
    lab('ISO', -22.8, 36.4, 18); lab('C4', -18.2, 9.6, 18);
    /* ▶ 播放图标 */
    x.fillStyle = 'rgba(236,236,232,0.9)';
    x.beginPath(); x.moveTo(X(-40.6), Y(10.6) - 7); x.lineTo(X(-40.6), Y(10.6) + 7); x.lineTo(X(-37.4), Y(10.6)); x.closePath(); x.fill();
    x.strokeRect(X(-40.6) - 5, Y(10.6) - 10, 30, 20);
    /* 垃圾桶图标 */
    const tx = X(-26.2), ty = Y(10.4);
    x.strokeStyle = 'rgba(236,236,232,0.9)'; x.lineWidth = 2.4;
    x.strokeRect(tx - 8, ty - 7, 16, 17);
    x.beginPath(); x.moveTo(tx - 11, ty - 10); x.lineTo(tx + 11, ty - 10); x.moveTo(tx - 4, ty - 13); x.lineTo(tx + 4, ty - 13); x.stroke();
  }));
  /* 左侧接口门 */
  DECAL.ports = canvasTexture(gl, mkCanvas(704, 384, (x) => {
    x.fillStyle = 'rgba(232,232,228,0.82)';
    const items = ['MIC', 'PHONES', 'USB-C', 'HDMI'];
    items.forEach((s, i) => {
      const y = 60 + i * 84;
      x.fillStyle = 'rgba(10,10,12,0.9)'; rr(x, 40, y - 30, 180, 58, 12); x.fill();
      trackingText(x, s, 250, y + 14, 40, 700, 3, 'rgba(232,232,228,0.86)', 'left');
    });
  }));
  /* 模式拨盘字符环 */
  DECAL.mode = canvasTexture(gl, mkCanvas(512, 512, (x) => {
    const items = [['AUTO', -90], ['P', -45], ['A', 0], ['S', 45], ['M', 90], ['1', 135], ['2', 180], ['3', 225], ['M', 270]];
    x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#F2F2EE';
    for(const [s, deg] of items){
      const a = deg * Math.PI / 180 - Math.PI / 2;   // 以 +z（俯视下方）为 0 起点
      x.save();
      x.translate(256 + Math.cos(a) * 176, 256 + Math.sin(a) * 176);
      x.rotate(a + Math.PI / 2);
      x.font = '800 ' + (s.length > 2 ? 40 : 66) + 'px "Helvetica Neue",Arial,sans-serif';
      x.fillText(s, 0, 0);
      x.restore();
    }
  }));
  /* 镜头前环文字（圆形排布，透明底） */
  DECAL.lens = LENSES.map((L) => canvasTexture(gl, mkCanvas(512, 512, (x) => {
    x.strokeStyle = 'rgba(225,225,220,0.55)'; x.lineWidth = 3;
    x.beginPath(); x.arc(256, 256, 214, 0, Math.PI * 2); x.stroke();
    circularText(x, 256, 256, 205, L.ring, -Math.PI / 2, L.id === 2 ? 34 : 30, 0.088);
    circularText(x, 256, 256, 205, 'SONY  ·  ' + (L.id === 1 ? 'SEL50F18' : L.id === 2 ? 'SEL2470GM2' : 'SEL2870'), Math.PI / 2, 30, 0.085, true);
  })));
}

/* ---------------- 装配 ---------------- */
function addPart(o){ parts.push(o); return o; }

function buildModel(gl){
  makeDecals(gl);

  /* ===== 机身 ===== */
  addPart({ name: 'bottom', mesh: uploadGeo(gl, roundedBox(129, 8, 58, 3.2, 8)), mat: 7, model: m4T(0, 4.2, -3) });
  addPart({ name: 'core', mesh: uploadGeo(gl, roundedBox(131, 68, 62, 8, 12)), mat: 0, model: m4T(0, 39, -3) });
  addPart({ name: 'topPlate', mesh: uploadGeo(gl, roundedBox(104, 5, 50, 2.2, 8)), mat: 7, model: m4T(6, 74.4, -5) });
  addPart({ name: 'grip', mesh: uploadGeo(gl, roundedBox(46, 76, 44, 15, 14)), mat: 1, model: m4T(-43, 38, 33) });
  addPart({ name: 'hump', mesh: uploadGeo(gl, roundedBox(38, 22, 44, 6, 10)), mat: 0, model: m4T(0, 79, -7) });
  /* 热靴 */
  addPart({ name: 'shoeBase', mesh: uploadGeo(gl, roundedBox(23, 1.6, 23, 0.6, 4)), mat: 18, model: m4T(0, 90.9, -9) });
  addPart({ name: 'shoeRailL', mesh: uploadGeo(gl, roundedBox(23, 1.8, 3.0, 0.5, 4)), mat: 18, model: m4T(0, 91.9, -19.5) });
  addPart({ name: 'shoeRailR', mesh: uploadGeo(gl, roundedBox(23, 1.8, 3.0, 0.5, 4)), mat: 18, model: m4T(0, 91.9, 1.5) });
  addPart({ name: 'shoePad', mesh: uploadGeo(gl, roundedBox(18, 0.6, 14, 0.2, 3)), mat: 8, model: m4T(0, 91.75, -9) });

  /* ===== 顶部：模式拨盘（带中心锁卡钮） ===== */
  addPart({ name: 'modeBase', mesh: uploadGeo(gl, drumY(12.8, 2.0, 0.6, 56)), mat: 7, model: m4T(MD[0], MD[1], MD[2]) });
  addPart({ name: 'modeDial', mesh: uploadGeo(gl, drumY(11.2, 5.6, 1.4, 64)), mat: 17,
    model: () => mm(m4T(MD[0], MD[1] + 2.0, MD[2]), m4RY(anim.mode)),
    pick: { c: [0, 3.0, 0], r: 14.5, act: () => cycleMode(1) } });
  addPart({ name: 'modeFace', mesh: uploadGeo(gl, quadXZ(21.5, 21.5)), mat: 6, blend: true, tex: DECAL.mode,
    model: () => mm(m4T(MD[0], MD[1] + 7.68, MD[2]), m4RY(anim.mode)), pick: { c: [0, 0, 0], r: 13, act: () => cycleMode(1) } });
  addPart({ name: 'modeLock', mesh: uploadGeo(gl, drumY(4.6, 2.3, 0.8, 32)), mat: 7, model: m4T(MD[0], MD[1] + 7.6, MD[2]) });
  addPart({ name: 'modePtr', mesh: uploadGeo(gl, roundedBox(1.8, 0.7, 3.6, 0.3, 3)), mat: 10, model: m4T(MD[0], MD[1] + 7.72, MD[2] + 11.6) });

  /* ===== 顶部：曝光补偿拨盘 ===== */
  addPart({ name: 'evBase', mesh: uploadGeo(gl, drumY(9.2, 1.8, 0.5, 48)), mat: 7, model: m4T(ED[0], ED[1], ED[2]) });
  addPart({ name: 'evDial', mesh: uploadGeo(gl, drumY(8.0, 5.2, 1.4, 56)), mat: 17,
    model: () => mm(m4T(ED[0], ED[1] + 1.8, ED[2]), m4RY(anim.evd)),
    pick: { c: [0, 3.0, 0], r: 12, act: () => evStep(1) } });
  addPart({ name: 'evTick', mesh: uploadGeo(gl, roundedBox(2.4, 0.6, 5.0, 0.3, 3)), mat: 10,
    model: () => mm(m4T(ED[0], ED[1] + 7.05, ED[2]), m4RY(anim.evd), m4T(0, 0, 5.2)) });

  /* ===== 快门 / 电源环 ===== */
  addPart({ name: 'shRing', mesh: uploadGeo(gl, drumY(14.6, 2.6, 0.8, 56)), mat: 7, model: m4T(SH[0], SH[1], SH[2]) });
  addPart({ name: 'pwrRing', mesh: uploadGeo(gl, drumY(13.2, 3.4, 0.9, 56)), mat: 7,
    model: () => mm(m4T(SH[0], SH[1] + 2.2, SH[2]), m4RY(anim.pwr)) });
  addPart({ name: 'pwrLever', mesh: uploadGeo(gl, roundedBox(5.2, 2.4, 8.6, 1.2, 4)), mat: 7,
    model: () => mm(m4T(SH[0], SH[1] + 3.8, SH[2]), m4RY(anim.pwr), m4T(0, 0, 12.4)), pick: { c: [0, 0, 0], r: 12.0, act: () => togglePower() } });
  addPart({ name: 'shutterBtn', mesh: uploadGeo(gl, drumY(6.8, 3.4, 1.2, 40)), mat: 2,
    model: () => m4T(SH[0], SH[1] + 5.2 - 1.7 * anim.press, SH[2]),
    pick: { c: [0, 2.0, 0], r: 12.0, prio: 3, act: () => fire() } });
  addPart({ name: 'onoffDecal', mesh: uploadGeo(gl, quadXZ(12, 6)), mat: 6, blend: true, tex: DECAL.onoff,
    model: m4T(-33.2, 77.0, 26) });

  /* ===== 顶部：前后拨轮 ===== */
  addPart({ name: 'rearDial', mesh: uploadGeo(gl, drumY(10.6, 4.8, 1.4, 56)), mat: 12,
    model: m4T(-30, 76.6, 10.5), pick: { c: [0, 3.0, 0], r: 14.5, act: () => dialStep('rear', 1) } });
  addPart({ name: 'frontDial', mesh: uploadGeo(gl, drumZ(7.8, -8, 8, 1.2, 44)), mat: 12,
    model: mm(m4T(-24, 69, 52), m4RY(Math.PI / 2)),
    pick: { c: [0, 0, 0], r: 11, act: () => dialStep('front', 1) } });

  /* ===== 顶部：C2 / REC ===== */
  addPart({ name: 'c2Btn', mesh: uploadGeo(gl, drumY(3.8, 2.4, 0.8, 28)), mat: 17, model: m4T(-25, 76.8, -22),
    pick: { c: [0, 1.5, 0], r: 6.5, act: () => cycleAfArea() } });
  addPart({ name: 'recBtn', mesh: uploadGeo(gl, drumY(3.4, 2.0, 0.8, 28)), mat: 9, model: m4T(-37, 76.8, -22),
    pick: { c: [0, 1.4, 0], r: 6.0, act: () => { sfx.deny(); toast('静态拍摄模拟器 · MOVIE 录制未启用'); } } });

  /* ===== 正面：E 卡口 ===== */
  const lensLocal = m4T(MX, MY, 0);
  addPart({ name: 'mountOrange', mesh: uploadGeo(gl, ringZ(32.3, 29.8, 27.2, 29.6, 0.5, 72)), mat: 16, model: lensLocal });
  addPart({ name: 'mountSilver', mesh: uploadGeo(gl, ringZ(31.3, 23.6, 27.0, 32.4, 0.9, 72)), mat: 2, model: lensLocal });
  addPart({ name: 'mountWall', mesh: uploadGeo(gl, ringZ(23.8, 22.6, 22.0, 29.6, 0.2, 64)), mat: 8, model: lensLocal });
  addPart({ name: 'mountBack', mesh: uploadGeo(gl, drumZ(22.8, 21.0, 21.7, 0.0, 64)), mat: 8, model: lensLocal });
  addPart({ name: 'sensor', mesh: uploadGeo(gl, quadXY(36, 24)), mat: 15, model: mm(lensLocal, m4T(0, 0, 21.9)) });
  [[19.1, 19.1], [-19.1, 19.1], [19.1, -19.1], [-19.1, -19.1]].forEach((p, i) => {
    addPart({ name: 'mScrew' + i, mesh: uploadGeo(gl, drumZ(1.9, 31.0, 32.9, 0.4, 18)), mat: 18, model: mm(lensLocal, m4T(p[0], p[1], 0)) });
  });
  addPart({ name: 'lensRelease', mesh: uploadGeo(gl, drumZ(4.6, 26.2, 32.8, 1.1, 30)), mat: 2, model: mm(lensLocal, m4T(-24.5, -22.5, 0)),
    pick: { c: [0, 0, 3], r: 7.5, act: () => toggleLensMount() } });
  addPart({ name: 'afLamp', mesh: uploadGeo(gl, drumZ(2.1, 27.4, 30.0, 0.4, 20)), mat: 14, model: m4T(-16, 62, 0) });

  /* ===== 前面板丝印 ===== */
  addPart({ name: 'decalSony', mesh: uploadGeo(gl, quadXY(30, 7.2)), mat: 6, blend: true, tex: DECAL.sony, model: m4T(0, 81.4, 15.08) });
  addPart({ name: 'decalAlpha', mesh: uploadGeo(gl, quadXY(15, 15)), mat: 6, blend: true, tex: DECAL.alpha7, model: m4T(49, 60, 28.12) });
  addPart({ name: 'decalEmount', mesh: uploadGeo(gl, quadXY(13.5, 3.4)), mat: 6, blend: true, tex: DECAL.emount, model: m4T(MX, MY + 26.9, 32.52) });

  /* ===== 背面：翻转屏 ===== */
  addPart({ name: 'lcdHinge', mesh: uploadGeo(gl, drumY(3.8, 52, 1.0, 24)), mat: 7, model: m4T(60.8, 12, -37) });
  addPart({ name: 'lcdBezel', mesh: uploadGeo(gl, roundedBox(76, 54, 3.0, 3.0, 8)), mat: 7, model: m4T(21, 38, -34.7) });
  addPart({ name: 'lcdScreen', mesh: uploadGeo(gl, quadXYBack(72, 48)), mat: 5, model: m4T(21, 38, -36.26),
    pick: { c: [0, 0, 0], r: 40, act: () => openBig() } });
  addPart({ name: 'lcdRec', mesh: uploadGeo(gl, roundedBox(24, 5.5, 1.2, 2.5, 5)), mat: 8, model: m4T(21, 8.2, -35.9), cond: () => false });

  /* ===== 背面：EVF 目镜 ===== */
  addPart({ name: 'eyecup', mesh: uploadGeo(gl, roundedBox(46, 30, 9, 5, 8)), mat: 1, model: m4T(0, 77, -38.6),
    pick: { c: [0, 0, -3], r: 22, act: () => toggleEVF() } });
  addPart({ name: 'eyecupFrame', mesh: uploadGeo(gl, roundedBox(34, 19, 1.8, 3.2, 6)), mat: 7, model: m4T(0, 77, -43.0) });
  addPart({ name: 'eyecupGlass', mesh: uploadGeo(gl, quadXYBack(28, 15)), mat: 14, model: m4T(0, 77, -43.95) });

  /* ===== 背面按键 ===== */
  const rearBtn = (name, x, y, r, h, act, mat) => addPart({
    name, mesh: uploadGeo(gl, drumZ(r, 0, h, Math.min(0.8, r * 0.3), 28)), mat: mat || 17,
    model: mm(m4T(x, y, -34.1), m4RY(Math.PI)),
    pick: { c: [0, 0, h * 0.6], r: r + 2.6, act }
  });
  rearBtn('c3Btn', 54, 70.5, 3.5, 2.2, () => { sfx.tick(); toast('C3 · 自定义键（本机映射：切换创意外观）'); cycleSetting('creative'); });
  addPart({ name: 'menuBtn', mesh: uploadGeo(gl, roundedBox(12, 6, 2.4, 2.2, 5)), mat: 17, model: m4T(37, 70.4, -35.3),
    pick: { c: [0, 0, -0.6], r: 9, act: () => toggleMenu() } });
  rearBtn('c1Btn', -22, 70.5, 3.5, 2.2, () => focusNow(true));
  rearBtn('afOnBtn', -38, 70.5, 4.3, 2.4, () => focusNow(true));
  rearBtn('aelBtn', -53, 70.5, 3.5, 2.2, () => { sfx.tick(); toast('AE 锁定'); });
  rearBtn('joystick', -26, 55, 4.6, 3.6, () => cycleAfPoint());
  rearBtn('fnBtn', -26, 45.5, 3.4, 2.2, () => toggleFn());
  rearBtn('dispBtn', -26, 38.6, 3.4, 2.2, () => cycleDisp());
  addPart({ name: 'ctrlWheel', mesh: uploadGeo(gl, drumZ(11.8, 0, 3.2, 1.2, 44)), mat: 12,
    model: mm(m4T(-33, 24.5, -34.1), m4RY(Math.PI)), pick: { c: [0, 0, 2], r: 14.5, act: () => dialStep('rear', 1) } });
  addPart({ name: 'ctrlWheelOk', mesh: uploadGeo(gl, drumZ(4.8, 3.2, 5.2, 1.0, 28)), mat: 17,
    model: mm(m4T(-33, 24.5, -34.1), m4RY(Math.PI)), pick: { c: [0, 0, 4.4], r: 7.5, act: () => menuEnterOrToggle() } });
  rearBtn('playBtn', -38, 9.5, 3.2, 2.2, () => togglePlay());
  rearBtn('delBtn', -24, 9.5, 3.2, 2.2, () => deleteAction());

  /* 背面丝印（整张透明贴图铺在背面，z 略前于机背） */
  addPart({ name: 'decalBack', mesh: uploadGeo(gl, quadXYBack(131, 74)), mat: 6, blend: true, tex: DECAL.back, model: m4T(0, 39, -34.06) });

  /* ===== 左侧：接口门 ===== */
  addPart({ name: 'portDoor', mesh: uploadGeo(gl, roundedBox(2.2, 27, 46, 2.4, 6)), mat: 1, model: m4T(66.0, 42, -6),
    pick: { c: [0, 0, 0], r: 22, act: () => { sfx.tick(); toast('接口：3.5mm 麦克风 / 监听耳机 · USB-C · HDMI · 支持边充边拍'); } } });
  addPart({ name: 'decalPorts', mesh: uploadGeo(gl, quadFaceX(44, 24)), mat: 6, blend: true, tex: DECAL.ports, model: m4T(67.16, 42, -6) });

  /* ===== 右侧：双 SD 卡槽门 ===== */
  const doorHinge = [-66.3, 32, -29.5];
  const doorModel = () => mm(m4T(doorHinge[0], doorHinge[1], doorHinge[2]), m4RY(-anim.door * 1.75), m4T(0, 0, 16.5));
  addPart({ name: 'cardDoor', mesh: uploadGeo(gl, roundedBox(2.4, 27, 33, 2.4, 6)), mat: 1, model: doorModel,
    pick: { c: [0, 0, 0], r: 21, act: () => toggleCardDoor() } });
  addPart({ name: 'cardCavity', mesh: uploadGeo(gl, roundedBox(1.8, 23, 27, 2, 4)), mat: 8, model: m4T(-66.2, 32, -13), cond: () => anim.door > 0.04 });
  addPart({ name: 'slotA', mesh: uploadGeo(gl, roundedBox(1.4, 2.8, 22, 0.8, 4)), mat: 18, model: m4T(-66.9, 36.4, -13), cond: () => anim.door > 0.04 });
  addPart({ name: 'slotB', mesh: uploadGeo(gl, roundedBox(1.4, 2.8, 22, 0.8, 4)), mat: 18, model: m4T(-66.9, 27.6, -13), cond: () => anim.door > 0.04 });
  addPart({ name: 'cardTab', mesh: uploadGeo(gl, roundedBox(1.2, 3.6, 6, 0.8, 4)), mat: 10, model: m4T(-66.8, 32, -6), cond: () => anim.door > 0.04 });

  /* ===== 背带环 ===== */
  [1, -1].forEach((s, i) => {
    addPart({ name: 'lug' + i, mesh: uploadGeo(gl, drumZ(3.4, 0, 3.0, 0.8, 20)), mat: 18, model: mm(m4T(65.5 * s, 64, 0), m4RY(s * Math.PI / 2)) });
  });

  /* ===== 镜头组（三支，按 state.lens 显示） ===== */
  const lensPartsDefs = [
    /* --- 0: FE 28-70 F3.5-5.6 OSS --- */
    [
      { m: 2,  g: () => drumZ(31.2, 29.0, 33.8, 1.0, 56) },
      { m: 11, g: () => drumZ(34.0, 33.0, 52.0, 2.4, 56) },
      { m: 12, g: () => drumZ(36.6, 48.0, 66.0, 1.8, 64), pick: { c: [0, 0, 57], r: 40, act: () => zoomStep() } },
      { m: 11, g: () => drumZ(34.0, 66.0, 87.0, 2.0, 56) },
      { m: 12, g: () => drumZ(35.0, 70.0, 79.0, 1.4, 56) },
      { m: 11, g: () => ringZ(34.4, 26.2, 86.2, 88.2, 0.4, 64) },
      { m: 3,  g: () => domeZ(26.0, 86.0, 3.0, 16, 56) },
      { m: 6,  g: () => quadXY(69, 69), tex: 0, z: 88.26 }
    ],
    /* --- 1: FE 50mm F1.8 --- */
    [
      { m: 2,  g: () => drumZ(31.2, 29.0, 33.8, 1.0, 56) },
      { m: 11, g: () => drumZ(33.8, 33.0, 60.0, 2.4, 56) },
      { m: 12, g: () => drumZ(35.2, 40.0, 56.0, 1.2, 56) },
      { m: 11, g: () => drumZ(34.2, 60.0, 78.6, 2.0, 56) },
      { m: 11, g: () => ringZ(34.6, 27.8, 78.0, 80.0, 0.4, 64) },
      { m: 3,  g: () => domeZ(27.5, 77.8, 3.6, 16, 56) },
      { m: 6,  g: () => quadXY(69, 69), tex: 1, z: 80.06, pick: { c: [0, 0, 0], r: 38, act: () => zoomStep() } }
    ],
    /* --- 2: FE 24-70 F2.8 GM II --- */
    [
      { m: 2,  g: () => drumZ(34.6, 28.6, 35.2, 1.0, 56) },
      { m: 11, g: () => drumZ(42.5, 34.5, 66.0, 3.0, 64) },
      { m: 12, g: () => drumZ(45.2, 60.0, 92.0, 2.4, 72), pick: { c: [0, 0, 76], r: 48, act: () => zoomStep() } },
      { m: 11, g: () => drumZ(42.8, 92.0, 122.0, 2.6, 64) },
      { m: 12, g: () => drumZ(44.2, 100.0, 112.0, 1.2, 64) },
      { m: 11, g: () => ringZ(43.4, 33.8, 121.2, 123.4, 0.5, 72) },
      { m: 3,  g: () => domeZ(33.5, 121.0, 4.0, 16, 64) },
      { m: 6,  g: () => quadXY(87, 87), tex: 2, z: 123.46 }
    ]
  ];
  lensPartsDefs.forEach((defs, li) => {
    const arr = [];
    defs.forEach((d, di) => {
      const p = {
        name: 'lens' + li + '_' + di, mesh: uploadGeo(gl, d.g()), mat: d.m, model: lensLocal,
        blend: d.m === 6, tex: d.tex !== undefined ? DECAL.lens[d.tex] : undefined,
        cond: () => state.lens === li,
        pick: d.pick ? Object.assign({ cond: () => state.lens === li }, d.pick) : undefined
      };
      if(d.z !== undefined && d.m === 6){ p.model = mm(lensLocal, m4T(0, 0, d.z)); }
      if(li === 0 && d.pick){ p.pick.c = d.pick.c; }
      arr.push(p);
      parts.push(p);
    });
    lensGeoParts.push(arr);
  });
}
