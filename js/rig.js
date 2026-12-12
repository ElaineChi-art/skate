// 滑伴 · 骨架運算（不依賴 three.js，純數學）
// 座標：Y 向上（公尺）。滑板長軸 = X（板頭 +X），腳尖側（toe side）= +Z。
// 一個「姿勢」= 骨盆位置/朝向 + 上身前傾/扭轉 + 兩腳落點（可黏在板上）+ 手臂方向 + 頭的朝向 + 滑板變換。
// 腳用兩節 IK 解（大腿/小腿），所以只要指定腳踩在哪，膝蓋就會自然彎曲——教滑板最重要的就是「膝蓋」。

export const DIM = {
  hipHalf: 0.09, thigh: 0.43, shin: 0.42, ankleH: 0.075, foot: 0.2,
  spine: 0.46, neck: 0.07, head: 0.12, shoulderHalf: 0.18, upperArm: 0.28, foreArm: 0.26,
  deckLen: 0.80, deckW: 0.205, deckH: 0.105, wheelR: 0.027, truckX: 0.22,
};

// ── 向量小工具 ──
export const v3 = {
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  len: (a) => Math.hypot(a[0], a[1], a[2]),
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
  lerp: (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t],
};
const { add, sub, mul, dot, cross, norm } = v3;
const D2R = Math.PI / 180;

// 繞任意軸旋轉向量（Rodrigues）
export function rotAxis(v, axis, ang) {
  const k = norm(axis), c = Math.cos(ang), s = Math.sin(ang);
  return add(add(mul(v, c), mul(cross(k, v), s)), mul(k, dot(k, v) * (1 - c)));
}

// 滑板的旋轉：先 roll（繞 X，壓腳尖/腳跟）、再 pitch（繞 Z，翹板頭）、再 yaw（繞 Y，轉向）
export function boardXform(b) {
  const yaw = (b.yaw || 0) * D2R, pitch = (b.pitch || 0) * D2R, roll = (b.roll || 0) * D2R;
  const pivot = b.pivot || 0;   // 翹板時以哪個輪軸為支點（+0.22 板頭輪、-0.22 板尾輪）
  const toWorld = (p) => {
    let q = sub(p, [pivot, 0, 0]);
    q = rotAxis(q, [1, 0, 0], roll);
    q = rotAxis(q, [0, 0, 1], pitch);
    q = add(q, [pivot, 0, 0]);
    q = rotAxis(q, [0, 1, 0], yaw);
    return add(q, b.pos || [0, 0, 0]);
  };
  const dir = (d) => rotAxis(rotAxis(rotAxis(d, [1, 0, 0], roll), [0, 0, 1], pitch), [0, 1, 0], yaw);
  return { toWorld, dir };
}

// 兩節 IK：已知根（髖）與目標（踝），求中間關節（膝），pole 決定膝蓋朝哪邊
function ik2(root, target, l1, l2, pole) {
  let d = sub(target, root);
  let L = v3.len(d);
  const maxL = (l1 + l2) * 0.999;
  if (L > maxL) { target = add(root, mul(norm(d), maxL)); d = sub(target, root); L = maxL; }
  const minL = Math.abs(l1 - l2) + 1e-3;
  if (L < minL) L = minL;
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const dn = norm(d);
  let pd = sub(pole, root);
  pd = norm(sub(pd, mul(dn, dot(pd, dn))));
  return { mid: add(add(root, mul(dn, a)), mul(pd, h)), end: target };
}

// 預設姿勢（原地站在板上、regular：左腳在前）
export const BASE = {
  board: { pos: [0, 0, 0], yaw: 0, pitch: 0, roll: 0, pivot: 0 },
  pelvis: [0, 0.98, 0.0], facing: 0, lean: 6, side: 0, twist: 0,
  // 腳：on:'board' 表示座標在板子座標系；on:'ground' 是世界座標。ang = 腳尖相對「腳尖側(+Z)」往板頭轉幾度
  footL: { on: 'board', p: [0.17, 0, 0.0], ang: 35 },
  footR: { on: 'board', p: [-0.2, 0, 0.0], ang: 5 },
  kneeOut: 0.15,
  // 手臂：在身體座標系（右, 上, 前）的方向
  armL: { up: [-0.35, -0.9, 0.1], fore: [-0.15, -0.95, 0.25] },
  armR: { up: [0.35, -0.9, 0.1], fore: [0.15, -0.95, 0.25] },
  head: { yaw: 70, pitch: -12 },   // 頭轉向板頭（regular 是身體左邊 → yaw 正值）
};

// 由姿勢參數算所有關節的世界座標
export function solve(P) {
  const bx = boardXform(P.board);
  const byaw = (P.board.yaw || 0) * D2R;
  // 身體跟著滑板轉：facing 是相對滑板的角度；骨盆位置在「滑板水平座標」（只跟板子平移/轉向，不跟板子跳）
  const facing = (P.facing || 0) * D2R + byaw;
  // 身體座標：前 = 腳尖側（+Z）繞 Y 轉 facing；右 = 前×上
  const up0 = [0, 1, 0];
  const fwd0 = rotAxis([0, 0, 1], up0, facing);
  const right0 = cross(fwd0, up0);
  const bp = P.board.pos || [0, 0, 0];
  const pr = rotAxis(P.pelvis, [0, 1, 0], byaw);
  const pelvis = [pr[0] + bp[0], pr[1], pr[2] + bp[2]];

  // 上身：前傾（繞右軸）、側傾（繞前軸）
  let spineDir = rotAxis(up0, right0, -(P.lean || 0) * D2R);
  spineDir = rotAxis(spineDir, fwd0, (P.side || 0) * D2R);
  const chest = add(pelvis, mul(spineDir, DIM.spine));
  // 肩膀扭轉
  const twist = (P.twist || 0) * D2R;
  const shR = norm(rotAxis(right0, spineDir, twist));
  const shF = norm(cross(spineDir, shR));     // 上身的「前」
  const neck = add(chest, mul(spineDir, DIM.neck));

  // 頭：繞頸部向上軸轉 yaw，再點頭 pitch
  const hy = (P.head?.yaw || 0) * D2R, hp = (P.head?.pitch || 0) * D2R;
  let face = rotAxis(shF, spineDir, hy);
  const headSide = norm(cross(face, spineDir));
  face = rotAxis(face, headSide, -hp);
  const headUp = norm(rotAxis(spineDir, headSide, -hp * 0.5));
  const head = add(neck, mul(headUp, DIM.head));

  // 手臂
  const arm = (side, A) => {
    const s = side === 'L' ? -1 : 1;
    const sh = add(chest, mul(shR, s * DIM.shoulderHalf));
    const toW = (d) => norm(add(add(mul(shR, d[0]), mul(spineDir, d[1])), mul(shF, d[2])));
    const el = add(sh, mul(toW(A.up), DIM.upperArm));
    const wr = add(el, mul(toW(A.fore), DIM.foreArm));
    return { sh, el, wr };
  };
  const aL = arm('L', P.armL), aR = arm('R', P.armR);

  // 腳
  const deckTop = DIM.deckH;
  const foot = (side, F) => {
    const s = side === 'L' ? -1 : 1;
    const hip = add(pelvis, mul(right0, s * DIM.hipHalf));
    let sole, toeDir;
    const ang = (F.ang || 0) * D2R;
    // 板子座標中：腳尖側 = +Z，往板頭轉 ang
    const localToe = [Math.sin(ang), 0, Math.cos(ang)];
    if (F.on === 'board') {
      sole = bx.toWorld(add(F.p, [0, deckTop, 0]));
      toeDir = norm(bx.dir(localToe));
      if (F.lift) sole = add(sole, [0, F.lift, 0]);
    } else {
      sole = F.p;
      toeDir = norm(rotAxis(localToe, [0, 1, 0], (P.board.yaw || 0) * D2R + (F.yaw || 0) * D2R));
    }
    // 腳底中心在腳掌中段：踝 = 腳底中心往腳跟退一點、往上 ankleH
    const ankle = add(add(sole, mul(toeDir, -DIM.foot * 0.25)), mul(norm(F.on === 'board' ? bx.dir([0, 1, 0]) : [0, 1, 0]), DIM.ankleH));
    const toe = add(sole, mul(toeDir, DIM.foot * 0.62));
    const heel = add(sole, mul(toeDir, -DIM.foot * 0.38));
    // 膝蓋朝向：腳尖方向為主，加一點身體前方
    const pole = add(add(hip, mul(norm(add(toeDir, mul(fwd0, 0.6))), 1)), mul(right0, s * (P.kneeOut || 0)));
    const { mid: knee, end } = ik2(hip, ankle, DIM.thigh, DIM.shin, pole);
    return { hip, knee, ankle: end, toe, heel, sole, toeDir };
  };
  const lL = foot('L', P.footL), lR = foot('R', P.footR);

  return {
    pelvis, chest, neck, head, face, headUp,
    shL: aL.sh, elL: aL.el, wrL: aL.wr, shR: aR.sh, elR: aR.el, wrR: aR.wr,
    hipL: lL.hip, kneeL: lL.knee, ankleL: lL.ankle, toeL: lL.toe, heelL: lL.heel,
    hipR: lR.hip, kneeR: lR.knee, ankleR: lR.ankle, toeR: lR.toe, heelR: lR.heel,
    board: P.board, fwd: fwd0,
  };
}

// ── 姿勢內插 ──
const ease = (t) => t * t * (3 - 2 * t);
function lerpVal(a, b, t) {
  if (typeof a === 'number' && typeof b === 'number') return a + (b - a) * t;
  if (Array.isArray(a) && Array.isArray(b)) return a.map((x, i) => lerpVal(x, b[i], t));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const o = {};
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (k === 'on') { o.on = t < 0.5 ? a.on : b.on; continue; }
      if (!(k in a)) { o[k] = b[k]; continue; }
      if (!(k in b)) { o[k] = a[k]; continue; }
      o[k] = lerpVal(a[k], b[k], t);
    }
    return o;
  }
  return t < 0.5 ? a : b;
}

// 深合併：關鍵影格只寫「跟 BASE 不同的地方」
export function merge(base, over) {
  if (!over) return structuredClone(base);
  const o = structuredClone(base);
  for (const k in over) {
    const v = over[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && o[k] && typeof o[k] === 'object' && !Array.isArray(o[k])) o[k] = merge(o[k], v);
    else o[k] = structuredClone(v);
  }
  return o;
}

// 把一段動作（[{t, pose}]）在時間 t 取樣
export function sample(clip, t) {
  const K = clip.keys;
  const dur = clip.dur;
  if (clip.loop) t = ((t % dur) + dur) % dur; else t = Math.min(Math.max(t, 0), dur);
  let i = 0;
  while (i < K.length - 1 && K[i + 1].t <= t) i++;
  const a = K[i], b = K[Math.min(i + 1, K.length - 1)];
  if (a === b || b.t === a.t) return a.full;
  const u = (t - a.t) / (b.t - a.t);
  return lerpVal(a.full, b.full, b.linear ? u : ease(u));
}

// 把關鍵影格展開成完整姿勢（每格都從上一格繼承）
export function buildClip(def) {
  let prev = merge(BASE, def.base || {});
  const keys = def.keys.map((k) => { prev = merge(prev, k.p); return { t: k.t, full: prev, linear: k.linear }; });
  return { ...def, keys, dur: def.dur ?? keys[keys.length - 1].t };
}

// ── 用來比對的角度（教練鏡頭和示範共用同一套量法）──
export function angleAt(a, b, c) {   // 在 b 點的夾角（度）
  const u = norm(sub(a, b)), w = norm(sub(c, b));
  return Math.acos(Math.max(-1, Math.min(1, dot(u, w)))) / D2R;
}
