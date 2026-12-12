// 滑伴 · 「手感」回饋：彩帶、震動。
// 設計依據（研究見 research/research.md 第 6 節）：
//  ・Apple HIG〈Playing haptics〉：不同結果用不同的震動、震動要搭配聲音/畫面一起出現 → 這裡每種結果一個固定的震動樣式
//  ・Duolingo 連續天數：大慶祝只留給里程碑 → 彩帶只在拿星／解鎖／連續天數里程碑時出現
// 注意：iPhone 的 Safari 沒有 Vibration API（navigator.vibrate 不存在），所以 iPhone 上不會震動，只有聲音＋畫面；Android 會震。
const PAT = { tap: 8, hit: 14, perfect: [10, 30, 14], miss: 45, combo: [8, 20, 8], star: [20, 40, 20], win: [30, 50, 30, 50, 90], warn: [80, 60, 80] };
export function haptic(kind) { try { if (navigator.vibrate) navigator.vibrate(PAT[kind] || 10); } catch (e) { /* 不支援 */ } }

// 彩帶：一張全螢幕 canvas、約 1.8 秒、粒子數量隨螢幕大小（低階手機也順）
export function confetti({ n = 120, dur = 1800 } = {}) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = document.createElement('canvas'); c.className = 'confetti';
  const dpr = Math.min(devicePixelRatio, 2), W = innerWidth, H = innerHeight;
  c.width = W * dpr; c.height = H * dpr; document.body.append(c);
  const g = c.getContext('2d'); g.scale(dpr, dpr);
  const COL = ['#ffd34d', '#ff6a2b', '#23d18b', '#3aa0ff', '#a970ff', '#ff4fa3'];
  const P = Array.from({ length: n }, (_, i) => ({ x: W / 2 + (Math.random() - 0.5) * 60, y: H * 0.42, vx: (Math.random() - 0.5) * 9, vy: -6 - Math.random() * 9, r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.4, w: 6 + Math.random() * 6, h: 9 + Math.random() * 8, c: COL[i % COL.length] }));
  const t0 = performance.now();
  const step = (now) => {
    const t = now - t0; g.clearRect(0, 0, W, H);
    for (const p of P) { p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr; g.save(); g.translate(p.x, p.y); g.rotate(p.r); g.globalAlpha = Math.max(0, 1 - t / dur); g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2))); g.restore(); }
    if (t < dur) requestAnimationFrame(step); else c.remove();
  };
  requestAnimationFrame(step);
}
