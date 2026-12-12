// 滑伴 · 手持模式感測器：手機雙手拿在胸前（手肘夾緊、貼著身體），站在板子上。
// 手機跟著上半身一起動 → 用「重力方向的變化」量身體往腳尖／腳跟、板頭／板尾傾斜幾度，
// 用陀螺儀量肩膀轉了幾度（tic-tac、kick turn），用垂直加速度抓「蹲」「跳」的時間點。
// 全部在手機上算，不連網。門檻都是本 App 自訂的經驗值（本文分析），不是運動科學標準。
//
// 座標：W3C devicemotion。accelerationIncludingGravity 靜止時 = 「往上」的反作用力（手機平放螢幕朝上 ≈ +9.8 z）。
// 有些瀏覽器正負號相反 → 校正時用「手機直拿時 y 應為正」自動判斷，再用「往腳尖壓一下」學出腳尖方向。
const G = 9.81;
const D = 180 / Math.PI;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const perp = (v, n) => sub(v, mul(n, dot(v, n)));   // v 去掉 n 方向的分量

export class HandSensor {
  constructor() {
    this.listeners = new Set();
    this._m = (e) => this._motion(e);
    this._o = (e) => this._orient(e);
    this.sign = 1;           // 平台正負號
    this.cal = null;         // { up0, toe, right, noise }
    this.reset();
  }
  reset() {
    this.gF = null; this.gS = null; this.lastT = 0; this.yaw = 0; this.yawC = 0; this.v = 0;
    this.leanToe = 0; this.leanRight = 0; this.jit = 0; this.hist = []; this.vert = 0; this.mag = 1;
    this.rate = 0; this.n = 0; this.hp = []; this.rolling = false;
    this.ff = 0; this.shockAt = 0; this.stillSince = 0; this.lastJump = 0; this.crouchArmed = true; this.jumpArmed = true;
    this.lastCrouch = 0; this.peakUp = 0; this.oriAlpha = null; this.useOri = false;
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  emit(type, d) { for (const f of this.listeners) { try { f(type, d); } catch (e) { console.warn(e); } } }

  // iOS 13+：一定要在使用者點擊（同一個 click）裡要權限
  static async permit() {
    const DM = window.DeviceMotionEvent, DO = window.DeviceOrientationEvent;
    if (DM && typeof DM.requestPermission === 'function') {
      const r = await DM.requestPermission(); if (r !== 'granted') throw new Error('沒有取得「動作與方向」權限');
    }
    if (DO && typeof DO.requestPermission === 'function') { try { await DO.requestPermission(); } catch (e) { /* 方向只是備援 */ } }
    if (!('DeviceMotionEvent' in window) && !window.__fakeMotion) throw new Error('這台裝置沒有動作感測器');
  }
  start() { this.reset(); addEventListener('devicemotion', this._m); addEventListener('deviceorientation', this._o); this.running = true; }
  stop() { removeEventListener('devicemotion', this._m); removeEventListener('deviceorientation', this._o); this.running = false; }

  _orient(e) { if (e.alpha != null) this.oriAlpha = e.alpha; }

  _motion(e) {
    const ag = e.accelerationIncludingGravity; if (!ag || ag.x == null) return;
    const t = (e.timeStamp || performance.now()) / 1000;
    const dt = this.lastT ? Math.min(0.1, Math.max(0.004, t - this.lastT)) : 1 / 60; this.lastT = t;
    this.n++; this.rate += ((1 / dt) - this.rate) * 0.05;
    const a = [ag.x * this.sign, ag.y * this.sign, ag.z * this.sign];
    // 兩個低通：gF（約 0.1 秒，算傾斜，反應快）；gS（約 0.8 秒，當作「重力」，算線性加速度）
    const kF = 1 - Math.exp(-dt / 0.1), kS = 1 - Math.exp(-dt / 0.8);
    if (!this.gF) { this.gF = a.slice(); this.gS = a.slice(); }
    this.gF = this.gF.map((g, i) => g + (a[i] - g) * kF);
    this.gS = this.gS.map((g, i) => g + (a[i] - g) * kS);
    const up = norm(this.gS);
    this.mag = Math.hypot(a[0], a[1], a[2]) / G;
    const lin = sub(a, this.gS);
    this.vert = dot(lin, up);                      // 往上為正（m/s²）
    // 垂直速度：會慢慢歸零的積分（只看短時間的蹲下/站起）
    this.v = this.v * Math.exp(-dt / 0.5) + this.vert * dt;

    // 傾斜（相對校正姿勢）
    if (this.cal) {
      const u = norm(this.gF);
      const d = perp(sub(u, this.cal.up0), this.cal.up0);
      // 身體往某方向傾 θ → 「往上」向量在手機座標裡往反方向偏 sinθ（見檔頭說明）
      this.leanToe = Math.asin(Math.max(-1, Math.min(1, -dot(d, this.cal.toe)))) * D;
      this.leanRight = Math.asin(Math.max(-1, Math.min(1, -dot(d, this.cal.right)))) * D;
    }
    // 晃動（1 秒內傾斜的變化量 RMS）
    this.hist.push([t, this.leanToe, this.leanRight]);
    while (this.hist.length && t - this.hist[0][0] > 1) this.hist.shift();
    if (this.hist.length > 3) {
      const mT = this.hist.reduce((s, x) => s + x[1], 0) / this.hist.length, mR = this.hist.reduce((s, x) => s + x[2], 0) / this.hist.length;
      this.jit = Math.sqrt(this.hist.reduce((s, x) => s + (x[1] - mT) ** 2 + (x[2] - mR) ** 2, 0) / this.hist.length);
    }

    // 轉身：陀螺儀投影到重力軸（從上往下看逆時針為正 = 往左轉）
    const r = e.rotationRate;
    if (r && r.alpha != null) {
      const yr = dot([r.beta, r.gamma, r.alpha], up);   // 角速度不跟加速度一起翻正負號；up 已校正過
      this.yawRate = yr;
      this.yaw += yr * dt;
    } else if (this.oriAlpha != null) {
      // 備援：方向事件的羅盤角
      if (this._a0 == null) this._a0 = this.oriAlpha;
      let d = this.oriAlpha - this._a0; d = ((d + 540) % 360) - 180; this.yaw = d; this.useOri = true;
    }
    // 慢慢把「中心」拉回目前方向（站著不動時陀螺儀漂移不會累積），tic-tac 用 yaw - yawC
    this.yawC += (this.yaw - this.yawC) * (1 - Math.exp(-dt / 2.5));

    // 板子在滾嗎（輪子在地面滾動的高頻震動；手持遊戲應該在草地/地毯上，不該在滾）
    // 用「減掉 0.1 秒低通」的高頻部分：身體慢慢傾斜不會被當成滾動，輪子的震動才會
    this.hp.push(Math.hypot(a[0] - this.gF[0], a[1] - this.gF[1], a[2] - this.gF[2])); if (this.hp.length > 60) this.hp.shift();
    const hpE = this.hp.reduce((s, x) => s + x * x, 0) / this.hp.length;
    const rollNow = this.hp.length >= 60 && hpE > 0.9 && hpE < 60 && this.jit < 3;
    if (rollNow !== this.rolling) { this.rolling = rollNow; if (rollNow) this.emit('rolling', {}); }

    // 蹲：往下的速度超過 0.22 m/s；站起/跳：往上
    if (this.crouchArmed && this.v < -0.22) { this.crouchArmed = false; this.lastCrouch = t; this.emit('crouch', { t, v: this.v }); }
    if (!this.crouchArmed && this.v > -0.05) this.crouchArmed = true;
    if (this.v > 0.22 && this._riseArmed !== false) { this._riseArmed = false; this.emit('rise', { t, v: this.v }); }
    if (this.v < 0.05) this._riseArmed = true;
    // 跳：往上推的加速度峰值 > 0.55 g，或騰空（總加速度 < 0.35 g 持續 60 ms）
    if (this.mag < 0.35) this.ff += dt; else this.ff = 0;
    if (this.jumpArmed && (this.vert > 0.55 * G || this.ff > 0.06) && t - this.lastJump > 0.5) {
      this.jumpArmed = false; this.lastJump = t; this.emit('jump', { t, air: this.ff > 0.06, sinceCrouch: t - this.lastCrouch });
    }
    if (!this.jumpArmed && this.vert < 0.2 * G && this.ff === 0 && t - this.lastJump > 0.25) this.jumpArmed = true;
    // 手機掉了（騰空超過 0.35 秒）或大衝擊後不動 → 可能跌倒
    if (this.ff > 0.35 && !this._dropSent) { this._dropSent = true; this.emit('fall', { why: 'drop' }); }
    if (this.ff === 0) this._dropSent = false;
    if (this.mag > 2.7) { this.shockAt = t; this.stillSince = 0; }
    if (this.shockAt && t - this.shockAt < 4) {
      if (Math.hypot(...lin) < 1.2) { if (!this.stillSince) this.stillSince = t; if (t - this.stillSince > 1.5) { this.shockAt = 0; this.emit('fall', { why: 'shock' }); } }
      else this.stillSince = 0;
    } else this.shockAt = 0;
    this.t = t;
    this.emit('tick', this);
  }

  // ── 校正 ──
  // 第 1 步「站穩」：取平均姿勢當中心、量晃動當雜訊；第 2 步「往腳尖壓」：學出腳尖方向（失敗就用預設方向）
  beginCal() { this._calS = []; this._calT = []; }
  calSample() { if (this.gF) this._calS.push(this.gF.slice()); }
  // 第 1 步的「原始」平均（還沒決定正負號）
  finishStill() {
    const S = this._calS; if (S.length < 10) throw new Error('沒有收到感測資料');
    let m = [0, 0, 0]; S.forEach((s) => { m = [m[0] + s[0], m[1] + s[1], m[2] + s[2]]; }); m = mul(m, 1 / S.length);
    // 手機直拿（螢幕對著你）時規範上 y 為正；若量到 y 明顯為負 → 這台的正負號相反
    if (m[1] < -3 && this.sign === 1) { this.sign = -1; this.gF = this.gF.map((x) => -x); this.gS = this.gS.map((x) => -x); m = mul(m, -1); }
    const up0 = norm(m);
    const flip = dot(S[0], m) < 0 ? -1 : 1;   // 剛剛翻過正負號的話，樣本也要一起翻
    const spread = Math.sqrt(S.reduce((s, x) => { const d = perp(sub(norm(mul(x, flip)), up0), up0); return s + dot(d, d); }, 0) / S.length) * D;
    // 預設方向：手機螢幕對著你 → 手機背面（-z）指向腳尖那側；手機右邊（+x）= 你的右手邊
    const right = norm(perp([1, 0, 0], up0));
    let toe = norm(perp([0, 0, -1], up0));
    toe = norm(perp(toe, right));
    this.cal = { up0, toe, right, noise: spread, learned: false };
    this.yaw = 0; this.yawC = 0;
    return this.cal;
  }
  // 第 2 步：使用者往腳尖壓時，記錄偏移最大的方向
  learnToe() {
    if (!this.cal || !this.gF) return null;
    const u = norm(this.gF);
    const d = perp(sub(u, this.cal.up0), this.cal.up0);
    const deg = Math.asin(Math.min(1, Math.hypot(...d))) * D;
    if (!this._best || deg > this._best.deg) this._best = { deg, d };
    return deg;
  }
  finishToe() {
    const b = this._best; this._best = null;
    if (!b || b.deg < 3) return false;       // 沒壓到 → 用預設方向
    // 往腳尖傾 → d 指向「腳尖的反方向」
    let toe = norm(mul(b.d, -1));
    // 板頭/板尾軸 = 腳尖軸 × 往上（保持右手邊方向跟手機 +x 同側）
    let right = norm(cross(toe, this.cal.up0));
    if (dot(right, this.cal.right) < 0) right = mul(right, -1);
    this.cal = { ...this.cal, toe, right, learned: true, toeDeg: b.deg };
    return true;
  }
  recenterYaw() { this.yaw = 0; this.yawC = 0; }
}

// 給測試與除錯用：產生一筆假的 devicemotion（瀏覽器沒有感測器時也能測整個流程）
export function fakeMotion({ ax = 0, ay = 9.81, az = 0, rx = 0, ry = 0, rz = 0 } = {}) {
  const e = new Event('devicemotion');
  Object.defineProperty(e, 'accelerationIncludingGravity', { value: { x: ax, y: ay, z: az } });
  Object.defineProperty(e, 'acceleration', { value: { x: 0, y: 0, z: 0 } });
  Object.defineProperty(e, 'rotationRate', { value: { alpha: rz, beta: rx, gamma: ry } });
  Object.defineProperty(e, 'interval', { value: 16 });
  dispatchEvent(e);
}
