// 滑伴 · 鏡頭姿勢辨識（全部在手機上算，不上傳影像）
// MediaPipe Pose Landmarker：33 個身體點（含腳跟、腳尖）＋ 公尺單位的 3D 世界座標。
// 防抖：One Euro 濾波（虛擬偶像專案用過的同一套，慢動作穩、快動作不延遲）。
import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
import { angleAt, v3 } from './rig.js';

export const LM = { nose: 0, earL: 7, earR: 8, shL: 11, shR: 12, elL: 13, elR: 14, wrL: 15, wrR: 16,
  hipL: 23, hipR: 24, kneeL: 25, kneeR: 26, ankleL: 27, ankleR: 28, heelL: 29, heelR: 30, toeL: 31, toeR: 32 };

export class OneEuro {
  constructor(minCut = 1.2, beta = 0.02, dCut = 1) { Object.assign(this, { minCut, beta, dCut }); this.x = null; }
  static a(cut, dt) { const r = 2 * Math.PI * cut * dt; return r / (r + 1); }
  f(x, t) {
    if (this.x === null) { this.x = x.slice(); this.dx = x.map(() => 0); this.t = t; return this.x.slice(); }
    const dt = Math.max(t - this.t, 1e-3); this.t = t;
    const ad = OneEuro.a(this.dCut, dt);
    for (let i = 0; i < x.length; i++) {
      this.dx[i] = ad * (x[i] - this.x[i]) / dt + (1 - ad) * this.dx[i];
      const a = OneEuro.a(this.minCut + this.beta * Math.abs(this.dx[i]), dt);
      this.x[i] = a * x[i] + (1 - a) * this.x[i];
    }
    return this.x.slice();
  }
  reset() { this.x = null; }
}

let _landmarker = null, _mode = null;
export async function loadPose({ model = 'lite', mode = 'VIDEO' } = {}) {
  if (_landmarker && _mode === model + mode) return _landmarker;
  const files = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe', import.meta.url).href);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: new URL(`../vendor/mediapipe/pose_landmarker_${model}.task`, import.meta.url).href, delegate },
    runningMode: mode, numPoses: 1, minPoseDetectionConfidence: 0.5, minPosePresenceConfidence: 0.5, minTrackingConfidence: 0.5,
  });
  try { _landmarker = await PoseLandmarker.createFromOptions(files, opts('GPU')); }
  catch (e) { console.warn('GPU 失敗，改用 CPU', e); _landmarker = await PoseLandmarker.createFromOptions(files, opts('CPU')); }
  _mode = model + mode;
  return _landmarker;
}

// 把一格偵測結果轉成：2D（畫面比例）＋ 3D（公尺、Y 向上）＋ 指標
export class PoseTracker {
  constructor() { this.aspect = 1; this.f2 = new OneEuro(1.5, 0.05); this.f3 = new OneEuro(1.2, 0.03); this.last = null; this.groundY = null; }
  reset() { this.f2.reset(); this.f3.reset(); this.last = null; this.groundY = null; }
  push(result, tMs) {
    const lm = result?.landmarks?.[0], wl = result?.worldLandmarks?.[0];
    if (!lm || !wl) { this.last = null; return null; }
    const t = tMs / 1000;
    const flat2 = this.f2.f(lm.flatMap((p) => [p.x, p.y]), t);
    const flat3 = this.f3.f(wl.flatMap((p) => [p.x, -p.y, -p.z]), t);
    const p2 = [], p3 = [], vis = [];
    for (let i = 0; i < 33; i++) { p2.push([flat2[2 * i], flat2[2 * i + 1]]); p3.push([flat3[3 * i], flat3[3 * i + 1], flat3[3 * i + 2]]); vis.push(lm[i].visibility ?? 1); }
    const frame = { t, p2, p3, vis, m: metrics(p2, p3, vis, this.aspect) };
    this.last = frame;
    return frame;
  }
}

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, ((a[2] ?? 0) + (b[2] ?? 0)) / 2];
const hdist = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);

// ── 從身體點算教練要看的指標 ──
export function metrics(p2, P, vis, aspect) {
  const g = (k) => P[LM[k]];
  const v = (k) => vis[LM[k]];
  const shL = g('shL'), shR = g('shR'), hipL = g('hipL'), hipR = g('hipR');
  const shM = mid(shL, shR), hipM = mid(hipL, hipR);
  const kneeAngL = angleAt(hipL, g('kneeL'), g('ankleL'));
  const kneeAngR = angleAt(hipR, g('kneeR'), g('ankleR'));
  const kneeFlexL = 180 - kneeAngL, kneeFlexR = 180 - kneeAngR;
  const torso = v3.sub(shM, hipM);
  const torsoLean = Math.acos(Math.max(-1, Math.min(1, torso[1] / v3.len(torso)))) * 180 / Math.PI;
  const hipAngL = angleAt(shL, hipL, g('kneeL')), hipAngR = angleAt(shR, hipR, g('kneeR'));
  const hipFlex = 180 - (hipAngL + hipAngR) / 2;
  const shW = v3.len(v3.sub(shL, shR));
  const ankleGap = hdist(g('ankleL'), g('ankleR'));
  const stance = ankleGap / shW;
  // 身體的「前」與頭轉向
  const right = v3.sub(shR, shL);
  const fwd = v3.norm(v3.cross([0, 1, 0], right));
  const earM = mid(g('earL'), g('earR'));
  const face = v3.sub(g('nose'), earM);
  const fH = v3.norm([face[0], 0, face[2]]), bH = v3.norm([fwd[0], 0, fwd[2]]);
  let headYaw = Math.atan2(v3.cross(bH, fH)[1], v3.dot(bH, fH)) * 180 / Math.PI;  // 正 = 往自己左邊轉
  // 臉朝向鏡頭的角度（0° = 正對手機）：手機放在板頭前方時，「看前進方向」= 看手機
  // 用 2D 估（頭部簡化模型：耳朵在左右 ±7.5cm、鼻子在耳線前約 10cm → tanθ ≈ 1.5 × 鼻子偏移 ÷ 兩耳距離）
  // 鼻子看不到（visibility < 0.5）= 背對手機
  const asp = aspect || 1;
  const earMx = (p2[LM.earL][0] + p2[LM.earR][0]) / 2;
  const noseOff = Math.abs(p2[LM.nose][0] - earMx) * asp;
  const earSpan2 = Math.abs(p2[LM.earL][0] - p2[LM.earR][0]) * asp;
  const faceCam = v('nose') < 0.5 ? 180 : Math.atan2(1.5 * noseOff, earSpan2) * 180 / Math.PI;
  const headPitch = Math.atan2(face[1], Math.hypot(face[0], face[2])) * 180 / Math.PI;
  // 重心在兩腳之間的位置（0 = 左腳、1 = 右腳）
  const aL = g('ankleL'), aR = g('ankleR');
  const ax = v3.sub(aR, aL); const axl = Math.max(1e-6, ax[0] * ax[0] + ax[2] * ax[2]);
  const center = ((hipM[0] - aL[0]) * ax[0] + (hipM[2] - aL[2]) * ax[2]) / axl;
  // 頭在兩腳之間的位置（tic-tac：頭保持在板子中間上方）
  const nose = g('nose');
  const headCenter = ((nose[0] - aL[0]) * ax[0] + (nose[2] - aL[2]) * ax[2]) / axl;
  // 膝蓋往外：兩膝距離 ÷ 兩踝距離（≥ 1 表示膝蓋沒有往內夾）
  const kneeGap = hdist(g('kneeL'), g('kneeR')) / Math.max(0.05, ankleGap);
  // 肩線方向（水平面，度）：tic-tac 左右轉身計數用
  const shYaw = Math.atan2(right[2], right[0]) * 180 / Math.PI;
  const shoulderTilt = Math.asin(Math.max(-1, Math.min(1, (shL[1] - shR[1]) / shW))) * 180 / Math.PI;
  // 手臂張開程度：手腕離身體中線的水平距離 / 肩寬
  const armSpread = (hdist(g('wrL'), hipM) + hdist(g('wrR'), hipM)) / 2 / shW;
  // 肩線和兩腳連線是否平行（站上板子時肩膀要跟板子同方向）
  const feetDir = v3.norm([ax[0], 0, ax[2]]), shDir = v3.norm([right[0], 0, right[2]]);
  const shoulderAlign = Math.acos(Math.min(1, Math.abs(v3.dot(feetDir, shDir)))) * 180 / Math.PI;
  // 2D：全身是否入鏡、身高（畫面比例）、腳在畫面中的高度（跳起偵測用）
  // 側面拍時遠側的關節會被擋住 → 每一對（左右）只要有一邊看得到就算
  const pairVis = (a, b) => Math.max(v(a), v(b));
  const visMin = Math.min(v('nose'), pairVis('shL', 'shR'), pairVis('hipL', 'hipR'), pairVis('kneeL', 'kneeR'), pairVis('ankleL', 'ankleR'));
  const inFrame = (k) => p2[LM[k]][1] < 0.985 && p2[LM[k]][1] > 0.005 && p2[LM[k]][0] > 0.005 && p2[LM[k]][0] < 0.995;
  const fullBody = visMin > 0.5 && inFrame('nose') && (inFrame('ankleL') || inFrame('ankleR')) &&
    (Math.max(p2[LM.ankleL][1], p2[LM.ankleR][1]) - p2[LM.nose][1]) > 0.25;
  const bodyH2 = Math.max(p2[LM.ankleL][1], p2[LM.ankleR][1]) - p2[LM.nose][1];
  const feetY2 = (p2[LM.ankleL][1] + p2[LM.ankleR][1]) / 2;
  const hipY2 = (p2[LM.hipL][1] + p2[LM.hipR][1]) / 2;
  const kneeLevel2 = Math.abs(p2[LM.kneeL][1] - p2[LM.kneeR][1]);
  return {
    kneeFlexL, kneeFlexR, kneeFlex: (kneeFlexL + kneeFlexR) / 2, hipFlex, torsoLean,
    stance, headYaw, faceCam, headPitch, center, headCenter, kneeGap, shYaw, shoulderTilt, armSpread, shoulderAlign,
    fullBody, bodyH2, feetY2, hipY2, kneeLevel2,
  };
}

// 把 MediaPipe 3D 點轉成 3D 人偶的關節（讓「你」出現在 3D 裡）
export function toFigureJoints(P) {
  const g = (k) => P[LM[k]];
  const minY = Math.min(g('heelL')[1], g('heelR')[1], g('toeL')[1], g('toeR')[1]);
  const lift = (p) => [p[0], p[1] - minY + 0.02, p[2]];
  const shM = mid(g('shL'), g('shR')), hipM = mid(g('hipL'), g('hipR'));
  const earM = mid(g('earL'), g('earR'));
  const up = v3.norm(v3.sub(shM, hipM));
  const chest = shM;
  const neck = v3.add(shM, v3.mul(up, 0.07));
  const head = v3.add(earM, v3.mul(up, 0.02));
  const face = v3.norm(v3.sub(g('nose'), earM));
  const J = { pelvis: hipM, chest, neck, head, face, headUp: up };
  for (const s of ['L', 'R']) {
    J['sh' + s] = g('sh' + s); J['el' + s] = g('el' + s); J['wr' + s] = g('wr' + s);
    J['hip' + s] = g('hip' + s); J['knee' + s] = g('knee' + s); J['ankle' + s] = g('ankle' + s);
    J['toe' + s] = g('toe' + s); J['heel' + s] = g('heel' + s);
  }
  for (const k in J) if (!['face', 'headUp'].includes(k)) J[k] = lift(J[k]);
  return J;
}

// 畫骨架（顏色：綠 = 正確、橘 = 要調整）
const BONES = [['shL', 'shR'], ['shL', 'elL'], ['elL', 'wrL'], ['shR', 'elR'], ['elR', 'wrR'], ['shL', 'hipL'], ['shR', 'hipR'], ['hipL', 'hipR'],
  ['hipL', 'kneeL'], ['kneeL', 'ankleL'], ['hipR', 'kneeR'], ['kneeR', 'ankleR'], ['ankleL', 'heelL'], ['heelL', 'toeL'], ['ankleL', 'toeL'], ['ankleR', 'heelR'], ['heelR', 'toeR'], ['ankleR', 'toeR']];
export function drawSkeleton(ctx, frame, W, H, { mirror = false, bad = new Set() } = {}) {
  const X = (p) => (mirror ? 1 - p[0] : p[0]) * W, Y = (p) => p[1] * H;
  ctx.lineCap = 'round';
  for (const [a, b] of BONES) {
    const pa = frame.p2[LM[a]], pb = frame.p2[LM[b]];
    const isBad = bad.has(a) || bad.has(b);
    ctx.strokeStyle = isBad ? 'rgba(255,122,48,0.95)' : 'rgba(40,220,140,0.9)';
    ctx.lineWidth = isBad ? 7 : 5;
    ctx.beginPath(); ctx.moveTo(X(pa), Y(pa)); ctx.lineTo(X(pb), Y(pb)); ctx.stroke();
  }
  for (const k of Object.keys(LM)) {
    const p = frame.p2[LM[k]];
    ctx.fillStyle = bad.has(k) ? '#ff7a30' : '#ffffff';
    ctx.beginPath(); ctx.arc(X(p), Y(p), bad.has(k) ? 7 : 4.5, 0, Math.PI * 2); ctx.fill();
  }
}
