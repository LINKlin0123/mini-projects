"use strict";
/* =====================================================================
   shaders.js — 主渲染（PBR 机身）/ 摄影棚地面 / 实时取景（曝光成像）GLSL ES 3.00
   ===================================================================== */

const VS_MAIN = `#version 300 es
precision highp float;
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNrm;
layout(location=2) in vec2 aUV;
uniform mat4 uModel, uView, uProj;
uniform mat3 uNrm;
out vec3 vP; out vec3 vN; out vec2 vUV;
void main(){
  vec4 w = uModel * vec4(aPos, 1.0);
  vP = w.xyz;
  vN = normalize(uNrm * aNrm);
  vUV = aUV;
  gl_Position = uProj * uView * w;
}
`;

const GLSL_NOISE = `
float hash21(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.345); return fract(p.x*p.y); }
float vnoise(vec2 p){
  vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f);
  float a=hash21(i), b=hash21(i+vec2(1.0,0.0)), c=hash21(i+vec2(0.0,1.0)), d=hash21(i+vec2(1.0,1.0));
  return mix(mix(a,b,u.x), mix(c,d,u.x), u.y);
}
float fbm(vec2 p){
  float s=0.0, a=0.5;
  for(int i=0;i<4;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.3,9.1); a*=0.5; }
  return s;
}
`;

const FS_MAIN_A = `#version 300 es
precision highp float;
in vec3 vP; in vec3 vN; in vec2 vUV;
out vec4 o;
uniform vec3 uCam;
uniform int uMat;
uniform float uHover, uTime, uPower;
uniform sampler2D uScreen, uDecal;

const float PI = 3.14159265359;
` + GLSL_NOISE + `
/* ---------- 程序化摄影棚环境（柔光箱） ---------- */
float softbox(vec3 d, vec3 c, vec2 hs, float rough){
  float k = dot(d,c);
  if(k<=0.0) return 0.0;
  vec3 up = abs(c.y)<0.95 ? vec3(0.0,1.0,0.0) : vec3(1.0,0.0,0.0);
  vec3 rgt = normalize(cross(up,c));
  vec3 upv = cross(c,rgt);
  vec2 q = vec2(dot(d,rgt), dot(d,upv))/max(k,0.25);
  float m = max(abs(q.x)/hs.x, abs(q.y)/hs.y);
  float soft = 0.10 + rough*1.05;
  return 1.0 - smoothstep(0.9, 1.0+soft, m);
}
vec3 envMap(vec3 d, float rough){
  vec3 col = mix(vec3(0.12,0.12,0.13), vec3(0.52,0.54,0.57), smoothstep(-0.35,0.65,d.y));
  col = mix(col, vec3(0.82,0.83,0.86), smoothstep(0.45,1.0,d.y));
  col += softbox(d, normalize(vec3(-0.45,0.72,0.52)), vec2(0.34,0.24), rough) * vec3(1.0,0.96,0.90) * 2.6;
  col += softbox(d, normalize(vec3(0.82,0.30,0.42)), vec2(0.22,0.46), rough) * vec3(0.82,0.88,1.0) * 1.2;
  col += softbox(d, normalize(vec3(0.10,0.55,-0.83)), vec2(0.85,0.12), rough) * vec3(1.0,0.98,0.95) * 1.5;
  return col;
}
/* ---------- PBR ---------- */
vec3 evalL(vec3 N, vec3 V, vec3 L, vec3 lc, vec3 alb, vec3 F0, float rough, float metal){
  float nl = max(dot(N,L), 0.0);
  if(nl<=0.0) return vec3(0.0);
  vec3 H = normalize(L+V);
  float nh = max(dot(N,H), 0.0);
  float vh = max(dot(V,H), 0.0);
  float nv = max(dot(N,V), 1e-4);
  float a = rough*rough, a2 = a*a;
  float dn = nh*nh*(a2-1.0)+1.0;
  float D = a2/(PI*dn*dn+1e-7);
  float k = (rough+1.0)*(rough+1.0)/8.0;
  float G = (nl/(nl*(1.0-k)+k)) * (nv/(nv*(1.0-k)+k));
  vec3 F = F0 + (vec3(1.0)-F0)*pow(1.0-vh, 5.0);
  vec3 specB = D*G*F/(4.0*nl*nv+1e-4);
  vec3 diffB = alb*(1.0-metal)/PI*(vec3(1.0)-F);
  return lc*nl*(diffB+specB);
}
vec3 shade(vec3 N, vec3 V, vec3 alb, float rough, float metal){
  vec3 F0 = mix(vec3(0.04), alb, metal);
  vec3 c = vec3(0.0);
  c += evalL(N,V, normalize(vec3(-0.45,0.72,0.52)), vec3(1.0,0.97,0.92)*3.1, alb, F0, rough, metal);
  c += evalL(N,V, normalize(vec3(0.82,0.30,0.42)),  vec3(0.80,0.88,1.0)*0.85, alb, F0, rough, metal);
  c += evalL(N,V, normalize(vec3(0.20,0.55,-0.82)), vec3(1.0,0.98,0.95)*1.35, alb, F0, rough, metal);
  c += alb*(1.0-metal)*envMap(N, 1.0)*0.40;
  vec3 R = reflect(-V,N);
  float nv = clamp(dot(N,V), 0.0, 1.0);
  vec3 F = F0 + (max(vec3(1.0-rough), F0)-F0)*pow(1.0-nv,5.0);
  c += envMap(R, rough)*F*0.55;
  return c;
}
vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }

void main(){
  vec3 N = normalize(vN);
  vec3 V = normalize(uCam - vP);

  /* 5 后屏 LCD */
  if(uMat==5){
    vec3 sc = texture(uScreen, vUV).rgb;
    vec3 c = sc * (0.015 + 0.985*uPower);
    vec3 R = reflect(-V,N);
    c += envMap(R, 0.06) * 0.045;
    o = vec4(c, 1.0); return;
  }
  /* 6 丝印 / 贴花（alpha blend） */
  if(uMat==6){
    vec4 t = texture(uDecal, vUV);
    if(t.a < 0.03) discard;
    float lit = 0.62 + 0.50*max(dot(N, normalize(vec3(-0.45,0.72,0.52))), 0.0);
    o = vec4(t.rgb*lit, t.a); return;
  }
  /* 3 镜头玻璃（镀膜彩反） */
  if(uMat==3){
    float nv = clamp(dot(N,V), 0.0, 1.0);
    vec3 R = reflect(-V,N);
    vec3 env = envMap(R, 0.05);
    float f = pow(1.0-nv, 3.0);
    vec3 irid = 0.5 + 0.5*cos(6.2831*((1.0-nv)*1.7 + vec3(0.0,0.33,0.67)));
    vec3 base = vec3(0.006,0.010,0.022);
    vec3 c = base + env*(0.10+0.62*f)*mix(vec3(1.0),irid,0.65) + irid*f*0.10;
    c = c/(1.0+c*0.6);
    c = pow(c, vec3(1.0/2.2));
    o = vec4(c,1.0); return;
  }
  /* 15 CMOS 传感器 */
  if(uMat==15){
    vec3 irid = 0.5 + 0.5*cos(6.2831*((vUV.x*0.55 + vUV.y*0.85)*1.35 + vec3(0.0,0.33,0.67)));
    vec3 c = mix(vec3(0.025,0.045,0.15), irid*0.56, 0.74);
    c *= 0.52 + 0.48*smoothstep(0.15,0.9,vUV.y);
    vec2 gg = abs(fract(vUV*vec2(90.0,60.0))-0.5);
    c *= 1.0 - 0.12*smoothstep(0.40,0.5,max(gg.x,gg.y));
    vec3 R = reflect(-V,N);
    c += envMap(R, 0.08)*0.20;
    o = vec4(clamp(c,0.0,1.0),1.0); return;
  }
  /* 13 LED */
  if(uMat==13){
    vec3 c = uPower>0.5 ? vec3(0.95,0.65,0.16)*1.3 : vec3(0.03,0.03,0.03);
    o = vec4(c,1.0); return;
  }
  /* 14 EVF 目镜玻璃 */
  if(uMat==14){
    float nv = clamp(dot(N,V), 0.0, 1.0);
    vec3 R = reflect(-V,N);
    vec3 c = vec3(0.005,0.007,0.012) + envMap(R, 0.05)*(0.05+0.30*pow(1.0-nv,2.5));
    vec2 dd = abs(vUV-0.5);
    c += vec3(0.08,0.30,0.24)*smoothstep(0.30,0.02,max(dd.x,dd.y))*0.35;
    o = vec4(c,1.0); return;
  }

  vec3 albedo = vec3(0.5); float rough = 0.5; float metal = 0.0; vec3 emis = vec3(0.0);
  if(uMat==0){ albedo=vec3(0.055,0.057,0.062); rough=0.42; float g=vnoise(vUV*vec2(240.0,200.0)); rough+=(g-0.5)*0.10; }
  else if(uMat==1){
    albedo=vec3(0.030,0.031,0.034); rough=0.80;
    float g=vnoise(vUV*vec2(150.0,120.0)); albedo*=0.72+0.56*g;
    float peb=sin(vUV.x*640.0)*sin(vUV.y*560.0); albedo*=0.90+0.14*peb;
  }
  else if(uMat==2){
    albedo=vec3(0.76,0.77,0.79); metal=0.95; rough=0.24;
    float br=vnoise(vec2(vUV.x*180.0, vUV.y*4.0)); rough+=(br-0.5)*0.18; albedo*=0.90+0.20*br;
  }
  else if(uMat==7){ albedo=vec3(0.072,0.074,0.080); rough=0.40; metal=0.25; float g=vnoise(vUV*260.0); albedo*=0.88+0.24*g; }
  else if(uMat==8){ albedo=vec3(0.012,0.012,0.014); rough=0.86; }
  else if(uMat==9){ albedo=vec3(0.66,0.09,0.07); rough=0.36; }
  else if(uMat==10){ albedo=vec3(0.86,0.86,0.84); rough=0.50; }
  else if(uMat==11){ albedo=vec3(0.040,0.042,0.046); rough=0.50; }
  else if(uMat==12){
    albedo=vec3(0.028,0.029,0.032); rough=0.82;
    float rd=0.5+0.5*sin(vUV.x*6.2831*46.0);
    albedo*=0.52+0.70*rd;
  }
  else if(uMat==16){ albedo=vec3(0.80,0.26,0.05); rough=0.38; }
  else if(uMat==17){ albedo=vec3(0.034,0.035,0.038); rough=0.62; }
  else if(uMat==18){ albedo=vec3(0.55,0.56,0.58); metal=0.92; rough=0.30; }
  else if(uMat==19){ albedo=vec3(0.60,0.60,0.58); rough=0.42; }

  vec3 c = shade(N,V,albedo,rough,metal) + emis;
  if(uHover>0.001){
    float rim = pow(1.0-clamp(dot(N,V),0.0,1.0), 2.0);
    c += vec3(1.0,0.42,0.10)*uHover*(0.06+0.36*rim);
  }
  c = aces(c);
  c = pow(c, vec3(1.0/2.2));
  o = vec4(c,1.0);
}
`;

/* ---------- 摄影棚地面 / 网格 / 接触阴影 ---------- */
const VS_BG = `#version 300 es
precision highp float;
void main(){
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  gl_Position = vec4(p*2.0-1.0, 0.999, 1.0);
}
`;
const FS_BG = `#version 300 es
precision highp float;
out vec4 o;
uniform vec3 uCam, uRight, uUp, uFwd;
uniform vec2 uRes;
uniform float uTan, uAspect, uLensLen;
float lineMask(float v, float st){
  float f = abs(fract(v/st-0.5)-0.5)*st;
  float aa = fwidth(v)*0.85 + 1e-5;
  return 1.0 - smoothstep(0.0, aa, f);
}
float sdRBox(vec2 p, vec2 b, float r){
  vec2 q = abs(p)-b+r;
  return length(max(q,0.0)) + min(max(q.x,q.y),0.0) - r;
}
void main(){
  vec2 ndc = gl_FragCoord.xy/uRes*2.0-1.0;
  vec3 rd = normalize(uFwd + uRight*ndc.x*uTan*uAspect + uUp*ndc.y*uTan);
  vec3 col = vec3(0.9255,0.9176,0.8941);
  if(rd.y < -1e-4){
    float t = -uCam.y/rd.y;
    vec3 p = uCam + rd*t;
    float fade = 1.0 - smoothstep(700.0, 1600.0, length(p.xz - vec2(0.0,30.0)));
    float g1 = max(lineMask(p.x,10.0), lineMask(p.z,10.0));
    float g2 = max(lineMask(p.x,50.0), lineMask(p.z,50.0));
    col = mix(col, vec3(0.815,0.807,0.783), g1*fade*0.55);
    col = mix(col, vec3(0.735,0.727,0.703), g2*fade*0.65);
    vec2 q = p.xz - vec2(0.0, 4.0);
    float d = sdRBox(q, vec2(68.0, 58.0), 16.0);
    float sh = 1.0 - smoothstep(-6.0, 52.0, d);
    float core = 1.0 - smoothstep(-12.0, 16.0, d);
    col = mix(col, vec3(0.30,0.30,0.30), (sh*0.22 + core*0.22)*fade);
    if(uLensLen > 0.5){
      vec2 lp = p.xz - vec2(8.0, 30.0 + uLensLen*0.5);
      float ld = sdRBox(lp, vec2(34.0, uLensLen*0.5 + 22.0), 24.0);
      float lsh = 1.0 - smoothstep(-8.0, 40.0, ld);
      col = mix(col, vec3(0.30,0.30,0.30), lsh*0.15*fade);
    }
  }
  o = vec4(col,1.0);
}
`;

/* ---------- 10 类程序化场景（实时取景 / 成片） ---------- */
const GLSL_SCENES = `
vec3 photoScene(vec2 q, int s){
  float t = q.y;
  if(s==0){ /* 日落海边 */
    vec3 top=vec3(0.17,0.13,0.38), mid=vec3(0.95,0.40,0.28), low=vec3(1.0,0.72,0.35);
    vec3 sky = mix(low, mid, smoothstep(0.50,0.60,t));
    sky = mix(sky, top, smoothstep(0.58,0.98,t));
    float cl = fbm(vec2(q.x*3.0+2.0, q.y*11.0));
    sky = mix(sky, vec3(1.0,0.63,0.45), smoothstep(0.52,0.78,cl)*0.35*smoothstep(0.52,0.66,t));
    vec2 sp = q - vec2(0.52,0.547);
    float sd = length(sp*vec2(1.0,1.35));
    vec3 sun = vec3(1.0,0.86,0.55) * (smoothstep(0.105,0.085,sd)*1.2 + exp(-sd*22.0)*0.5);
    if(t<0.48){
      float yy = (0.48-t)/0.48;
      vec3 sea = mix(vec3(0.95,0.42,0.28), vec3(0.10,0.09,0.22), smoothstep(0.0,0.55,yy));
      float wv = fbm(vec2(q.x*18.0, yy*26.0));
      float refl = exp(-pow(abs(q.x-0.52)*(6.0+yy*10.0), 1.6)) * smoothstep(0.35,0.75,wv) * (1.0-yy*0.6);
      sea = mix(sea, vec3(1.0,0.72,0.42), refl*0.85);
      sea += vec3(1.0,0.80,0.5)*0.55*exp(-yy*22.0)*exp(-pow((q.x-0.52)*4.5,2.0));
      return sea;
    }
    return sky + sun*step(0.50,t);
  }
  if(s==1){ /* 晴天海边 */
    vec3 sky = mix(vec3(0.86,0.93,0.97), vec3(0.32,0.62,0.90), smoothstep(0.42,1.0,t));
    float cl = fbm(vec2(q.x*3.5+4.3, q.y*8.0));
    sky = mix(sky, vec3(1.0,1.0,0.98), smoothstep(0.55,0.80,cl)*0.55*smoothstep(0.55,0.9,t));
    vec2 sd = q - vec2(0.74,0.80);
    sky += vec3(1.0,0.96,0.85)*exp(-length(sd)*18.0)*0.45;
    if(t<0.58){
      float yy = (0.58-t)/0.58;
      vec3 sea = mix(vec3(0.12,0.58,0.72), vec3(0.03,0.25,0.46), smoothstep(0.0,0.75,yy));
      float wv = fbm(vec2(q.x*26.0+3.0, yy*30.0));
      sea = mix(sea, vec3(0.86,0.95,0.96), smoothstep(0.62,0.80,wv)*(1.0-yy)*0.55);
      sea += vec3(1.0,0.95,0.8)*0.35*exp(-yy*12.0)*exp(-pow((q.x-0.74)*3.5,2.0));
      float beach = smoothstep(0.22, 0.08, t + (fbm(vec2(q.x*8.0,3.0))-0.5)*0.12);
      sea = mix(sea, vec3(0.93,0.84,0.64), beach);
      return sea;
    }
    return sky;
  }
  if(s==2){ /* 雪山 */
    vec3 sky = mix(vec3(0.93,0.95,0.98), vec3(0.42,0.62,0.86), smoothstep(0.50,1.0,t));
    float h = 0.52 + 0.20*sin(q.x*6.0+0.7) + 0.10*sin(q.x*14.0+1.9) + 0.05*sin(q.x*31.0);
    h += 0.14*fbm(vec2(q.x*4.5, 1.3));
    if(t < h){
      float dpt = h-t;
      float sn = fbm(vec2(q.x*22.0, t*22.0));
      vec3 mount = mix(vec3(0.70,0.79,0.90), vec3(0.97,0.98,1.0), smoothstep(0.30,0.68,sn));
      mount = mix(mount, vec3(0.42,0.53,0.72), smoothstep(0.0,0.07,dpt)*0.55);
      mount = mix(mount, vec3(0.28,0.32,0.42), smoothstep(0.55,0.78,fbm(vec2(q.x*13.0+5.0,t*13.0)))*(1.0-smoothstep(0.0,0.25,h-t)));
      return mount;
    }
    return sky;
  }
  if(s==3){ /* 几何构成（棚拍静物） */
    vec3 c = vec3(0.93,0.89,0.80);
    c = mix(c, vec3(0.95,0.36,0.16), smoothstep(0.225,0.218, length(q-vec2(0.34,0.58))));
    vec2 p2 = q - vec2(0.70,0.36);
    float a=0.5; vec2 r2 = vec2(cos(a)*p2.x - sin(a)*p2.y, sin(a)*p2.x + cos(a)*p2.y);
    vec2 b2 = abs(r2) - vec2(0.17,0.17);
    c = mix(c, vec3(0.08,0.14,0.32), 1.0-smoothstep(0.0,0.006, max(b2.x,b2.y)));
    float bar = (1.0-smoothstep(0.0,0.006,abs(q.y-0.18)-0.055))*smoothstep(0.08,0.09,q.x)*(1.0-smoothstep(0.68,0.69,q.x));
    c = mix(c, vec3(0.05,0.32,0.33), bar);
    c = mix(c, vec3(0.98,0.78,0.20), smoothstep(0.085,0.078, length(q-vec2(0.80,0.80))));
    return c;
  }
  if(s==5){ /* 森林 */
    vec3 sky = mix(vec3(0.86,0.91,0.84), vec3(0.60,0.74,0.58), smoothstep(0.35,1.0,t));
    float h1 = 0.26 + 0.10*fbm(vec2(q.x*4.0,1.0));
    if(t < h1){
      float n = fbm(vec2(q.x*9.0, t*7.0));
      vec3 g = mix(vec3(0.30,0.39,0.23), vec3(0.18,0.27,0.17), n);
      g = mix(g, vec3(0.24,0.37,0.22), smoothstep(0.3,0.7,n));
      return g;
    }
    float tr = q.x*13.0; float idx = floor(tr);
    float th = 0.50 + 0.30*hash21(vec2(idx,3.0));
    if(t < th){
      float wf = fract(tr);
      float trunk = 1.0 - smoothstep(0.30,0.42,abs(wf-0.5));
      vec3 tree = mix(vec3(0.16,0.26,0.17), vec3(0.28,0.42,0.26), fbm(vec2(idx*2.0,t*3.0)));
      tree = mix(tree, vec3(0.10,0.16,0.11), trunk*0.7);
      tree = mix(tree, sky, smoothstep(h1, th, t)*0.35);
      return tree;
    }
    return sky;
  }
  if(s==6){ /* 沙漠沙丘 */
    vec3 sky = mix(vec3(0.96,0.86,0.66), vec3(0.72,0.83,0.94), smoothstep(0.45,1.0,t));
    vec2 sp = q - vec2(0.72,0.78);
    sky += vec3(1.0,0.94,0.78)*smoothstep(0.07,0.05,length(sp))*0.9;
    float h2 = 0.55 + 0.10*sin(q.x*3.0+3.0);
    if(t < h2){
      return mix(vec3(0.92,0.76,0.48), vec3(0.97,0.86,0.62), t/h2);
    }
    float h1 = 0.34 + 0.14*sin(q.x*4.0+1.2) + 0.06*fbm(vec2(q.x*6.0,1.0));
    if(t < h1){
      vec3 dune = mix(vec3(0.86,0.66,0.36), vec3(0.95,0.80,0.52), t/h1);
      dune = mix(dune, vec3(0.72,0.50,0.28), smoothstep(0.12,0.0,t-(h1-0.12)));
      return dune;
    }
    return sky;
  }
  if(s==7){ /* 极光夜 */
    vec3 sky = mix(vec3(0.03,0.05,0.12), vec3(0.01,0.02,0.05), t);
    vec2 gi = floor(q*vec2(110.0,110.0));
    sky += vec3(0.9,0.95,1.0)*step(0.992,hash21(gi))*0.8*smoothstep(0.35,0.8,t);
    float ay = 0.62 + 0.10*sin(q.x*6.0) + 0.06*fbm(vec2(q.x*8.0,t*3.0));
    float band = exp(-abs(t-ay)*7.0);
    vec3 aur = mix(vec3(0.15,0.85,0.55), vec3(0.55,0.30,0.85), smoothstep(0.2,0.9,q.x));
    sky += aur*band*0.55*smoothstep(0.3,0.7,t);
    float mh = 0.16 + 0.10*fbm(vec2(q.x*5.0,1.0));
    if(t < mh) sky = vec3(0.02,0.03,0.05);
    return sky;
  }
  if(s==8){ /* 田野乡间 */
    vec3 sky = mix(vec3(0.93,0.96,0.99), vec3(0.36,0.62,0.92), smoothstep(0.44,1.0,t));
    sky += vec3(1.0,0.95,0.82)*smoothstep(0.065,0.052,length(q-vec2(0.72,0.82)))*0.9;
    float cl = fbm(vec2(q.x*3.5+4.3, q.y*8.0));
    sky = mix(sky, vec3(1.0), smoothstep(0.56,0.80,cl)*0.45*smoothstep(0.58,0.92,t));
    float hz = 0.44;
    if(t < hz){
      float dpt = hz - t;
      float persp = 0.055 + dpt*1.35;
      float band = floor((q.x - 0.5) / persp * 3.2 + 0.5);
      float id = mod(band + 64.0, 4.0);
      vec3 fc = id<0.5 ? vec3(0.45,0.63,0.30) : id<1.5 ? vec3(0.86,0.72,0.34) : id<2.5 ? vec3(0.32,0.51,0.28) : vec3(0.70,0.56,0.36);
      fc *= 0.84 + 0.26*(1.0 - dpt/hz);
      float ridge = smoothstep(0.44,0.50,abs(fract(dpt*22.0/(0.22+dpt))-0.5));
      fc *= 1.0 - 0.10*ridge;
      float trees = smoothstep(0.085, 0.015, dpt + 0.018*sin(q.x*46.0) + 0.012*sin(q.x*23.0+1.0));
      fc = mix(fc, vec3(0.19,0.33,0.21), trees);
      return fc;
    }
    return sky;
  }
  if(s==9){ /* 樱花 */
    vec3 sky = mix(vec3(0.985,0.94,0.94), vec3(0.90,0.82,0.90), smoothstep(0.35,1.0,t));
    float n1 = fbm(q*vec2(4.2,4.6)+vec2(1.7,3.1));
    float n2 = fbm(q*vec2(9.0,9.5)+vec2(4.2,0.6));
    float canopy = smoothstep(0.46,0.60,n1)*smoothstep(0.42,0.56,t);
    vec3 c = mix(sky, mix(vec3(0.99,0.84,0.88), vec3(0.95,0.66,0.75), smoothstep(0.35,0.8,n2)), canopy);
    c = mix(c, vec3(1.0,0.95,0.96), smoothstep(0.62,0.78,n2)*canopy*0.55);
    c = mix(c, vec3(0.94,0.88,0.90), smoothstep(0.16,0.02,t+0.03*n1));
    vec2 A=vec2(0.04,0.0), B=vec2(0.40,0.74);
    vec2 pa=q-A, ba=B-A; float h=clamp(dot(pa,ba)/dot(ba,ba),0.0,1.0);
    float bw = 0.024*(1.0-0.72*h)+0.004;
    float br = smoothstep(bw, bw*0.45, length(pa-ba*h));
    vec2 A2=vec2(0.25,0.42), B2=vec2(0.72,0.60);
    vec2 pa2=q-A2, ba2=B2-A2; float h2=clamp(dot(pa2,ba2)/dot(ba2,ba2),0.0,1.0);
    float bw2 = 0.014*(1.0-0.72*h2)+0.003;
    br = max(br, smoothstep(bw2, bw2*0.45, length(pa2-ba2*h2)));
    c = mix(c, vec3(0.22,0.13,0.14), br*0.92);
    for(int k=0;k<2;k++){
      float sc = 10.0 + float(k)*7.0;
      vec2 gg = q*sc + vec2(float(k)*3.7, float(k)*1.3);
      vec2 cell = floor(gg); vec2 f = fract(gg)-0.5;
      float rnd = hash21(cell + float(k)*17.0);
      if(rnd > 0.52){
        vec2 off = vec2(hash21(cell+5.1), hash21(cell+9.3)) - 0.5;
        float rr = 0.10 + 0.12*hash21(cell+2.7);
        float dd = length(f - off*0.55);
        float petal = smoothstep(rr, rr*0.30, dd);
        c = mix(c, mix(vec3(1.0,0.90,0.93), vec3(1.0,0.74,0.82), hash21(cell+13.0)), petal*0.92);
      }
    }
    return c;
  }
  /* s==4 夜景城市 */
  vec3 sky = mix(vec3(0.05,0.07,0.16), vec3(0.01,0.02,0.06), smoothstep(0.3,1.0,t));
  float st = step(0.994, hash21(floor(q*vec2(120.0,120.0))));
  vec3 c = sky + st*0.9*smoothstep(0.5,0.95,t);
  c += vec3(0.95,0.97,1.0)*smoothstep(0.085,0.075,length(q-vec2(0.76,0.78)))*0.9;
  float colx = q.x*11.0;
  float idx = floor(colx);
  float hh = 0.18 + 0.32*hash21(vec2(idx, 7.0));
  if(t < hh){
    c = vec3(0.02,0.025,0.05);
    vec2 wc = vec2(fract(colx*3.0), t*36.0);
    vec2 wi = floor(wc); vec2 wf = fract(wc);
    float lit = step(0.45, hash21(wi + idx*13.0));
    float win = (1.0-smoothstep(0.30,0.38,abs(wf.x-0.5)))*(1.0-smoothstep(0.25,0.33,abs(wf.y-0.5)));
    c += vec3(1.0,0.72,0.30)*lit*win*0.8;
  }
  return c;
}
/* 主体（对焦平面）遮罩：控制景深模糊混合 */
float subjMask(vec2 q, int s){
  vec2 d = (q - vec2(0.5,0.46)) * vec2(1.0, 1.28);
  float m = smoothstep(0.30, 0.15, length(d));
  return m;
}
`;

const VS_LV = `#version 300 es
precision highp float;
void main(){
  vec2 p = vec2(float((gl_VertexID<<1)&2), float(gl_VertexID&2));
  gl_Position = vec4(p*2.0-1.0, 0.0, 1.0);
}
`;
const FS_LV = `#version 300 es
precision highp float;
out vec4 o;
uniform vec2 uRes;
uniform int uScene, uLook;
uniform float uGain, uBlur, uNoise, uZoom, uFlash, uDro, uSeed;
uniform vec3 uTint;
` + GLSL_NOISE + GLSL_SCENES + `
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 q = (uv - 0.5) * uZoom + 0.5;
  vec3 sharp = photoScene(q, uScene);
  if(uBlur > 0.01){
    float rad = 0.004 + 0.052 * uBlur;
    vec3 acc = vec3(0.0);
    for(int i = 0; i < 8; i++){
      float a = float(i) * 0.7854 + 0.39;
      vec2 off = vec2(cos(a), sin(a)) * rad;
      acc += photoScene(q + off, uScene);
      acc += photoScene(q + off * 0.5, uScene);
    }
    acc /= 16.0;
    float m = subjMask(q, uScene);
    sharp = mix(acc, sharp, m);
  }
  vec3 c = sharp * uGain;
  if(uFlash > 0.5){
    float cr = length(q - vec2(0.5,0.48));
    c *= 1.0 + 0.42 * exp(-cr*cr*5.5);
  }
  c *= uTint;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  if(uLook == 4) c = vec3(l);
  else if(uLook == 1) c = mix(vec3(l), c, 1.24);
  else if(uLook == 2){ c = mix(vec3(l), c, 0.95); c += vec3(0.022,0.012,0.0)*l; }
  else if(uLook == 3) c = mix(vec3(l), c, 0.80);
  c = (c - 0.5) * 1.04 + 0.5;
  c = mix(c, pow(max(c, 0.0), vec3(0.80)), uDro * 0.5);
  c = clamp(c, 0.0, 1.0);
  vec2 px = uv * uRes + uSeed;
  float n1 = hash21(px) - 0.5;
  float n2 = hash21(px.yx * 1.31 + 19.7) - 0.5;
  c += vec3(n1, n1*0.55 + n2*0.45, n2) * uNoise * (0.45 + 0.85 * (1.0 - l));
  c *= 1.0 - 0.20 * pow(length(uv - 0.5) * 1.25, 2.4);
  o = vec4(clamp(c, 0.0, 1.0), 1.0);
}
`;
