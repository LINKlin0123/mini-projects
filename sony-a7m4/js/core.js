"use strict";
/* =====================================================================
   core.js — 数学库 / 程序化几何 / WebGL 小工具
   ===================================================================== */
const TAU = Math.PI * 2, DEG = Math.PI / 180;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const easeOut = t => 1 - (1 - clamp(t, 0, 1)) * (1 - clamp(t, 0, 1));

/* ---------------- mat4 (column-major) ---------------- */
const m4id = () => new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
function m4mul(a, b){
  const o = new Float32Array(16);
  for(let c = 0; c < 4; c++) for(let r = 0; r < 4; r++){
    let s = 0; for(let k = 0; k < 4; k++) s += a[k*4 + r] * b[c*4 + k];
    o[c*4 + r] = s;
  }
  return o;
}
function mm(){ let m = arguments[0]; for(let i = 1; i < arguments.length; i++) m = m4mul(m, arguments[i]); return m; }
function m4T(x, y, z){ const m = m4id(); m[12] = x; m[13] = y; m[14] = z; return m; }
function m4S(x, y, z){ const m = m4id(); m[0] = x; m[5] = y; m[10] = z; return m; }
function m4RX(a){ const c = Math.cos(a), s = Math.sin(a), m = m4id(); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; }
function m4RY(a){ const c = Math.cos(a), s = Math.sin(a), m = m4id(); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; }
function m4RZ(a){ const c = Math.cos(a), s = Math.sin(a), m = m4id(); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; }
function m4persp(fovy, aspect, near, far){
  const f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
  m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
  return m;
}
function v3sub(a, b){ return [a[0]-b[0], a[1]-b[1], a[2]-b[2]]; }
function v3add(a, b){ return [a[0]+b[0], a[1]+b[1], a[2]+b[2]]; }
function v3scale(a, s){ return [a[0]*s, a[1]*s, a[2]*s]; }
function v3dot(a, b){ return a[0]*b[0] + a[1]*b[1] + a[2]*b[2]; }
function v3cross(a, b){ return [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]; }
function v3norm(a){ const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0]/l, a[1]/l, a[2]/l]; }
function m4lookAt(eye, tgt, up){
  const z = v3norm(v3sub(eye, tgt));
  const x = v3norm(v3cross(up, z));
  const y = v3cross(z, x);
  const m = m4id();
  m[0] = x[0]; m[1] = y[0]; m[2] = z[0];
  m[4] = x[1]; m[5] = y[1]; m[6] = z[1];
  m[8] = x[2]; m[9] = y[2]; m[10] = z[2];
  m[12] = -v3dot(x, eye); m[13] = -v3dot(y, eye); m[14] = -v3dot(z, eye);
  return m;
}
function m4point(m, x, y, z){
  const w = m[3]*x + m[7]*y + m[11]*z + m[15] || 1;
  return [(m[0]*x + m[4]*y + m[8]*z + m[12]) / w, (m[1]*x + m[5]*y + m[9]*z + m[13]) / w, (m[2]*x + m[6]*y + m[10]*z + m[14]) / w];
}
function m3of(m){ return new Float32Array([m[0], m[1], m[2], m[4], m[5], m[6], m[8], m[9], m[10]]); }

/* ---------------- 几何构造器 ---------------- */
function geo(){ return { v: [], idx: [] }; }
function gv(g, x, y, z, nx, ny, nz, u, v){
  const i = g.v.length / 8; g.v.push(x, y, z, nx, ny, nz, u, v); return i;
}
function gtri(g, a, b, c){
  if(a === b || b === c || a === c) return;
  const v = g.v;
  const ax = v[a*8], ay = v[a*8+1], az = v[a*8+2];
  const e1x = v[b*8]-ax, e1y = v[b*8+1]-ay, e1z = v[b*8+2]-az;
  const e2x = v[c*8]-ax, e2y = v[c*8+1]-ay, e2z = v[c*8+2]-az;
  const crx = e1y*e2z - e1z*e2y, cry = e1z*e2x - e1x*e2z, crz = e1x*e2y - e1y*e2x;
  const nx = v[a*8+3] + v[b*8+3] + v[c*8+3], ny = v[a*8+4] + v[b*8+4] + v[c*8+4], nz = v[a*8+5] + v[b*8+5] + v[c*8+5];
  if(crx*nx + cry*ny + crz*nz < 0){ const t = b; b = c; c = t; }
  g.idx.push(a, b, c);
}
function gquad(g, a, b, c, d){ gtri(g, a, b, c); gtri(g, a, c, d); }

/* 圆角盒体（居中） */
function roundedBox(w, h, d, r, ns){
  const g = geo();
  const H = [w/2, h/2, d/2];
  r = Math.min(r, H[0]-0.001, H[1]-0.001, H[2]-0.001);
  for(let f = 0; f < 6; f++){
    const ax = f >> 1, sg = (f & 1) ? 1 : -1, ia = (ax+1) % 3, ib = (ax+2) % 3;
    const base = g.v.length / 8;
    for(let i = 0; i <= ns; i++) for(let j = 0; j <= ns; j++){
      const u = i/ns*2 - 1, vv = j/ns*2 - 1;
      const p = [0, 0, 0]; p[ax] = sg*H[ax]; p[ia] = u*H[ia]; p[ib] = vv*H[ib];
      const q = [clamp(p[0], -(H[0]-r), H[0]-r), clamp(p[1], -(H[1]-r), H[1]-r), clamp(p[2], -(H[2]-r), H[2]-r)];
      const dx = p[0]-q[0], dy = p[1]-q[1], dz = p[2]-q[2];
      const l = Math.hypot(dx, dy, dz);
      let n = [0, 0, 0], pos = p;
      if(l > 1e-6){ n = [dx/l, dy/l, dz/l]; pos = [q[0]+n[0]*r, q[1]+n[1]*r, q[2]+n[2]*r]; }
      else { n[ax] = sg; }
      gv(g, pos[0], pos[1], pos[2], n[0], n[1], n[2], i/ns, vv*0.5 + 0.5);
    }
    for(let i = 0; i < ns; i++) for(let j = 0; j < ns; j++){
      const a = base + i*(ns+1) + j, b = base + (i+1)*(ns+1) + j, c = base + (i+1)*(ns+1) + j+1, dd = base + i*(ns+1) + j+1;
      gquad(g, a, b, c, dd);
    }
  }
  return g;
}

/* 绕 Z 轴旋转体：profile = [[r,z],...] */
function latheZ(profile, segs){
  const g = geo(), n = profile.length;
  const nr = [], cum = [0];
  for(let i = 0; i < n; i++){
    const p0 = profile[Math.max(0, i-1)], p1 = profile[Math.min(n-1, i+1)];
    const dr = p1[0]-p0[0], dz = p1[1]-p0[1];
    const l = Math.hypot(dr, dz) || 1;
    nr.push([dz/l, -dr/l]);
    if(i > 0){ const pr = profile[i-1]; cum.push(cum[i-1] + Math.hypot(profile[i][0]-pr[0], profile[i][1]-pr[1])); }
  }
  const total = cum[n-1] || 1;
  for(let k = 0; k <= segs; k++){
    const th = k/segs*TAU, c = Math.cos(th), s = Math.sin(th);
    for(let i = 0; i < n; i++)
      gv(g, profile[i][0]*c, profile[i][0]*s, profile[i][1], nr[i][0]*c, nr[i][0]*s, nr[i][1], k/segs, cum[i]/total);
  }
  for(let k = 0; k < segs; k++) for(let i = 0; i < n-1; i++){
    const a = k*n + i, b = k*n + i + 1, c = (k+1)*n + i + 1, d = (k+1)*n + i;
    gquad(g, a, b, c, d);
  }
  return g;
}
/* 绕 Y 轴旋转体：profile = [[r,y],...] */
function latheY(profile, segs){
  const g = geo(), n = profile.length;
  const nr = [], cum = [0];
  for(let i = 0; i < n; i++){
    const p0 = profile[Math.max(0, i-1)], p1 = profile[Math.min(n-1, i+1)];
    const dr = p1[0]-p0[0], dy = p1[1]-p0[1];
    const l = Math.hypot(dr, dy) || 1;
    nr.push([dy/l, -dr/l]);
    if(i > 0){ const pr = profile[i-1]; cum.push(cum[i-1] + Math.hypot(profile[i][0]-pr[0], profile[i][1]-pr[1])); }
  }
  const total = cum[n-1] || 1;
  for(let k = 0; k <= segs; k++){
    const th = k/segs*TAU, c = Math.cos(th), s = Math.sin(th);
    for(let i = 0; i < n; i++)
      gv(g, profile[i][0]*c, profile[i][1], profile[i][0]*s, nr[i][0]*c, nr[i][1], nr[i][0]*s, k/segs, cum[i]/total);
  }
  for(let k = 0; k < segs; k++) for(let i = 0; i < n-1; i++){
    const a = k*n + i, b = k*n + i + 1, c = (k+1)*n + i + 1, d = (k+1)*n + i;
    gquad(g, a, b, c, d);
  }
  return g;
}
function drumZ(r, z0, z1, ch, segs){
  segs = segs || 56;
  ch = Math.min(ch || 0, r*0.45, (z1-z0)*0.45);
  const p = ch > 0
    ? [[0, z0], [r-ch, z0], [r, z0+ch], [r, z1-ch], [r-ch, z1], [0, z1]]
    : [[0, z0], [r, z0], [r, z1], [0, z1]];
  return latheZ(p, segs);
}
function drumY(r, h, ch, segs){
  segs = segs || 56;
  ch = Math.min(ch || 0, r*0.45, h*0.45);
  const p = ch > 0
    ? [[0, 0], [r-ch, 0], [r, ch], [r, h-ch], [r-ch, h], [0, h]]
    : [[0, 0], [r, 0], [r, h], [0, h]];
  return latheY(p, segs);
}
/* 空心圆环（沿 Z），z0..z1 */
function ringZ(ro, ri, z0, z1, ch, segs){
  segs = segs || 64;
  ch = Math.min(ch || 0.3, ro*0.4, (z1-z0)*0.45);
  const p = [
    [ri, z0], [ro-ch, z0], [ro, z0+ch], [ro, z1-ch], [ro-ch, z1],
    [ri+ch*0.3, z1], [ri, z1-ch*0.5], [ri, z0+ch*0.5], [ri, z0]
  ];
  return latheZ(p, segs);
}
/* 球冠，向 +z 鼓起 */
function domeZ(R, zBase, depth, rings, segs){
  rings = rings || 16; segs = segs || 56;
  const g = geo();
  for(let i = 0; i <= rings; i++){
    const a = i/rings*Math.PI/2, ca = Math.cos(a), sa = Math.sin(a);
    for(let k = 0; k <= segs; k++){
      const th = k/segs*TAU, c = Math.cos(th), s = Math.sin(th);
      const x = R*ca*c, y = R*ca*s, z = zBase + depth*sa;
      let nx = ca*c/R, ny = ca*s/R, nz = sa/depth;
      const l = Math.hypot(nx, ny, nz) || 1;
      gv(g, x, y, z, nx/l, ny/l, nz/l, k/segs, i/rings);
    }
  }
  for(let i = 0; i < rings; i++) for(let k = 0; k < segs; k++){
    const a = i*(segs+1) + k, b = a+1, c = (i+1)*(segs+1) + k+1, d = (i+1)*(segs+1) + k;
    gquad(g, a, b, c, d);
  }
  return g;
}
/* 朝 +z 的矩形面片 */
function quadXY(w, h, u0, v0, u1, v1){
  u0 = u0 ?? 0; v0 = v0 ?? 0; u1 = u1 ?? 1; v1 = v1 ?? 1;
  const g = geo(); const hw = w/2, hh = h/2;
  const a = gv(g, -hw, -hh, 0, 0, 0, 1, u0, v0);
  const b = gv(g,  hw, -hh, 0, 0, 0, 1, u1, v0);
  const c = gv(g,  hw,  hh, 0, 0, 0, 1, u1, v1);
  const d = gv(g, -hw,  hh, 0, 0, 0, 1, u0, v1);
  gquad(g, a, b, c, d);
  return g;
}
/* 朝 -z 的矩形面片（从背面看 u 左→右） */
function quadXYBack(w, h){
  const g = geo(); const hw = w/2, hh = h/2;
  const a = gv(g,  hw, -hh, 0, 0, 0, -1, 0, 0);
  const b = gv(g, -hw, -hh, 0, 0, 0, -1, 1, 0);
  const c = gv(g, -hw,  hh, 0, 0, 0, -1, 1, 1);
  const d = gv(g,  hw,  hh, 0, 0, 0, -1, 0, 1);
  gquad(g, a, b, c, d);
  return g;
}
/* 朝 +y 的水平面片（XZ）：俯视（+y 往下看）u 沿 +x，v 沿 -z */
function quadXZ(w, d){
  const g = geo(); const hw = w/2, hd = d/2;
  const a = gv(g, -hw, 0,  hd, 0, 1, 0, 0, 0);
  const b = gv(g,  hw, 0,  hd, 0, 1, 0, 1, 0);
  const c = gv(g,  hw, 0, -hd, 0, 1, 0, 1, 1);
  const d2 = gv(g, -hw, 0, -hd, 0, 1, 0, 0, 1);
  gquad(g, a, b, c, d2);
  return g;
}
/* 朝 +x 面片 */
function quadFaceX(w, h){
  const g = geo(); const hw = w/2, hh = h/2;
  const a = gv(g, 0, -hh,  hw, 1, 0, 0, 0, 0);
  const b = gv(g, 0, -hh, -hw, 1, 0, 0, 1, 0);
  const c = gv(g, 0,  hh, -hw, 1, 0, 0, 1, 1);
  const d = gv(g, 0,  hh,  hw, 1, 0, 0, 0, 1);
  gquad(g, a, b, c, d);
  return g;
}
/* 朝 -x 面片（从左侧看 u 左→右：u=0 在 +z 侧） */
function quadFaceNX(w, h){
  const g = geo(); const hw = w/2, hh = h/2;
  const a = gv(g, 0, -hh, -hw, -1, 0, 0, 0, 0);
  const b = gv(g, 0, -hh,  hw, -1, 0, 0, 1, 0);
  const c = gv(g, 0,  hh,  hw, -1, 0, 0, 1, 1);
  const d = gv(g, 0,  hh, -hw, -1, 0, 0, 0, 1);
  gquad(g, a, b, c, d);
  return g;
}

/* ---------------- WebGL 工具 ---------------- */
function uploadGeo(gl, g){
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(g.v), gl.STATIC_DRAW);
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(g.idx), gl.STATIC_DRAW);
  const S = 8*4;
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, S, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, S, 12);
  gl.enableVertexAttribArray(2); gl.vertexAttribPointer(2, 2, gl.FLOAT, false, S, 24);
  gl.bindVertexArray(null);
  return { vao, count: g.idx.length, tris: g.idx.length / 3 };
}
function compileShader(gl, type, src, label, onFail){
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src); gl.compileShader(sh);
  if(!gl.getShaderParameter(sh, gl.COMPILE_STATUS)){
    const log = gl.getShaderInfoLog(sh);
    onFail('[shader ' + label + '] ' + log);
    const lines = src.split('\n').map((l, i) => String(i+1).padStart(4) + ' ' + l).join('\n');
    console.error(lines);
    throw new Error('shader compile failed: ' + label);
  }
  return sh;
}
function makeProg(gl, vsSrc, fsSrc, label, onFail){
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc, label + ' VS', onFail);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc, label + ' FS', onFail);
  const p = gl.createProgram();
  gl.attachShader(p, vs); gl.attachShader(p, fs); gl.linkProgram(p);
  if(!gl.getProgramParameter(p, gl.LINK_STATUS)){
    onFail('[link ' + label + '] ' + gl.getProgramInfoLog(p));
    throw new Error('link failed: ' + label);
  }
  return p;
}
/* 用 Canvas2D 画一张纹理（保持 alpha） */
function canvasTexture(gl, canvas, opt){
  opt = opt || {};
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  if(opt.mip !== false) gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, opt.mip === false ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  return tex;
}
