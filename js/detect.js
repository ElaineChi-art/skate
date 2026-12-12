// 滑伴 · 腳位偵測：找滑板（MediaPipe 物件偵測 EfficientDet-Lite0，COCO 80 類裡有「skateboard」）
// ＋找腳（① 手機立在地上：姿勢模型的腳跟/腳尖點；② 手機拿在胸前往下拍：沿著板子量「跟板面顏色不一樣」的區段）
// ＋跟目標腳位比 → 說「前腳往板頭一點」。全部在手機上算。
// 限制（實測見 README / 記憶檔）：COCO 沒有「鞋子」類別，俯拍找腳是顏色規則（本文分析），黑鞋踩黑砂紙會失敗 → 一律提供「點一下標腳」。
import { FilesetResolver, ObjectDetector } from '../vendor/mediapipe/vision_bundle.mjs';

let _det = null, _mode = null;
export async function loadDetector(mode = 'IMAGE') {
  if (_det && _mode === mode) return _det;
  const files = await FilesetResolver.forVisionTasks(new URL('../vendor/mediapipe', import.meta.url).href);
  const opts = (delegate) => ({
    baseOptions: { modelAssetPath: new URL('../vendor/mediapipe/efficientdet_lite0.tflite', import.meta.url).href, delegate },
    runningMode: mode, scoreThreshold: 0.15, maxResults: 5, categoryAllowlist: ['skateboard'],
  });
  // 用 CPU：一次只分析一張照片（約 0.1 秒），而且實測無頭瀏覽器的 GPU 路徑會回傳亂碼結果；CPU 結果穩定
  _det = await ObjectDetector.createFromOptions(files, opts('CPU'));
  _mode = mode;
  return _det;
}

// 最可信的滑板框（像素座標）
export function bestBoard(res) {
  const ds = (res?.detections || []).filter((d) => d.categories?.[0]?.categoryName === 'skateboard');
  if (!ds.length) return null;
  ds.sort((a, b) => b.categories[0].score - a.categories[0].score);
  const d = ds[0], b = d.boundingBox;
  return { x: b.originX, y: b.originY, w: b.width, h: b.height, score: d.categories[0].score };
}

// 框 → 板子的兩端（板尾 tail、板頭 nose）。框是正的（不會轉），所以取長邊方向的中線；noseLeft 決定哪一端是板頭。
export function boxToAxis(b, noseLeft = true) {
  if (b.w >= b.h) {
    const y = b.y + b.h / 2, L = { x: b.x, y }, R = { x: b.x + b.w, y };
    return noseLeft ? { nose: L, tail: R, diag: b.w / b.h < 1.6 } : { nose: R, tail: L, diag: b.w / b.h < 1.6 };
  }
  const x = b.x + b.w / 2, T = { x, y: b.y }, B = { x, y: b.y + b.h };
  // 直的：預設板頭在上
  return noseLeft ? { nose: T, tail: B, diag: b.h / b.w < 1.6 } : { nose: B, tail: T, diag: b.h / b.w < 1.6 };
}

// ── 目標腳位（u：0 = 板尾端、1 = 板頭端；沿板子長度的比例）──
// 換算依據：31 吋（約 79 cm）板、輪距約 14 吋 → 輪架螺絲約在離中心 ±18 cm ≈ ±0.22 → u ≈ 0.28 / 0.72；
// 板尾翹起的部分約最後 15 cm ≈ u < 0.19（本文分析，依常見板子尺寸換算，不是來源原文）。
export const FOOT_PRESETS = {
  ride: { name: '站板／滑行', front: 0.72, back: 0.28, tol: 0.07, src: 'SGB「Bolts for Balance」：雙腳踩在前後輪架螺絲上方', frontAng: 30, backAng: 5 },
  push: { name: '推板', front: 0.72, back: null, tol: 0.07, src: 'SGB／USSEA：前腳蓋住前面兩顆螺絲、約 45°；另一腳在地上', frontAng: 45 },
  tictac: { name: 'Tic-tac', front: 0.68, back: 0.08, tol: 0.07, src: 'SGB：後腳踩板尾，前腳蓋住離自己最近的兩顆前螺絲', frontAng: 20, backAng: 0 },
  manual: { name: 'Manual', front: 0.64, back: 0.08, tol: 0.07, src: 'SKS：後腳踩板尾中央，前腳在前螺絲後面', frontAng: 20, backAng: 0 },
  ollie: { name: 'Ollie', front: 0.58, back: 0.07, tol: 0.07, src: 'SLAG：前腳在板子中間稍微偏前；SKS：後腳前腳掌踩板尾', frontAng: 15, backAng: 0 },
};

// 腳的位置 → 提示語（一次講最重要的一件事）
export function judgeFeet(feet, preset) {
  const P = FOOT_PRESETS[preset]; const out = { ok: true, msgs: [], front: null, back: null };
  const fs = feet.filter((f) => f != null).sort((a, b) => b - a);
  if (!fs.length) return { ok: false, msgs: ['找不到腳'], front: null, back: null };
  out.front = fs[0]; out.back = fs.length > 1 ? fs[fs.length - 1] : null;
  const df = out.front - P.front;
  if (Math.abs(df) > P.tol) { out.ok = false; out.msgs.push(df < 0 ? '前腳往板頭移一點' : (out.front > 0.85 ? '前腳太前面了，不要踩板頭' : '前腳往後一點')); }
  else out.msgs.push('前腳位置剛好');
  if (P.back != null) {
    if (out.back == null) { out.ok = false; out.msgs.push('看不到後腳'); }
    else {
      const db = out.back - P.back;
      if (Math.abs(db) > P.tol) { out.ok = false; out.msgs.push(db > 0 ? (P.back < 0.15 ? '後腳往板尾踩' : '後腳往板尾移一點') : '後腳往前一點，踩在螺絲上'); }
      else out.msgs.push('後腳位置剛好');
    }
  }
  out.errF = df; out.errB = P.back != null && out.back != null ? out.back - P.back : null;
  return out;
}

// 影像中的一點 → 板子座標 u（沿長度 0–1）、v（橫向，以板長為單位）
export function toBoard(p, axis) {
  const dx = axis.nose.x - axis.tail.x, dy = axis.nose.y - axis.tail.y, L2 = dx * dx + dy * dy || 1, L = Math.sqrt(L2);
  const rx = p.x - axis.tail.x, ry = p.y - axis.tail.y;
  return { u: (rx * dx + ry * dy) / L2, v: (rx * -dy + ry * dx) / L2 * 1, len: L };
}
export function fromBoard(u, v, axis) {
  const dx = axis.nose.x - axis.tail.x, dy = axis.nose.y - axis.tail.y;
  return { x: axis.tail.x + dx * u - dy * v, y: axis.tail.y + dy * u + dx * v };
}

// ── 俯拍找腳：沿板子切 32 段 × 橫向 6 格，算每格平均顏色；「板面顏色」= 全部格子的中位數；
// 跟板面差很多的格子 = 被東西（鞋子/腳）蓋住。每段被蓋住的比例 > 0.45 → 那段有腳；取最大的兩段連續區域。
// 板子寬 ≈ 長度的 0.26（8 吋 / 31 吋）。
export function feetFromColor(img, axis, { N = 32, M = 6, widthFrac = 0.26, thr = 60 } = {}) {
  // img: { data, width, height } (ImageData)
  const cells = [];
  const W = img.width, H = img.height, d = img.data;
  const len = Math.hypot(axis.nose.x - axis.tail.x, axis.nose.y - axis.tail.y);
  const step = Math.max(1, len / N / 5);
  for (let i = 0; i < N; i++) {
    const row = [];
    for (let j = 0; j < M; j++) {
      let r = 0, g = 0, b = 0, n = 0;
      const u0 = (i + 0.1) / N, u1 = (i + 0.9) / N, v0 = ((j + 0.15) / M - 0.5) * widthFrac, v1 = ((j + 0.85) / M - 0.5) * widthFrac;
      for (let uu = u0; uu <= u1; uu += step / len) for (let vv = v0; vv <= v1; vv += step / len) {
        const p = fromBoard(uu, vv, axis); const x = p.x | 0, y = p.y | 0;
        if (x < 0 || y < 0 || x >= W || y >= H) continue;
        const k = (y * W + x) * 4; r += d[k]; g += d[k + 1]; b += d[k + 2]; n++;
      }
      row.push(n ? [r / n, g / n, b / n] : null);
    }
    cells.push(row);
  }
  const all = cells.flat().filter(Boolean);
  if (all.length < N * M * 0.5) return { feet: [], prof: [], reason: '板子超出畫面' };
  const med = [0, 1, 2].map((c) => { const a = all.map((x) => x[c]).sort((p, q) => p - q); return a[a.length >> 1]; });
  const dist = (x) => Math.hypot(x[0] - med[0], x[1] - med[1], x[2] - med[2]);
  const prof = cells.map((row) => { const ok = row.filter(Boolean); return ok.length ? ok.filter((x) => dist(x) > thr).length / ok.length : 0; });
  // 平滑一下
  const sm = prof.map((p, i) => (prof[Math.max(0, i - 1)] + 2 * p + prof[Math.min(N - 1, i + 1)]) / 4);
  const segs = []; let s = -1;
  for (let i = 0; i <= N; i++) {
    const on = i < N && sm[i] > 0.45;
    if (on && s < 0) s = i;
    if (!on && s >= 0) { let w = 0, c = 0; for (let k = s; k < i; k++) { w += sm[k]; c += sm[k] * (k + 0.5); } segs.push({ a: s, b: i, mass: w, u: c / w / N }); s = -1; }
  }
  // 太長的一段（> 板長 45%）多半是腿/影子整片蓋住或板面本身花紋 → 拆不出兩隻腳就不採用
  const good = segs.filter((g) => (g.b - g.a) / N < 0.45 && (g.b - g.a) >= 2).sort((a, b) => b.mass - a.mass).slice(0, 2);
  return { feet: good.map((g) => g.u), prof: sm, med, segs };
}

// 立在地上（側拍）：姿勢模型的腳 → 每隻腳 = 腳跟與腳尖的中點（畫面像素）
export function feetFromPose(lm, W, H) {
  if (!lm) return [];
  const f = (a, b) => (lm[a].visibility ?? 1) > 0.4 && (lm[b].visibility ?? 1) > 0.4 ? { x: (lm[a].x + lm[b].x) / 2 * W, y: (lm[a].y + lm[b].y) / 2 * H } : null;
  return [f(29, 31), f(30, 32)].filter(Boolean);
}

// 照片用：先整張找；信心低（< 0.3）再試「轉 90°」與「中間 70% 放大」，取信心最高的（實測俯拍照有些轉 90° 才找得到）
export function detectBest(det, src) {
  const W = src.width, H = src.height;
  let best = bestBoard(det.detect(src));
  if (best && best.score >= 0.3) return best;
  const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); return c; };
  const rot = mk(H, W, (g) => { g.translate(H, 0); g.rotate(Math.PI / 2); g.drawImage(src, 0, 0); });
  const r = bestBoard(det.detect(rot));
  if (r && (!best || r.score > best.score)) best = { x: r.y, y: H - (r.x + r.w), w: r.h, h: r.w, score: r.score, rot: true };
  const cw = Math.round(W * 0.7), ch = Math.round(H * 0.7), ox = Math.round(W * 0.15), oy = Math.round(H * 0.15);
  const crop = mk(cw, ch, (g) => g.drawImage(src, ox, oy, cw, ch, 0, 0, cw, ch));
  const c = bestBoard(det.detect(crop));
  if (c && (!best || c.score > best.score)) best = { x: c.x + ox, y: c.y + oy, w: c.w, h: c.h, score: c.score };
  return best;
}
