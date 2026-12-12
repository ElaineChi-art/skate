// 滑伴 · 陪滑模式：手機放口袋，用加速度計＋陀螺儀＋GPS 感覺你在滑
// 全部是「實驗性」偵測（本文分析的經驗法則，不是醫療或競賽級計量），會在畫面上標明。
//   滑行中：輪子滾動在地面產生的高頻震動（1 秒內加速度高通能量）
//   推一下：滑行中出現一次明顯的身體上下衝擊（低通後的加速度峰值，間隔 ≥ 0.45 秒）
//   轉彎：陀螺儀投影到重力方向的角速度，3 秒內累積超過 45°
//   跌倒：加速度瞬間超過 2.7g，之後 1.5 秒幾乎不動
export class RideSensor {
  constructor(on) {
    this.on = on || (() => {});
    this.reset();
    this._m = (e) => this._motion(e);
    this._g = null;
  }
  reset() {
    this.stats = { start: 0, rideSec: 0, pushes: 0, turnsL: 0, turnsR: 0, falls: 0, dist: 0, maxSpeed: 0, speed: 0 };
    this.grav = [0, 0, 9.8]; this.lp = 0; this.hpBuf = []; this.rolling = false; this.lastPush = 0;
    this.yawAcc = 0; this.yawT0 = 0; this.peak = 0; this.fallAt = 0; this.stillSince = 0; this.lastT = 0; this.prevLp = 0; this.rise = false;
    this.lastPos = null;
  }
  static async permit() {
    // iOS 13+：一定要使用者點擊後呼叫 requestPermission
    const DM = window.DeviceMotionEvent;
    if (DM && typeof DM.requestPermission === 'function') {
      const r = await DM.requestPermission(); if (r !== 'granted') throw new Error('沒有取得動作感測權限');
    }
    if (!('DeviceMotionEvent' in window)) throw new Error('這台裝置沒有動作感測器');
  }
  start() {
    this.reset(); this.stats.start = Date.now();
    addEventListener('devicemotion', this._m);
    if ('geolocation' in navigator) {
      this._g = navigator.geolocation.watchPosition((p) => this._gps(p), () => {}, { enableHighAccuracy: true, maximumAge: 1000 });
    }
  }
  stop() {
    removeEventListener('devicemotion', this._m);
    if (this._g != null) navigator.geolocation.clearWatch(this._g); this._g = null;
  }
  _gps(p) {
    const s = p.coords.speed;
    if (s != null && s >= 0 && p.coords.accuracy < 30) {
      this.stats.speed = s * 3.6; this.stats.maxSpeed = Math.max(this.stats.maxSpeed, s * 3.6);
    }
    if (this.lastPos && p.coords.accuracy < 25) {
      const R = 6371000, toR = Math.PI / 180;
      const dLat = (p.coords.latitude - this.lastPos.latitude) * toR, dLon = (p.coords.longitude - this.lastPos.longitude) * toR;
      const a = Math.sin(dLat / 2) ** 2 + Math.cos(this.lastPos.latitude * toR) * Math.cos(p.coords.latitude * toR) * Math.sin(dLon / 2) ** 2;
      const d = 2 * R * Math.asin(Math.sqrt(a));
      if (d > 2 && d < 40) this.stats.dist += d;
      if (d > 2) this.lastPos = p.coords;
    } else if (p.coords.accuracy < 25) this.lastPos = p.coords;
    this.on('gps', this.stats);
  }
  _motion(e) {
    const t = performance.now() / 1000;
    const dt = this.lastT ? Math.min(0.1, t - this.lastT) : 1 / 60; this.lastT = t;
    const ag = e.accelerationIncludingGravity; if (!ag || ag.x == null) return;
    const a = [ag.x, ag.y, ag.z];
    // 重力：慢速低通
    const k = 0.04; this.grav = this.grav.map((g, i) => g + (a[i] - g) * k);
    const G = Math.hypot(...this.grav) || 9.8;
    const mag = Math.hypot(...a) / 9.81;               // 以 g 為單位
    const lin = a.map((x, i) => x - this.grav[i]);
    const linMag = Math.hypot(...lin);
    // 高頻震動能量（滾動）
    this.hpBuf.push(linMag); if (this.hpBuf.length > 60) this.hpBuf.shift();
    const hp = this.hpBuf.reduce((s, x) => s + x * x, 0) / this.hpBuf.length;
    const rollingNow = hp > 0.9 && hp < 60;
    if (rollingNow !== this.rolling) { this.rolling = rollingNow; this.on(rollingNow ? 'roll' : 'stop', this.stats); }
    if (this.rolling) this.stats.rideSec += dt;
    // 推地：沿重力方向的線性加速度，低通後找峰值
    const vert = (lin[0] * this.grav[0] + lin[1] * this.grav[1] + lin[2] * this.grav[2]) / G;
    this.lp += (vert - this.lp) * 0.18;
    if (this.lp > 2.2 && !this.rise) { this.rise = true; this.peak = this.lp; }
    if (this.rise) { this.peak = Math.max(this.peak, this.lp); if (this.lp < 0.8) {
      this.rise = false;
      if (t - this.lastPush > 0.45 && (this.rolling || t - this.lastPush < 3)) { this.lastPush = t; this.stats.pushes++; this.on('push', this.stats); }
    } }
    // 轉彎：角速度在重力軸上的分量（deg/s）
    const r = e.rotationRate;
    if (r && r.alpha != null) {
      // rotationRate: alpha=z, beta=x, gamma=y（deg/s）
      const w = [r.beta, r.gamma, r.alpha];
      const yawRate = (w[0] * this.grav[0] + w[1] * this.grav[1] + w[2] * this.grav[2]) / G;
      // 一次轉彎 = 角速度持續 > 15°/s 的一段；累積超過 45° 就算一次，等角速度回落（停轉 0.3 秒）才準備下一次
      if (Math.abs(yawRate) > 15) { this.yawAcc += yawRate * dt; this.quietT = 0; if (!this.yawT0) this.yawT0 = t; }
      else if (this.yawT0) { this.quietT = (this.quietT || 0) + dt; if (this.quietT > 0.3) { this.yawAcc = 0; this.yawT0 = 0; this.counted = false; } }
      if (!this.counted && Math.abs(this.yawAcc) > 45) {
        this.counted = true;
        if (this.yawAcc > 0) this.stats.turnsL++; else this.stats.turnsR++;
        this.on('turn', { ...this.stats, dir: this.yawAcc > 0 ? 'L' : 'R' });
      }
    }
    // 跌倒：大衝擊 → 1.5 秒幾乎靜止
    if (mag > 2.7) { this.fallAt = t; this.stillSince = 0; }
    if (this.fallAt && t - this.fallAt < 4) {
      if (linMag < 1.2) { if (!this.stillSince) this.stillSince = t; if (t - this.stillSince > 1.5) { this.stats.falls++; this.fallAt = 0; this.on('fall', this.stats); } }
      else this.stillSince = 0;
    } else this.fallAt = 0;
    this.on('tick', this.stats);
  }
}

// 螢幕常亮（iOS 16.4+ Safari 支援 Screen Wake Lock；口袋模式頁面一定要在前景，iOS 鎖螢幕會暫停網頁）
let _wl = null;
export async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) { _wl = await navigator.wakeLock.request('screen'); }
    else if (!on && _wl) { await _wl.release(); _wl = null; }
  } catch (e) { console.warn('wakeLock', e); }
}
