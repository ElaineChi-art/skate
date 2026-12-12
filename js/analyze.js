// 滑伴 · 影片分析：選一段影片（腳架或朋友幫錄）→ 逐格跑姿勢 → 時間軸、每次 ollie 的成績、可拖曳回看骨架
import { loadPose, PoseTracker, drawSkeleton } from './pose.js';
import { Coach } from './coach.js';
import { voice } from './voice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export async function analyzeVideo(page, file, skill, app) {
  page.innerHTML = '';
  const el = h(`<div class="cam" style="background:#0d1117">
    <video id="v" playsinline muted style="object-fit:contain"></video><canvas class="ov" id="ov"></canvas>
    <div class="hud"><div class="row"><div class="sel">🎞 ${skill.icon} ${skill.name}・影片分析</div><button class="round" id="x">✕</button></div>
      <div class="note" id="prog" style="margin:0">分析中… 0%</div></div>
    <div class="bottom" style="flex-direction:column;align-items:stretch">
      <canvas id="tl" height="70" style="width:100%;height:70px;background:rgba(13,17,23,.85);border-radius:12px"></canvas>
      <input type="range" id="sc" min="0" max="1000" value="0" style="width:100%">
      <div id="sum" class="note" style="margin:0;max-height:26vh;overflow:auto"></div>
    </div></div>`);
  page.append(el);
  const $ = (s) => el.querySelector(s);
  const v = $('#v'); v.src = URL.createObjectURL(file);
  await new Promise((r) => { v.onloadedmetadata = r; });
  const lm = await loadPose({ model: 'full', mode: 'VIDEO' });
  const tracker = new PoseTracker(); tracker.aspect = v.videoWidth / v.videoHeight;
  // 逐格：每 1/15 秒取一格
  const frames = []; const reps = [];
  voice.setOn(voice.on); const wasOn = voice.on; voice.on = false;   // 分析時不要講話
  const coach = new Coach(skill, { onRep: (n, info) => reps.push({ ...info, t: v.currentTime }) });
  const step = 1 / 15, dur = v.duration;
  for (let t = 0; t < dur; t += step) {
    v.currentTime = t; await new Promise((r) => { v.onseeked = r; });
    const res = lm.detectForVideo(v, Math.round(t * 1000) + 1);
    const f = tracker.push(res, t * 1000);
    if (f) coach.update(f);
    frames.push(f ? { t, p2: f.p2, m: f.m, bad: (skill.checks || []).filter((c) => !c.ok(c.value(f.m), f.m)).map((c) => c.id) } : { t });
    $('#prog').textContent = `分析中… ${Math.round(t / dur * 100)}%`;
  }
  voice.on = wasOn;
  $('#prog').textContent = `分析完成：${frames.filter((f) => f.m).length}/${frames.length} 格偵測到人`;
  // 時間軸：膝蓋彎曲（橘線）＋ 每格是否有錯（下方色條）
  const tl = $('#tl'), g = tl.getContext('2d'); tl.width = tl.clientWidth * devicePixelRatio; tl.height = 70 * devicePixelRatio; g.scale(devicePixelRatio, devicePixelRatio);
  const W = tl.clientWidth, H = 70;
  g.strokeStyle = '#ffb02e'; g.lineWidth = 2; g.beginPath();
  frames.forEach((f, i) => { if (!f.m) return; const x = i / frames.length * W, y = H - 14 - Math.min(90, f.m.kneeFlex) / 90 * (H - 22); i ? g.lineTo(x, y) : g.moveTo(x, y); });
  g.stroke();
  frames.forEach((f, i) => { g.fillStyle = !f.m ? '#333' : f.bad.length ? '#ff7a30' : '#23d18b'; g.fillRect(i / frames.length * W, H - 8, W / frames.length + 0.5, 8); });
  reps.forEach((r) => { g.fillStyle = '#fff'; g.fillRect(r.t / dur * W - 1, 0, 2, H - 10); });
  g.fillStyle = '#93a0b4'; g.font = '10px sans-serif'; g.fillText('膝蓋彎曲', 4, 11);
  // 總結
  const det = frames.filter((f) => f.m);
  const cnt = {}; det.forEach((f) => f.bad.forEach((b) => cnt[b] = (cnt[b] || 0) + 1));
  const checks = skill.checks || [];
  let html = `<b>總結</b>：偵測到人的時間裡，`;
  html += checks.length ? checks.map((c) => `${c.label} ${Math.round((1 - (cnt[c.id] || 0) / Math.max(1, det.length)) * 100)}% 做到`).join('、') : '這招沒有自動檢查項目';
  if (reps.length) html += `<br>共 ${reps.length} 次：` + reps.map((r, i) => `#${i + 1} ${r.ok ? '✅' : '⚠️'}${r.land != null ? ` 落地膝 ${Math.round(r.land)}°` : ''}${r.paused ? '・蹲著停太久' : ''}`).join('　');
  const top = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  if (top) { const c = checks.find((x) => x.id === top[0]); html += `<br>最該先改：<b style="color:#ff7a30">${c?.cue}</b>`; }
  html += `<br><span style="font-size:12px">拖曳下方滑桿回看每一格的骨架；橘色＝該格有要調整的地方。超過約 4 公尺偵測會變差（MediaPipe 模型卡）。</span>`;
  $('#sum').innerHTML = html;
  if (reps.length || checks.length) app.logSession('cam', `影片分析・${skill.name}${reps.length ? ` ${reps.length} 次` : ''}`);
  // 回看
  const ov = $('#ov'), ctx = ov.getContext('2d');
  const show = async (i) => {
    const f = frames[i]; if (!f) return;
    v.currentTime = f.t; await new Promise((r) => { v.onseeked = r; });
    const Wc = ov.clientWidth, Hc = ov.clientHeight; ov.width = Wc * devicePixelRatio; ov.height = Hc * devicePixelRatio;
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0); ctx.clearRect(0, 0, Wc, Hc);
    if (!f.m) return;
    const s = Math.min(Wc / v.videoWidth, Hc / v.videoHeight), dw = v.videoWidth * s, dh = v.videoHeight * s;
    ctx.save(); ctx.translate((Wc - dw) / 2, (Hc - dh) / 2);
    const bad = new Set(); f.bad.forEach((id) => (checks.find((c) => c.id === id)?.joints || []).forEach((j) => bad.add(j)));
    drawSkeleton(ctx, f, dw, dh, { bad }); ctx.restore();
  };
  $('#sc').oninput = (e) => show(Math.round(e.target.value / 1000 * (frames.length - 1)));
  show(0);
  $('#x').onclick = () => { URL.revokeObjectURL(v.src); app.go('skill', skill.id); };
  const med = (k) => { const a = det.map((f) => f.m[k]).sort((x, y) => x - y); return Math.round(a[a.length >> 1] * 100) / 100; };
  window.__trace = frames.map((f) => f.m ? [Math.round(f.t * 100) / 100, Math.round(f.m.kneeFlex), Math.round(f.m.feetY2 * 1000) / 1000, Math.round(f.m.bodyH2 * 1000) / 1000, Math.round(f.m.shYaw), f.m.fullBody ? 1 : 0] : [f.t]);
  window.__analysis = { frames: frames.length, detected: det.length, reps, cnt, med: Object.fromEntries(['kneeFlexL', 'kneeFlexR', 'headYaw', 'headPitch', 'torsoLean', 'kneeGap', 'center', 'headCenter', 'stance', 'faceCam'].map((k) => [k, med(k)])) };
}
