// 滑伴 · 遊戲音效（全部用 Web Audio 即時合成，原創，不用任何音檔）
let ctx = null, master = null;
export const sfx = {
  on: localStorage.getItem('sk_sfx') !== '0',
  unlock() {
    try {
      if (!ctx) { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = 0.5; master.connect(ctx.destination); }
      if (ctx.state === 'suspended') ctx.resume();
    } catch (e) { /* 沒有音效也能玩 */ }
  },
  setOn(v) { this.on = v; localStorage.setItem('sk_sfx', v ? '1' : '0'); },
  tone(freq, dur = 0.12, { type = 'sine', vol = 0.6, at = 0, slide = 0 } = {}) {
    if (!this.on || !ctx) return;
    const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq * slide), t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.02);
  },
  tick() { this.tone(880, 0.05, { type: 'square', vol: 0.18 }); },
  beat(accent) { this.tone(accent ? 1046 : 784, 0.07, { type: 'triangle', vol: accent ? 0.5 : 0.3 }); },
  hit(level = 1) { const b = [523, 659, 784, 1046]; for (let i = 0; i < 2 + level; i++) this.tone(b[i % 4] * (i >= 4 ? 2 : 1), 0.12, { type: 'triangle', vol: 0.4, at: i * 0.055 }); },
  perfect() { [784, 988, 1175, 1568].forEach((f, i) => this.tone(f, 0.14, { type: 'sine', vol: 0.45, at: i * 0.045 })); },
  miss() { this.tone(196, 0.22, { type: 'sawtooth', vol: 0.18, slide: 0.6 }); },
  combo(n) { this.tone(440 * Math.pow(2, Math.min(n, 12) / 12), 0.1, { type: 'square', vol: 0.15 }); },
  count(last) { this.tone(last ? 1318 : 659, last ? 0.35 : 0.12, { type: 'triangle', vol: 0.5 }); },
  star(i) { this.tone(1046 * Math.pow(2, i * 4 / 12), 0.3, { type: 'sine', vol: 0.5 }); this.tone(2093 * Math.pow(2, i * 4 / 12), 0.25, { type: 'triangle', vol: 0.15, at: 0.03 }); },
  fanfare() { [[523, 0], [659, 0.12], [784, 0.24], [1046, 0.36], [784, 0.52], [1046, 0.62]].forEach(([f, a]) => this.tone(f, 0.22, { type: 'triangle', vol: 0.45, at: a })); },
  warn() { this.tone(330, 0.18, { type: 'square', vol: 0.25 }); this.tone(330, 0.18, { type: 'square', vol: 0.25, at: 0.25 }); },
  whoosh() { this.tone(300, 0.25, { type: 'sawtooth', vol: 0.08, slide: 3 }); },
};
