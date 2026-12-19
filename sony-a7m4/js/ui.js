"use strict";
/* =====================================================================
   ui.js — 后屏 / EVF 的 2D 画面：实时取景 HUD · 索尼菜单 · Fn 快捷 · 回放
   设计坐标 880×586（3:2），可任意缩放绘制
   ===================================================================== */
const HIT = [];
function zone(x, y, w, h, act, data){ HIT.push({ x, y, w, h, act, data }); }
function uiFont(ctx, size, weight){ ctx.font = (weight || 600) + ' ' + size + 'px "Helvetica Neue","PingFang SC","Microsoft YaHei",Arial,sans-serif'; }
function rrect(ctx, x, y, w, h, r){
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
}
function wrapText(ctx, str, x, y, maxW, lh){
  let line = '';
  for(const ch of str){
    if(ctx.measureText(line + ch).width > maxW && line){ ctx.fillText(line, x, y); line = ch; y += lh; }
    else line += ch;
  }
  if(line) ctx.fillText(line, x, y);
}

/* ---------------------------------------------------------------------
   实时取景画面（后屏 / EVF 共用）
   --------------------------------------------------------------------- */
function drawLiveScreen(ctx, W, H, opts){
  opts = opts || {};
  ctx.fillStyle = '#050506'; ctx.fillRect(0, 0, 880, 586);
  if(state.lens === null){
    /* 无镜头：黑场 + 提示 */
    ctx.fillStyle = 'rgba(255,255,255,0.86)'; ctx.textAlign = 'center'; uiFont(ctx, 30, 700);
    ctx.fillText('未安装镜头', 440, 270);
    uiFont(ctx, 19, 500); ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('请安装 E 卡口镜头 · 按 L 或点击镜头释放键后选择镜头', 440, 312);
    drawTopStatus(ctx); drawBottomStatus(ctx);
    return;
  }
  /* 实时画面 */
  ctx.drawImage(lvCanvas, 0, 0, 880, 586);

  if(state.disp === 2) return;   /* 显示信息：关闭 → 只留画面 */

  /* ---- 顶部左：模式徽标（完整 / 简洁模式均显示） ---- */
  const mx = 24, my = 20;
  ctx.fillStyle = 'rgba(0,0,0,0.42)'; rrect(ctx, mx, my, 60, 46, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.6; rrect(ctx, mx, my, 60, 46, 6); ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  uiFont(ctx, 34, 800); ctx.fillText(state.mode, mx + 30, my + 24);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';

  if(state.disp === 0){
    uiFont(ctx, 18, 700); ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(settings.afMode.vals[settings.afMode.v] + '  ·  ' + settings.drive.vals[settings.drive.v], mx + 74, my + 22);
    uiFont(ctx, 14, 500); ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.fillText(settings.quality.vals[settings.quality.v] + '  ·  ' + settings.imgSize.vals[settings.imgSize.v].replace(':', ' ') + '  ·  ' + settings.aspect.vals[settings.aspect.v], mx + 74, my + 42);
  }

  /* ---- 顶部右：电量（+ 完整模式下的画质 / 剩余张数） ---- */
  ctx.textAlign = 'right';
  if(state.disp === 0){
    uiFont(ctx, 16, 700); ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillText(settings.quality.vals[settings.quality.v], 860, 38);
  }
  const bx = 806, by = 50, bw = 44, bh = 19, pct = state.battery;
  ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.lineWidth = 2.2;
  rrect(ctx, bx, by, bw, bh, 4); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.fillRect(bx + bw + 1.5, by + 5.5, 4, bh - 11);
  ctx.fillStyle = pct <= 15 ? '#ff5b3c' : 'rgba(255,255,255,0.92)';
  ctx.fillRect(bx + 3.5, by + 3.5, (bw - 7) * clamp(pct / 100, 0, 1), bh - 7);
  uiFont(ctx, 16, 700); ctx.fillStyle = '#fff'; ctx.fillText(pct + '%', bx - 10, by + 16);

  if(state.disp === 0){
    uiFont(ctx, 34, 800); ctx.fillText(String(state.remaining).padStart(4, '0'), 860, 112);
    uiFont(ctx, 13, 500); ctx.fillStyle = 'rgba(255,255,255,0.62)'; ctx.fillText('可拍张数', 860, 130);
    if(state.driving > 0){
      ctx.fillStyle = '#ff4b2e'; rrect(ctx, 24, 76, 150, 30, 5); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; uiFont(ctx, 15, 800); ctx.fillText('● 连拍中 ' + state.photos.length, 32, 97);
    }
    /* EV 补偿指示 */
    if(Math.abs(state.ev) > 0.01){
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(0,0,0,0.45)'; rrect(ctx, 392, 20, 96, 30, 6); ctx.fill();
      uiFont(ctx, 16, 700); ctx.fillStyle = '#ffd24a';
      ctx.fillText('EV ' + fmtEvStr(state.ev), 440, 41);
    }
  }

  /* ---- 底部：快门 / 光圈 / ISO / 焦距 ---- */
  const grad = ctx.createLinearGradient(0, 430, 0, 586);
  grad.addColorStop(0, 'rgba(0,0,0,0)'); grad.addColorStop(0.55, 'rgba(0,0,0,0.42)'); grad.addColorStop(1, 'rgba(0,0,0,0.62)');
  ctx.fillStyle = grad; ctx.fillRect(0, 430, 880, 156);
  drawBottomStatus(ctx);

  if(state.disp === 0){
    /* ---- 曝光表 ---- */
    drawMeter(ctx, 440, 452);
    /* ---- 对焦框 ---- */
    const afx = state.af.x * 880, afy = state.af.y * 586;
    const locked = state.afLock;
    if(settings.afMode.v === 2){
      ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,0.85)'; uiFont(ctx, 16, 700);
      ctx.fillText('MF 手动对焦', 440, 560);
    } else {
      ctx.strokeStyle = locked ? '#5dff8a' : 'rgba(255,255,255,0.92)';
      ctx.lineWidth = 3;
      const sz = settings.afArea.v === 0 ? 84 : (settings.afArea.v === 1 ? 58 : 44);
      const hs = sz / 2, c = 16;
      ctx.beginPath();
      [[-1,-1],[1,-1],[1,1],[-1,1]].forEach(([sx, sy]) => {
        ctx.moveTo(afx + sx * hs, afy + sy * (hs - c)); ctx.lineTo(afx + sx * hs, afy + sy * hs); ctx.lineTo(afx + sx * (hs - c), afy + sy * hs);
      });
      ctx.stroke();
      if(locked){ ctx.fillStyle = '#5dff8a'; ctx.textAlign = 'left'; uiFont(ctx, 14, 800); ctx.fillText('合焦', afx + hs + 8, afy - hs + 14); }
    }
  }
}

function drawTopStatus(ctx){}
function drawBottomStatus(ctx){
  const e = exp;
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(255,255,255,0.58)'; uiFont(ctx, 12, 600);
  ctx.fillText('SHUTTER', 26, 534); ctx.fillText('APERTURE', 300, 534); ctx.fillText('ISO', 520, 534);
  ctx.fillStyle = '#fff';
  uiFont(ctx, 42, 800); ctx.fillText(e.shLab, 24, 574);
  ctx.fillText(e.apLab, 298, 574);
  uiFont(ctx, 32, 800); ctx.fillText(String(e.iso), 518, 572);
  uiFont(ctx, 18, 700); ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('ISO', 518 + String(e.iso).length * 20 + 10, 571);
  ctx.textAlign = 'right'; uiFont(ctx, 22, 700); ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText(e.focal + 'mm', 860, 572);
  uiFont(ctx, 13, 600); ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillText('FOCAL LENGTH', 860, 534);
}
function drawMeter(ctx, cx, y){
  const w = 260, h = 14;
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rrect(ctx, cx - w / 2 - 56, y - 22, w + 112, 44, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for(let i = -5; i <= 5; i++){
    const tx = cx + (i / 5) * (w / 2);
    ctx.fillRect(tx - 1, y - (i % 2 === 0 ? 8 : 5), 2, i % 2 === 0 ? 12 : 8);
  }
  uiFont(ctx, 13, 700); ctx.fillStyle = 'rgba(255,255,255,0.75)'; ctx.fillText('MM', cx - w / 2 - 26, y + 5);
  /* 指示三角 */
  const over = clamp(exp.over, -3, 3);
  const px = cx + clamp(over / 2.5, -1, 1) * (w / 2);
  ctx.fillStyle = Math.abs(exp.over) > 2 ? '#ff6a4a' : '#fff';
  ctx.beginPath(); ctx.moveTo(px, y - 8); ctx.lineTo(px - 7, y - 20); ctx.lineTo(px + 7, y - 20); ctx.closePath(); ctx.fill();
  uiFont(ctx, 15, 700); ctx.fillStyle = Math.abs(exp.over) > 0.2 ? '#ffd24a' : 'rgba(255,255,255,0.85)';
  ctx.fillText((exp.over >= 0 ? '+' : '−') + Math.abs(exp.over).toFixed(1), cx + w / 2 + 28, y + 6);
}

/* ---------------------------------------------------------------------
   回放
   --------------------------------------------------------------------- */
function drawPlayScreen(ctx, W, H){
  ctx.fillStyle = '#050506'; ctx.fillRect(0, 0, 880, 586);
  const photos = state.photos;
  if(!photos.length){
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.textAlign = 'center'; uiFont(ctx, 28, 700);
    ctx.fillText('尚无影像', 440, 270);
    uiFont(ctx, 17, 500); ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillText('按 B 或点击回放键返回 · 按 Space 拍摄第一张', 440, 310);
    zone(0, 0, 880, 586, () => togglePlay());
    return;
  }
  const idx = clamp(state.playIdx, 0, photos.length - 1);
  const ph = photos[idx];
  ctx.drawImage(ph.canvas, 0, 0, 880, 586);
  /* 顶部栏 */
  let g = ctx.createLinearGradient(0, 0, 0, 76); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 880, 76);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; uiFont(ctx, 22, 800);
  ctx.fillText('▶ ' + (idx + 1) + ' / ' + photos.length, 24, 40);
  ctx.textAlign = 'right'; uiFont(ctx, 18, 700); ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.fillText('100-' + String(ph.no).padStart(4, '0') + '   ' + ph.quality, 856, 40);
  /* 底部栏 */
  g = ctx.createLinearGradient(0, 470, 0, 586); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.4, 'rgba(0,0,0,.55)'); g.addColorStop(1, 'rgba(0,0,0,.78)');
  ctx.fillStyle = g; ctx.fillRect(0, 470, 880, 116);
  ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; uiFont(ctx, 26, 800);
  ctx.fillText(ph.shLab + '   ' + ph.apLab + '   ISO ' + ph.iso + '   ' + ph.focal + 'mm', 26, 548);
  uiFont(ctx, 15, 500); ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.fillText(ph.info, 26, 572);
  ctx.textAlign = 'right'; uiFont(ctx, 14, 600); ctx.fillStyle = 'rgba(255,255,255,0.6)';
  ctx.fillText('点左侧 / 右侧切换照片 · 删除键删除 · B / Esc 退出', 858, 572);
  /* 点击区：左 1/3 上一张、右 1/3 下一张、中间退出？中间不动 */
  zone(0, 0, 290, 586, () => playStep(-1));
  zone(590, 0, 290, 586, () => playStep(1));
  zone(290, 76, 300, 394, () => togglePlay());
}

/* ---------------------------------------------------------------------
   索尼菜单（三栏：彩色标签栏 / 条目 / 说明）
   --------------------------------------------------------------------- */
function drawMenuScreen(ctx, W, H){
  ctx.fillStyle = '#131315'; ctx.fillRect(0, 0, 880, 586);
  const tab = MENU_TABS[state.menu.tab];
  const items = tab.items;
  if(state.menu.item >= items.length) state.menu.item = items.length - 1;
  /* 左侧标签 */
  ctx.fillStyle = '#0c0c0e'; ctx.fillRect(0, 0, 150, 586);
  MENU_TABS.forEach((t, i) => {
    const y = 22 + i * 98, sel = i === state.menu.tab;
    ctx.globalAlpha = sel ? 1 : 0.30;
    ctx.fillStyle = t.color; rrect(ctx, 20, y, 52, 52, 12); ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = sel ? '#fff' : 'rgba(255,255,255,0.62)';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; uiFont(ctx, 26, 800);
    ctx.fillText(t.glyph, 46, y + 27);
    ctx.textBaseline = 'alphabetic'; uiFont(ctx, 14, sel ? 700 : 500);
    ctx.fillText(t.name, 75, y + 76); ctx.textAlign = 'left';
    zone(0, y - 6, 150, 94, () => menuGoTab(i));
  });
  /* 标题 */
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; uiFont(ctx, 30, 800);
  ctx.fillText(tab.name, 178, 54);
  ctx.fillStyle = tab.color; ctx.fillRect(178, 66, 60, 4);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.textAlign = 'right'; uiFont(ctx, 16, 600);
  ctx.fillText('第 ' + (state.menu.item + 1) + ' / ' + items.length + ' 项', 604, 52);
  /* 条目 */
  const startY = 88, rowH = 56;
  items.forEach((k, i) => {
    const st = settings[k]; if(!st) return;
    const y = startY + i * rowH, sel = i === state.menu.item;
    if(i === 0) zone(160, startY, 460, items.length * rowH, null);
    ctx.textAlign = 'left';
    if(sel){
      ctx.fillStyle = tab.color; rrect(ctx, 166, y, 448, 50, 8); ctx.fill();
      ctx.fillStyle = '#0c0c0c';
    } else ctx.fillStyle = 'rgba(238,238,234,0.92)';
    uiFont(ctx, 23, sel ? 800 : 500);
    ctx.fillText(st.label, 184, y + 34);
    ctx.textAlign = 'right'; uiFont(ctx, 22, sel ? 800 : 500);
    ctx.fillText(st.vals[st.v], 600, y + 34);
    zone(166, y, 448, 50, () => menuClickRow(i));
  });
  /* 右侧说明 */
  ctx.fillStyle = '#1b1b1e'; rrect(ctx, 628, 30, 234, 500, 12); ctx.fill();
  const cur = settings[items[state.menu.item]];
  if(cur){
    ctx.textAlign = 'left'; ctx.fillStyle = tab.color; uiFont(ctx, 21, 800);
    ctx.fillText(cur.label, 646, 72);
    ctx.fillStyle = 'rgba(255,255,255,0.80)'; uiFont(ctx, 16, 500);
    wrapText(ctx, cur.hint || '', 646, 108, 200, 27);
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; uiFont(ctx, 13, 500);
    wrapText(ctx, '当前：' + cur.vals[cur.v], 646, 470, 200, 22);
  }
  /* 底部提示 */
  ctx.fillStyle = 'rgba(255,255,255,0.46)'; ctx.textAlign = 'left'; uiFont(ctx, 14, 500);
  ctx.fillText('↑ ↓ 选择项目   Enter / 点击 切换取值   ← → 切换标签   Esc / MENU 返回拍摄', 178, 566);
}

/* ---------------------------------------------------------------------
   Fn 快捷菜单（叠在实时取景下方）
   --------------------------------------------------------------------- */
function drawFnSheet(ctx){
  const g = ctx.createLinearGradient(0, 190, 0, 586);
  g.addColorStop(0, 'rgba(10,10,12,0)'); g.addColorStop(0.25, 'rgba(10,10,12,0.80)'); g.addColorStop(1, 'rgba(10,10,12,0.94)');
  ctx.fillStyle = g; ctx.fillRect(0, 190, 880, 396);
  ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; uiFont(ctx, 20, 800);
  ctx.fillText('Fn 快捷菜单', 44, 248);
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; uiFont(ctx, 13, 500);
  ctx.fillText('← → ↑ ↓ 选择 · Enter 切换 · F / Esc 关闭', 170, 247);
  const cols = 3, cw = 256, ch = 124, x0 = 44, y0 = 266;
  FN_ITEMS.forEach((k, i) => {
    const st = settings[k];
    const cx = x0 + (i % cols) * (cw + 12), cy = y0 + Math.floor(i / cols) * (ch + 12);
    const sel = i === state.fn.idx;
    ctx.fillStyle = sel ? 'rgba(47,134,216,0.92)' : 'rgba(255,255,255,0.07)';
    rrect(ctx, cx, cy, cw, ch, 10); ctx.fill();
    if(sel){ ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; rrect(ctx, cx, cy, cw, ch, 10); ctx.stroke(); }
    ctx.fillStyle = sel ? 'rgba(255,255,255,0.85)' : 'rgba(255,255,255,0.55)'; ctx.textAlign = 'left'; uiFont(ctx, 14, 600);
    ctx.fillText(st.label, cx + 16, cy + 32);
    ctx.fillStyle = '#fff'; uiFont(ctx, 26, 800);
    ctx.fillText(st.vals[st.v], cx + 16, cy + 84);
    zone(cx, cy, cw, ch, () => fnClick(i));
  });
}

/* ---------------------------------------------------------------------
   主入口：把当前界面画到 2D canvas
   --------------------------------------------------------------------- */
function paintUI(ctx, W, H){
  HIT.length = 0;
  ctx.setTransform(W / 880, 0, 0, H / 586, 0, 0);
  ctx.clearRect(0, 0, 880, 586);
  if(!state.power){ ctx.fillStyle = '#040405'; ctx.fillRect(0, 0, 880, 586); return; }
  if(state.view === 'menu'){ drawMenuScreen(ctx); return; }
  if(state.view === 'play'){ drawPlayScreen(ctx); return; }
  drawLiveScreen(ctx, W, H, {});
  if(state.view === 'fn') drawFnSheet(ctx);
  else if(state.lens !== null){
    /* 实时取景下点击画面 = 移动 AF 点 */
    zone(0, 0, 880, 586, null, 'af');
  }
}
function paintEVF(ctx){
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, 880, 586);
  if(!state.power){ ctx.fillStyle = '#040405'; ctx.fillRect(0, 0, 880, 586); return; }
  drawLiveScreen(ctx, 880, 586, { evf: true });
}

/* 命中测试（坐标 880×586） */
function uiHit(px, py, cb){
  for(let i = HIT.length - 1; i >= 0; i--){
    const z = HIT[i];
    if(px >= z.x && px <= z.x + z.w && py >= z.y && py <= z.y + z.h){
      if(z.act) z.act(px, py);
      if(cb) cb(z);
      return z;
    }
  }
  return null;
}
