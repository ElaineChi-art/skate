// 滑伴 · 手持小遊戲（純邏輯＋2D 畫面；感測值來自 hand.js）
// 每個遊戲：update(t, dt, S) 每格呼叫；event(type, d) 收感測事件（crouch/rise/jump）；draw(g, W, H) 畫畫面；
// result() → { score, stars, detail }；pose() → 給 3D 教練「學你的樣子」。
// 畫面方向：你低頭看手機時，畫面上方 = 腳尖那側、下方 = 腳跟那側；左右 = 你的左右手（regular 板頭在左、goofy 板頭在右）。
// 所有門檻是遊戲難度（本文分析），不是運動標準。

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const TAU = Math.PI * 2;

// 感測值 → 遊戲座標（-1..1）
export function leanXY(S, sens = 1, goofy = false) {
  const max = 12 / sens;
  let x = (S.leanRight || 0) / max, y = -(S.leanToe || 0) / max;
  const r = Math.hypot(x, y); if (r > 1.15) { x *= 1.15 / r; y *= 1.15 / r; }
  return { x, y, tail: (goofy ? -(S.leanRight || 0) : (S.leanRight || 0)) / max };
}

class Base {
  constructor(o) {
    this.o = o; this.sens = o.sens || 1; this.goofy = !!o.goofy; this.fx = o.fx || (() => {});
    this.t0 = null; this.t = 0; this.score = 0; this.combo = 0; this.maxCombo = 0; this.done = false; this.pops = [];
    this.p = { x: 0, y: 0, tail: 0 }; this.trail = [];
  }
  get el() { return this.t0 == null ? 0 : this.t - this.t0; }
  get left() { return this.dur ? Math.max(0, this.dur - this.el) : null; }
  begin(t) { this.t0 = t; this.t = t; }
  baseUpdate(t, S) {
    this.t = t; this.S = S;
    const q = leanXY(S, this.sens, this.goofy);
    this.p = q; this.trail.push([q.x, q.y]); if (this.trail.length > 18) this.trail.shift();
    if (this.dur && this.el >= this.dur && !this.done) this.finish();
  }
  add(pts, label, kind = 'good') {
    this.score += Math.round(pts);
    this.pops.push({ t: this.t, label, kind, pts: Math.round(pts) });
    if (this.pops.length > 6) this.pops.shift();
  }
  bump() { this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo); if (this.combo >= 3) this.fx('combo', this.combo); }
  breakCombo() { if (this.combo >= 3) this.fx('break', this.combo); this.combo = 0; }
  finish() { this.done = true; this.fx('done', this.result()); }
  stars(v, [a, b, c]) { return v >= c ? 3 : v >= b ? 2 : v >= a ? 1 : 0; }
  event() {}
  pose() { return { toe: this.S?.leanToe || 0, side: this.S?.leanRight || 0, yaw: 0, crouch: 0, air: 0 }; }
  // ── 共用畫法 ──
  plate(g, cx, cy, R) {
    const gr = g.createRadialGradient(cx, cy - R * 0.3, R * 0.1, cx, cy, R);
    gr.addColorStop(0, '#2d3a52'); gr.addColorStop(1, '#141a26');
    g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.12)'; g.lineWidth = 2;
    for (const k of [0.33, 0.66, 1]) { g.beginPath(); g.arc(cx, cy, R * k, 0, TAU); g.stroke(); }
    g.beginPath(); g.moveTo(cx - R, cy); g.lineTo(cx + R, cy); g.moveTo(cx, cy - R); g.lineTo(cx, cy + R); g.stroke();
    // 四個方向字
    g.fillStyle = 'rgba(255,255,255,.55)'; g.font = `700 ${Math.round(R * 0.11)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    const nose = this.goofy ? 1 : -1;
    g.fillText('腳尖', cx, cy - R * 0.86); g.fillText('腳跟', cx, cy + R * 0.86);
    g.fillText('板頭', cx + nose * R * 0.8, cy); g.fillText('板尾', cx - nose * R * 0.8, cy);
  }
  ball(g, cx, cy, R, color = '#ffb02e') {
    for (let i = 0; i < this.trail.length; i++) {
      const [x, y] = this.trail[i]; const a = i / this.trail.length;
      g.fillStyle = `rgba(255,176,46,${a * 0.25})`; g.beginPath(); g.arc(cx + x * R, cy + y * R, R * 0.07 * a, 0, TAU); g.fill();
    }
    const x = cx + this.p.x * R, y = cy + this.p.y * R, r = R * 0.085;
    g.shadowColor = color; g.shadowBlur = 24; g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); g.shadowBlur = 0;
    g.fillStyle = 'rgba(255,255,255,.75)'; g.beginPath(); g.arc(x - r * 0.3, y - r * 0.35, r * 0.32, 0, TAU); g.fill();
  }
  drawPops(g, W, H) {
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const p of this.pops) {
      const a = (this.t - p.t); if (a > 1.1) continue;
      g.globalAlpha = 1 - a / 1.1;
      g.font = `900 ${Math.round(Math.min(W, H) * (p.kind === 'perfect' ? 0.11 : 0.085))}px -apple-system, "PingFang TC", sans-serif`;
      g.fillStyle = p.kind === 'perfect' ? '#ffe66b' : p.kind === 'miss' ? '#ff6b6b' : '#7dffbf';
      g.strokeStyle = 'rgba(0,0,0,.5)'; g.lineWidth = 6;
      const y = H * 0.32 - a * 40;
      g.strokeText(p.label, W / 2, y); g.fillText(p.label, W / 2, y);
      if (p.pts > 0) { g.font = `800 ${Math.round(Math.min(W, H) * 0.05)}px -apple-system, sans-serif`; g.fillStyle = '#fff'; g.fillText('+' + p.pts, W / 2, y + Math.min(W, H) * 0.08); }
      g.globalAlpha = 1;
    }
  }
}

// ── 1. 站穩挑戰：球留在中間圈 ──
export class Balance extends Base {
  constructor(o) { super(o); this.dur = 30; this.inT = 0; this.runT = 0; this.zone = 0.3; }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    const r = Math.hypot(this.p.x, this.p.y), inside = r < this.zone;
    if (inside) {
      this.inT += dt; this.runT += dt; this.score += dt * 100 * (1 + this.combo * 0.2) * (S.jit < 1.5 ? 1.3 : 1);
      if (this.runT >= 3) { this.runT = 0; this.bump(); this.add(0, `穩！×${this.combo}`); }
    } else if (this.runT > 0 || this.combo) { this.runT = 0; if (r > this.zone * 1.4) { this.breakCombo(); this.fx('hint', this.p.y < -0.2 ? '太往腳尖了，回中間' : this.p.y > 0.2 ? '太往腳跟了，回中間' : '回到兩腳中間'); } }
  }
  result() { const f = this.inT / this.dur; return { score: Math.round(this.score), stars: this.stars(f, [0.5, 0.7, 0.85]), detail: `圈內 ${Math.round(f * 100)}%・最長連續 ×${this.maxCombo}`, frac: f }; }
  draw(g, W, H) {
    const R = Math.min(W * 0.44, H * 0.36), cx = W / 2, cy = H * 0.42;
    this.plate(g, cx, cy, R);
    const inside = Math.hypot(this.p.x, this.p.y) < this.zone;
    g.fillStyle = inside ? 'rgba(35,209,139,.28)' : 'rgba(35,209,139,.12)'; g.strokeStyle = '#23d18b'; g.lineWidth = 4;
    g.beginPath(); g.arc(cx, cy, R * this.zone, 0, TAU); g.fill(); g.stroke();
    // 連續計時圈
    g.strokeStyle = '#ffe66b'; g.lineWidth = 7; g.beginPath(); g.arc(cx, cy, R * this.zone + 8, -Math.PI / 2, -Math.PI / 2 + TAU * (this.runT / 3)); g.stroke();
    this.ball(g, cx, cy, R);
    this.drawPops(g, W, H);
  }
}

// ── 2. 平衡球：把球送進目標圈 ──
const DIRS = [{ k: 'toe', label: '腳尖' }, { k: 'heel', label: '腳跟' }, { k: 'nose', label: '板頭' }, { k: 'tail', label: '板尾' }];
export class Targets extends Base {
  constructor(o) { super(o); this.dur = 45; this.hits = 0; this.hold = 0; this.seq = 0; this.r = 0.24; this.next(); }
  next() {
    const prev = this.tg?.k; let d; let i = 0;
    do { d = DIRS[(this.seq * 3 + i + 1 + Math.floor(Math.random() * 3)) % 4]; i++; } while (d.k === prev && i < 5);
    this.seq++;
    const nose = this.goofy ? 1 : -1, A = 0.58;
    const pos = { toe: [0, -A], heel: [0, A], nose: [nose * A, 0], tail: [-nose * A, 0] }[d.k];
    // 後半段加一點斜角，比較難
    if (this.seq > 6) { const s = Math.random() < 0.5 ? -1 : 1; if (d.k === 'toe' || d.k === 'heel') pos[0] = s * 0.3; else pos[1] = s * 0.3; }
    this.tg = { ...d, x: pos[0], y: pos[1], born: this.t };
    this.hold = 0; this.fx('target', d.label);
  }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    const d = Math.hypot(this.p.x - this.tg.x, this.p.y - this.tg.y);
    if (d < this.r) { this.hold += dt; if (this.hold >= 1) {
      const took = t - this.tg.born; this.hits++; this.bump();
      const fast = took < 2.5;
      this.add(100 + this.combo * 25 + Math.max(0, 100 - took * 25), fast ? 'Perfect!' : '命中！', fast ? 'perfect' : 'good');
      this.fx(fast ? 'perfect' : 'hit', this.combo); this.next();
    } } else this.hold = Math.max(0, this.hold - dt * 2);
    if (t - this.tg.born > 7) { this.breakCombo(); this.add(0, '換一個', 'miss'); this.fx('miss'); this.next(); }
  }
  result() { return { score: this.score, stars: this.stars(this.hits, [5, 8, 11]), detail: `命中 ${this.hits} 個・最高連擊 ×${this.maxCombo}`, hits: this.hits }; }
  draw(g, W, H) {
    const R = Math.min(W * 0.44, H * 0.36), cx = W / 2, cy = H * 0.42;
    this.plate(g, cx, cy, R);
    const x = cx + this.tg.x * R, y = cy + this.tg.y * R, pulse = 1 + Math.sin(this.t * 6) * 0.04;
    g.fillStyle = 'rgba(58,160,255,.25)'; g.strokeStyle = '#3aa0ff'; g.lineWidth = 4;
    g.beginPath(); g.arc(x, y, R * this.r * pulse, 0, TAU); g.fill(); g.stroke();
    g.strokeStyle = '#ffe66b'; g.lineWidth = 7; g.beginPath(); g.arc(x, y, R * this.r + 8, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, this.hold)); g.stroke();
    g.fillStyle = '#fff'; g.font = `800 ${Math.round(R * 0.1)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(this.tg.label, x, y);
    this.ball(g, cx, cy, R);
    this.drawPops(g, W, H);
  }
}

// ── 節奏遊戲共用：拍子列表、判定 ──
class Rhythm extends Base {
  judge(dt, tight) { const a = Math.abs(dt); return a < tight ? 'perfect' : a < tight * 2 ? 'great' : 'good'; }
  drawLane(g, W, H, items, lookAhead = 3) {
    // 由右往左流過來的音符，左邊的圈是「現在」
    const y = H * 0.62, x0 = W * 0.18, span = W * 0.74;
    g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x0, y); g.lineTo(W - 10, y); g.stroke();
    g.strokeStyle = '#fff'; g.lineWidth = 5; g.beginPath(); g.arc(x0, y, 34, 0, TAU); g.stroke();
    for (const it of items) {
      const dt = it.t - this.el; if (dt < -0.6 || dt > lookAhead) continue;
      const x = x0 + dt / lookAhead * span;
      g.globalAlpha = it.res ? 0.35 : 1;
      g.fillStyle = it.color; g.beginPath(); g.arc(x, y, 30, 0, TAU); g.fill();
      g.fillStyle = '#0d1117'; g.font = '900 24px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(it.label, x, y + 1);
      g.globalAlpha = 1;
    }
  }
}

// ── 3. 蹲站節奏（SGB：從站姿蹲到屈膝深蹲再站起來）──
export class Squat extends Rhythm {
  constructor(o) {
    super(o); this.N = 8; this.period = 3.2; this.lead = 2.5; this.items = [];
    for (let i = 0; i < this.N; i++) { const T = this.lead + i * this.period; this.items.push({ t: T, k: 'crouch', label: '蹲', color: '#ffb02e', i }, { t: T + 1.6, k: 'rise', label: '起', color: '#23d18b', i }); }
    this.dur = this.lead + this.N * this.period + 0.5; this.hitN = 0; this.called = new Set();
  }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    for (const it of this.items) {
      if (!this.called.has(it) && this.el >= it.t - 0.12) { this.called.add(it); this.fx('beat', it.label); }
      if (!it.res && this.el > it.t + 1.0) { it.res = 'miss'; if (it.k === 'crouch') { this.breakCombo(); this.add(0, 'Miss', 'miss'); this.fx('miss', it.k === 'crouch' ? '蹲下去，膝蓋彎' : ''); } }
    }
  }
  event(type, d) {
    if (this.done || this.t0 == null) return;
    const k = type === 'crouch' ? 'crouch' : type === 'rise' ? 'rise' : null; if (!k) return;
    const now = this.el;
    const it = this.items.find((x) => x.k === k && !x.res && now > x.t - 0.6 && now < x.t + 1.0);
    if (!it) return;
    const j = this.judge(now - it.t, 0.3); it.res = j;
    if (k === 'crouch') { this.hitN++; this.bump(); this.add({ perfect: 300, great: 200, good: 100 }[j] + this.combo * 20, j === 'perfect' ? 'Perfect!' : j === 'great' ? 'Great!' : 'Good', j === 'perfect' ? 'perfect' : 'good'); this.fx(j === 'perfect' ? 'perfect' : 'hit', this.combo); }
    else this.add({ perfect: 120, great: 80, good: 40 }[j], '站起來 ✓');
  }
  result() { return { score: this.score, stars: this.stars(this.hitN, [4, 6, 8]), detail: `對拍 ${this.hitN}/${this.N}・最高連擊 ×${this.maxCombo}`, hits: this.hitN }; }
  pose() { return { ...super.pose(), crouch: clamp(-(this.S?.v || 0) * 0.25 + (this.S && this.t - this.S.lastCrouch < 1.2 ? 0.1 : 0), 0, 0.14) }; }
  draw(g, W, H) {
    const nx = this.items.find((x) => !x.res && x.t >= this.el - 0.3);
    g.fillStyle = '#fff'; g.font = `900 ${Math.round(W * 0.16)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (nx && nx.t - this.el < 0.8) { g.fillStyle = nx.color; g.fillText(nx.label + '！', W / 2, H * 0.3); }
    // 垂直速度條（往下 = 蹲）
    const v = clamp(-(this.S?.v || 0) / 0.8, -1, 1);
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(W - 38, H * 0.12, 18, H * 0.36);
    g.fillStyle = v > 0 ? '#ffb02e' : '#23d18b'; const mid = H * 0.30; g.fillRect(W - 38, Math.min(mid, mid + v * H * 0.18), 18, Math.abs(v) * H * 0.18);
    this.drawLane(g, W, H, this.items, 3.5);
    this.drawPops(g, W, H);
  }
}

// ── 4. 蹲—跳節奏（Ollie 的節奏；Walsh 2006：熟手是「蹲下立刻跳」，初學者會停在下面）──
export class Ollie extends Rhythm {
  constructor(o) {
    super(o); this.N = 8; this.period = 3.6; this.lead = 2.5; this.items = [];
    for (let i = 0; i < this.N; i++) { const T = this.lead + i * this.period; this.items.push({ t: T, k: 'crouch', label: '蹲', color: '#ffb02e', i }, { t: T + 0.55, k: 'jump', label: '跳', color: '#ff6a2b', i }); }
    this.dur = this.lead + this.N * this.period + 0.5; this.hitN = 0; this.quick = 0; this.called = new Set(); this.airT = -9;
  }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    for (const it of this.items) {
      if (!this.called.has(it) && this.el >= it.t - 0.12) { this.called.add(it); this.fx('beat', it.label); }
      if (!it.res && this.el > it.t + 0.8) { it.res = 'miss'; if (it.k === 'jump') { this.breakCombo(); this.add(0, 'Miss', 'miss'); this.fx('miss'); } }
    }
  }
  event(type, d) {
    if (this.done || this.t0 == null) return;
    const now = this.el;
    if (type === 'crouch') { const it = this.items.find((x) => x.k === 'crouch' && !x.res && Math.abs(now - x.t) < 0.8); if (it) it.res = this.judge(now - it.t, 0.25); return; }
    if (type !== 'jump') return;
    this.airT = this.t;
    const it = this.items.find((x) => x.k === 'jump' && !x.res && now > x.t - 0.5 && now < x.t + 0.8); if (!it) return;
    const j = this.judge(now - it.t, 0.2); it.res = j; this.hitN++; this.bump();
    const quick = d.sinceCrouch < 0.6; if (quick) this.quick++;
    this.add({ perfect: 300, great: 200, good: 100 }[j] + (quick ? 100 : 0) + this.combo * 20, quick ? (j === 'perfect' ? 'Perfect！蹲完就跳' : '蹲完就跳 ✓') : (j === 'perfect' ? 'Perfect!' : 'Good'), j === 'perfect' ? 'perfect' : 'good');
    this.fx(j === 'perfect' ? 'perfect' : 'hit', this.combo);
    if (!quick && d.sinceCrouch < 5) this.fx('hint', '蹲下去不要停，立刻跳');
  }
  result() { return { score: this.score, stars: this.stars(this.hitN, [3, 5, 7]), detail: `對拍 ${this.hitN}/${this.N}・蹲完立刻跳 ${this.quick} 次`, hits: this.hitN }; }
  pose() { const air = this.t - this.airT < 0.45 ? Math.sin((this.t - this.airT) / 0.45 * Math.PI) : 0; return { ...super.pose(), crouch: clamp(-(this.S?.v || 0) * 0.25, 0, 0.14), air }; }
  draw(g, W, H) {
    const nx = this.items.find((x) => !x.res && x.t >= this.el - 0.3);
    g.font = `900 ${Math.round(W * 0.16)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    if (nx && nx.t - this.el < 0.8) { g.fillStyle = nx.color; g.fillText(nx.label + '！', W / 2, H * 0.3); }
    this.drawLane(g, W, H, this.items, 2);
    this.drawPops(g, W, H);
  }
}

// ── 5. Tic-tac 節拍器：左右轉肩膀（陀螺儀量轉身角度）──
export class TicTac extends Rhythm {
  constructor(o) {
    super(o); this.N = 16; this.lead = 2.5; this.items = []; let t = this.lead;
    for (let i = 0; i < this.N; i++) { const side = i % 2 ? 'R' : 'L'; this.items.push({ t, k: side, label: side === 'L' ? '左' : '右', color: side === 'L' ? '#3aa0ff' : '#a970ff', i }); t += 1.25 - Math.min(0.4, i * 0.03); }
    this.dur = t + 0.6; this.hitN = 0; this.called = new Set(); this.thr = 9 / Math.sqrt(this.sens); this.arm = { L: true, R: true }; this.yh = 0;
  }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    this.yh = (S.yaw || 0) - (S.yawC || 0);
    // 越過門檻 = 一次轉身；回到門檻的 40% 內才準備下一次
    if (this.arm.L && this.yh > this.thr) { this.arm.L = false; this.swing('L'); }
    if (this.arm.R && this.yh < -this.thr) { this.arm.R = false; this.swing('R'); }
    if (this.yh < this.thr * 0.4) this.arm.L = true;
    if (this.yh > -this.thr * 0.4) this.arm.R = true;
    for (const it of this.items) {
      if (!this.called.has(it) && this.el >= it.t - 0.08) { this.called.add(it); this.fx('beat', null); }
      if (!it.res && this.el > it.t + 0.5) { it.res = 'miss'; this.breakCombo(); this.add(0, 'Miss', 'miss'); this.fx('miss'); }
    }
  }
  swing(side) {
    const now = this.el;
    const it = this.items.find((x) => !x.res && x.k === side && Math.abs(now - x.t) < 0.5); if (!it) return;
    const j = this.judge(now - it.t, 0.15); it.res = j; this.hitN++; this.bump();
    this.add({ perfect: 200, great: 140, good: 80 }[j] + this.combo * 15, j === 'perfect' ? 'Perfect!' : j === 'great' ? 'Great!' : 'Good', j === 'perfect' ? 'perfect' : 'good');
    this.fx(j === 'perfect' ? 'perfect' : 'hit', this.combo);
  }
  result() { return { score: this.score, stars: this.stars(this.hitN, [8, 12, 14]), detail: `對拍 ${this.hitN}/${this.N}・最高連擊 ×${this.maxCombo}`, hits: this.hitN }; }
  pose() { return { ...super.pose(), yaw: clamp(this.yh * 1.5, -35, 35) }; }
  draw(g, W, H) {
    // 轉身指針（半圓）
    const cx = W / 2, cy = H * 0.42, R = Math.min(W * 0.4, H * 0.32);
    g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 14; g.beginPath(); g.arc(cx, cy, R, Math.PI, TAU); g.stroke();
    const th = this.thr / 40 * (Math.PI / 2);
    g.strokeStyle = 'rgba(58,160,255,.6)'; g.beginPath(); g.arc(cx, cy, R, Math.PI, 1.5 * Math.PI - th); g.stroke();
    g.strokeStyle = 'rgba(169,112,255,.6)'; g.beginPath(); g.arc(cx, cy, R, 1.5 * Math.PI + th, TAU); g.stroke();
    const a = -Math.PI / 2 - clamp(this.yh, -40, 40) / 40 * (Math.PI / 2);
    g.strokeStyle = '#ffe66b'; g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); g.lineCap = 'butt';
    g.fillStyle = '#fff'; g.font = '800 22px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center';
    g.fillText('↶ 左', cx - R * 0.75, cy + 26); g.fillText('右 ↷', cx + R * 0.75, cy + 26);
    this.drawLane(g, W, H * 1.25, this.items, 3);
    this.drawPops(g, W, H);
  }
}

// ── 6. Kick turn 轉盤：重心放後腳 → 肩膀帶動轉 90° → 停在綠區 ──
export class KickTurn extends Base {
  constructor(o) { super(o); this.N = 6; this.k = 0; this.ok = 0; this.phase = 'wait'; this.phT = 0; this.base = 0; this.hold = 0; this.tailMax = 0; this.yaw = 0; }
  begin(t) { super.begin(t); this.round(); }
  round() { this.dir = this.k % 2 ? -1 : 1; this.phase = 'turn'; this.phT = this.t; this.base = this.S?.yaw || 0; this.hold = 0; this.tailMax = 0; this.fx('hint', this.dir > 0 ? '往左轉 90 度' : '往右轉 90 度'); }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done || this.t0 == null) return;
    if (this.phase === 'pause') { if (t - this.phT > 1.6) { if (this.k >= this.N) return this.finish(); this.round(); } return; }
    this.yaw = ((S.yaw || 0) - this.base) * this.dir;
    this.tailMax = Math.max(this.tailMax, this.p.tail);
    const inZone = this.yaw > 72 && this.yaw < 108;
    if (inZone) this.hold += dt; else this.hold = 0;
    if (this.hold > 0.5) {
      this.k++; this.ok++; this.bump();
      const err = Math.abs(this.yaw - 90), tail = this.tailMax > 0.25;
      const perfect = err < 8;
      this.add(200 + Math.max(0, 100 - err * 5) + (tail ? 100 : 0) + this.combo * 20, perfect ? 'Perfect 90°!' : '轉到了！', perfect ? 'perfect' : 'good');
      this.fx(perfect ? 'perfect' : 'hit', this.combo);
      if (!tail) this.fx('hint', '下次先把重心放後腳，再轉');
      this.phase = 'pause'; this.phT = t;
    } else if (t - this.phT > 9) { this.k++; this.breakCombo(); this.add(0, '時間到', 'miss'); this.fx('miss', this.yaw < 72 ? '再多轉一點，用肩膀帶' : '轉太多了'); this.phase = 'pause'; this.phT = t; }
  }
  result() { return { score: this.score, stars: this.stars(this.ok, [3, 4, 6]), detail: `成功 ${this.ok}/${this.N}`, hits: this.ok }; }
  pose() { return { ...super.pose(), yaw: clamp(this.yaw * this.dir, -100, 100), side: (this.goofy ? -1 : 1) * Math.max(0, this.p.tail) * 8 }; }
  draw(g, W, H) {
    const cx = W / 2, cy = H * 0.55, R = Math.min(W, H) * 0.36;
    g.fillStyle = '#141a26'; g.beginPath(); g.arc(cx, cy, R, 0, TAU); g.fill();
    // 綠區（72–108°）
    const s = this.dir;   // 左轉 = 逆時針（畫面上往左）
    const ang = (d) => -Math.PI / 2 - s * d * Math.PI / 180;
    g.fillStyle = 'rgba(35,209,139,.35)'; g.beginPath(); g.moveTo(cx, cy);
    if (s > 0) g.arc(cx, cy, R, ang(108), ang(72)); else g.arc(cx, cy, R, ang(72), ang(108));
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 2; for (let d = 0; d < 360; d += 30) { const a = ang(d); g.beginPath(); g.moveTo(cx + Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.stroke(); }
    // 板子（指針）
    const a = ang(clamp(this.yaw, -30, 150));
    g.save(); g.translate(cx, cy); g.rotate(a + Math.PI / 2);
    g.fillStyle = '#c98a4b'; const bw = R * 0.22, bl = R * 0.95; g.beginPath(); g.roundRect(-bw / 2, -bl * 0.85, bw, bl, bw / 2); g.fill();
    g.fillStyle = '#1b1b1b'; g.beginPath(); g.roundRect(-bw / 2 + 3, -bl * 0.85 + 3, bw - 6, bl - 6, bw / 2); g.fill();
    g.fillStyle = '#ffe66b'; g.beginPath(); g.arc(0, 0, 9, 0, TAU); g.fill();
    g.restore();
    g.fillStyle = '#fff'; g.font = `800 ${Math.round(R * 0.16)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(`${Math.round(Math.max(0, this.yaw))}°`, cx, cy + R * 0.45);
    // 重心後腳條
    const tl = clamp(this.p.tail, 0, 1);
    g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(W * 0.1, H * 0.1, W * 0.8, 16);
    g.fillStyle = tl > 0.25 ? '#23d18b' : '#ffb02e'; g.fillRect(W * 0.1, H * 0.1, W * 0.8 * tl, 16);
    g.font = '700 15px -apple-system, "PingFang TC", sans-serif'; g.fillStyle = '#cfd6e2'; g.fillText(`重心到後腳 ${tl > 0.25 ? '✓' : ''}　・　第 ${Math.min(this.k + 1, this.N)}/${this.N} 次：往${this.dir > 0 ? '左' : '右'}轉`, W / 2, H * 0.1 + 36);
    this.drawPops(g, W, H);
  }
}

// ── 7. 翹板平衡（Manual 的重心：SKS「重心在後輪架上方」、壓太多板尾會磨地）──
export class Manual extends Base {
  constructor(o) { super(o); this.dur = 30; this.inT = 0; this.runT = 0; }
  band() { const k = clamp(this.el / this.dur, 0, 1); return [0.35 + 0.07 * k, 0.72 - 0.1 * k]; }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    const [a, b] = this.band(), v = this.p.tail;
    if (v > a && v < b) { this.inT += dt; this.runT += dt; this.score += dt * 120 * (1 + this.combo * 0.2); if (this.runT > 2) { this.runT = 0; this.bump(); this.add(0, `平衡 ×${this.combo}`); } }
    else { if (this.runT > 0.3 || this.combo) { this.breakCombo(); this.fx('hint', v <= a ? '重心再往板尾一點' : '太多了，板尾會磨地'); } this.runT = 0; }
  }
  result() { const f = this.inT / this.dur; return { score: Math.round(this.score), stars: this.stars(f, [0.4, 0.6, 0.75]), detail: `綠帶 ${Math.round(f * 100)}%`, frac: f }; }
  pose() { return { ...super.pose(), pitch: clamp(this.p.tail, 0, 1) * 10 }; }
  draw(g, W, H) {
    const [a, b] = this.band(), v = clamp(this.p.tail, -0.2, 1.2);
    // 側面看板子：以後輪為支點翹起
    const cx = W / 2, cy = H * 0.58, L = W * 0.7;
    const ang = -clamp(v, 0, 1.2) * 0.32 * (this.goofy ? -1 : 1);
    g.strokeStyle = 'rgba(255,255,255,.2)'; g.lineWidth = 3; g.beginPath(); g.moveTo(20, cy + 28); g.lineTo(W - 20, cy + 28); g.stroke();
    const piv = this.goofy ? cx - L * 0.28 : cx + L * 0.28;   // 後輪（板尾那側）
    g.save(); g.translate(piv, cy); g.rotate(ang);
    g.fillStyle = '#c98a4b'; g.fillRect((this.goofy ? -0.22 : -0.78) * L, -8, L, 10);
    g.fillStyle = '#fff3d6'; for (const x of [-0.56, 0]) { g.beginPath(); g.arc((this.goofy ? -x : x) * L, 16, 12, 0, TAU); g.fill(); }
    g.restore();
    // 刻度條
    const y = H * 0.18, x0 = W * 0.1, w = W * 0.8;
    g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(x0, y, w, 26);
    g.fillStyle = 'rgba(35,209,139,.55)'; g.fillRect(x0 + a * w, y, (b - a) * w, 26);
    g.fillStyle = '#ffe66b'; g.fillRect(x0 + clamp(v, 0, 1) * w - 4, y - 8, 8, 42);
    g.fillStyle = '#cfd6e2'; g.font = '700 15px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'left'; g.fillText('板頭沒起來', x0, y + 50); g.textAlign = 'right'; g.fillText('板尾磨地', x0 + w, y + 50);
    this.drawPops(g, W, H);
  }
}

// ── 8. 彎道滑行：壓腳趾/腳跟讓板子穿過旗門（原地玩，畫面上的板子自己滑）──
export class Carve extends Base {
  constructor(o) {
    super(o); this.N = 16; this.gates = []; this.y = 0; this.passed = 0; this.ok = 0; this.speed = 0.28; this.x = 0;
    let gx = 1.4; for (let i = 0; i < this.N; i++) { this.gates.push({ x: gx, y: (i % 2 ? 1 : -1) * (0.25 + Math.random() * 0.4), h: 0.5 - Math.min(0.12, i * 0.008) }); gx += 0.95; }
    this.dur = (gx + 0.3) / this.speed;
  }
  update(t, dt, S) {
    this.baseUpdate(t, S); if (this.done) return;
    this.x += this.speed * dt;
    // 腳尖 = 畫面上方：傾斜量 → 往上/下的速度
    this.y = clamp(this.y + this.p.y * 1.4 * dt, -1, 1);
    for (const gt of this.gates) {
      if (gt.res || gt.x > this.x) continue;
      this.passed++;
      if (Math.abs(this.y - gt.y) < gt.h / 2) { gt.res = 'ok'; this.ok++; this.bump(); this.add(100 + this.combo * 20, this.combo >= 3 ? `連過 ×${this.combo}` : '過！'); this.fx('hit', this.combo); }
      else { gt.res = 'miss'; this.breakCombo(); this.add(0, 'Miss', 'miss'); this.fx('miss', this.y > gt.y ? '壓腳趾往上' : '壓腳跟往下'); }
    }
    if (this.passed >= this.N && !this.done) this.finish();
  }
  result() { return { score: this.score, stars: this.stars(this.ok, [8, 12, 15]), detail: `穿過 ${this.ok}/${this.N} 個旗門・最高連擊 ×${this.maxCombo}`, hits: this.ok }; }
  pose() { return { ...super.pose(), yaw: clamp(-this.p.y * 25, -25, 25) }; }
  draw(g, W, H) {
    const dirX = this.goofy ? 1 : -1;   // 板頭方向：regular 往左滑
    const px = W / 2 - dirX * W * 0.22, sc = W * 0.42, cy = H / 2, sy = H * 0.4;
    // 路面
    g.fillStyle = '#26303f'; g.fillRect(0, cy - sy * 1.1, W, sy * 2.2);
    g.strokeStyle = 'rgba(255,255,255,.18)'; g.setLineDash([24, 18]); g.lineDashOffset = dirX * this.x * sc; g.lineWidth = 3;
    g.beginPath(); g.moveTo(0, cy); g.lineTo(W, cy); g.stroke(); g.setLineDash([]);
    for (const gt of this.gates) {
      const x = px + dirX * (gt.x - this.x) * sc; if (x < -40 || x > W + 40) continue;
      const y1 = cy + (gt.y - gt.h / 2) * sy, y2 = cy + (gt.y + gt.h / 2) * sy;
      g.fillStyle = gt.res === 'ok' ? '#23d18b' : gt.res === 'miss' ? '#ff6b6b' : '#ffb02e';
      g.fillRect(x - 5, y1 - 26, 10, 26); g.fillRect(x - 5, y2, 10, 26);
      g.beginPath(); g.moveTo(x + 5, y1 - 26); g.lineTo(x + 5 + dirX * -0 + 22, y1 - 18); g.lineTo(x + 5, y1 - 10); g.fill();
      g.strokeStyle = 'rgba(255,230,107,.25)'; g.lineWidth = 2; g.beginPath(); g.moveTo(x, y1); g.lineTo(x, y2); g.stroke();
    }
    // 板子（從上往下看）
    const y = cy + this.y * sy;
    g.save(); g.translate(px, y); g.rotate(this.p.y * 0.5 * -dirX);
    g.fillStyle = '#1b1b1b'; g.beginPath(); g.roundRect(-46, -14, 92, 28, 14); g.fill();
    g.fillStyle = '#ff6a2b'; g.beginPath(); g.arc(dirX * 40, 0, 6, 0, TAU); g.fill();
    g.restore();
    g.fillStyle = '#cfd6e2'; g.font = '700 15px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center';
    g.fillText('↑ 壓腳趾　・　壓腳跟 ↓', W / 2, H - 16);
    this.drawPops(g, W, H);
  }
}

export const GAMES = { balance: Balance, targets: Targets, squat: Squat, ollie: Ollie, tictac: TicTac, kickturn: KickTurn, manual: Manual, carve: Carve };
