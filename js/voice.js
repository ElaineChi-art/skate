// 滑伴 · 語音教練（手機內建語音，不連網也能講）
// 規則：同一句話 cooldown 內不重複、兩句之間至少隔 gap 秒、重要的（安全）插隊。
export class Voice {
  constructor() {
    this.on = localStorage.getItem('sk_voice') !== '0';
    this.rate = +(localStorage.getItem('sk_rate') || 1.05);
    this.last = new Map(); this.lastAny = 0; this.gap = 2.4; this.voice = null;
    this.ok = 'speechSynthesis' in window;
    if (this.ok) {
      const pick = () => {
        const vs = speechSynthesis.getVoices();
        this.voice = vs.find((v) => /zh[-_]TW/i.test(v.lang)) || vs.find((v) => /zh[-_](Hant|HK)/i.test(v.lang)) || vs.find((v) => /^zh/i.test(v.lang)) || null;
      };
      pick(); speechSynthesis.addEventListener?.('voiceschanged', pick);
    }
  }
  setOn(v) { this.on = v; localStorage.setItem('sk_voice', v ? '1' : '0'); if (!v) this.stop(); }
  // iOS：第一次一定要在使用者點擊時講話，之後才能自動講
  unlock() { if (!this.ok) return; const u = new SpeechSynthesisUtterance(' '); u.volume = 0; speechSynthesis.speak(u); }
  stop() { if (this.ok) speechSynthesis.cancel(); }
  say(text, { key = text, cooldown = 6, urgent = false, force = false } = {}) {
    if (!this.on || !this.ok || !text) return false;
    const now = performance.now() / 1000;
    if (!force) {
      if (now - (this.last.get(key) || -1e9) < cooldown) return false;
      if (!urgent && (speechSynthesis.speaking || now - this.lastAny < this.gap)) return false;
    }
    if (urgent) speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'zh-TW'; if (this.voice) u.voice = this.voice; u.rate = this.rate; u.pitch = 1.05;
    speechSynthesis.speak(u);
    this.last.set(key, now); this.lastAny = now;
    return true;
  }
}
export const voice = new Voice();
