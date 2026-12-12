// 滑伴 · 手持模式遊戲頁：安全提醒 → 要權限 → 5 秒站穩校正 → 往腳尖壓一下 → 3、2、1 → 遊戲 → 結算星星
import { HandSensor } from './hand.js';
import { GAMES } from './games.js';
import { STAGES, progress, nextId } from './stages.js';
import { voice } from './voice.js';
import { sfx } from './sfx.js';
import { haptic, confetti } from './juice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const PRAISE = ['很好！', '漂亮！', '太帥了！', '就是這樣！', '穩！'];

export async function render(page, stageId, app) {
  const st = STAGES.find((s) => s.id === stageId && s.type === 'hand') || STAGES.find((s) => s.type === 'hand');
  page.classList.add('full');
  page.innerHTML = '';
  const el = h(`<div class="play">
    <div class="p3d"><canvas id="av"></canvas>
      <div class="phud"><div class="pill" id="sc">0</div><div class="pill combo hidden" id="cb">×0</div><div class="pill" id="tm"></div></div>
      <div class="ptitle">${st.icon} ${st.id} ${st.name}</div>
    </div>
    <div class="pgame"><canvas id="gc"></canvas><div class="pcue" id="cue"></div></div>
    <button class="stopbig" id="stop">■ 停</button>
    <div class="pover" id="ov"></div>
  </div>`);
  page.append(el);
  const $ = (s) => el.querySelector(s);
  const gc = $('#gc'), g = gc.getContext('2d');
  const sensor = new HandSensor();
  let game = null, raf = 0, phase = 'intro', avatar = null, stopped = false, lastFrame = performance.now(), offEv = null;
  window.__play = { get game() { return game; }, sensor, get phase() { return phase; } };

  // ── 3D 教練（學你的樣子）：晚一點載入，載不到也能玩 ──
  (async () => {
    try {
      const [{ Stage }, { MOTIONS }, { solve, merge }] = await Promise.all([import('./avatar.js'), import('./motions.js'), import('./rig.js')]);
      if (stopped) return;
      const S = new Stage($('#av'));
      S.renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
      S.controls.enabled = false; S.setMirror(app.isGoofy());
      S.camera.position.set(0, 1.55, -3.3); S.controls.target.set(0, 0.72, 0); S.controls.update();
      S.clip = null;
      const base = MOTIONS.stance.keys[0].full;
      avatar = { S, solve, base, merge, idle: MOTIONS.stance };
      S.onFrame = null;
      // 沒在玩的時候，教練自己做示範動作
      const demo = MOTIONS[st.motion] || MOTIONS.stance;
      avatar.demo = demo; S.play(demo);
    } catch (e) { console.warn('3D 教練載入失敗', e); $('#av').style.display = 'none'; }
  })();
  const poseAvatar = (q) => {
    if (!avatar) return;
    const { S, solve, base } = avatar;
    if (S.clip) S.clip = null;
    const P = structuredClone(base);
    P.board = { ...P.board, roll: clamp(q.toe * 1.1, -14, 14), yaw: q.yaw || 0, pitch: q.pitch || 0, pivot: q.pitch ? -0.22 : 0, pos: [0, (q.air || 0) * 0.28, 0] };
    P.lean = 6 + clamp(q.toe, -12, 12) * 0.9;
    P.side = clamp(q.side, -12, 12) * 0.9;
    P.pelvis = [P.pelvis[0], P.pelvis[1] - (q.crouch || 0) * 1.3 + (q.air || 0) * 0.28, P.pelvis[2] + clamp(q.toe, -12, 12) * 0.004];
    if (q.air) { P.footL.lift = 0; P.footR.lift = 0; }
    const J = solve(P); S.coach.update(J); S.board.update(P.board, 0);
  };

  // ── 回饋（聲音＋語音＋字）──
  const cue = (text, kind = '') => { const c = $('#cue'); c.textContent = text; c.className = 'pcue on ' + kind; clearTimeout(cue._t); cue._t = setTimeout(() => { c.className = 'pcue'; }, 1600); };
  const fx = (type, d) => {
    if (type === 'hit' || type === 'perfect' || type === 'miss') haptic(type);
    if (type === 'hit') { sfx.hit(Math.min(3, 1 + Math.floor((d || 0) / 3))); if (d && d % 5 === 0) voice.say(`連擊 ${d}！`, { key: 'combo', cooldown: 3 }); else voice.say(PRAISE[(d || 0) % PRAISE.length], { key: 'praise', cooldown: 4 }); }
    if (type === 'perfect') { sfx.perfect(); if (d && d % 5 === 0) voice.say(`連擊 ${d}！`, { key: 'combo', cooldown: 3 }); else voice.say('Perfect', { key: 'perfect', cooldown: 4 }); }
    if (type === 'miss') { sfx.miss(); if (d) { cue(d, 'bad'); voice.say(d, { key: 'miss:' + d, cooldown: 5 }); } }
    if (type === 'combo') { sfx.combo(d); const c = $('#cb'); c.textContent = '×' + d; c.classList.remove('hidden'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }
    if (type === 'break') { $('#cb').classList.add('hidden'); }
    if (type === 'hint') { cue(d); voice.say(d, { key: 'hint:' + d, cooldown: 6 }); }
    if (type === 'target') { sfx.whoosh(); voice.say(d, { key: 'tg', cooldown: 0.5, urgent: true }); }
    if (type === 'beat') { sfx.beat(!!d); if (d) voice.say(d, { key: 'beat', cooldown: 0.3, urgent: true }); }
    if (type === 'done') finish(d);
  };

  // ── 畫面大小 ──
  const fit = () => { const r = gc.getBoundingClientRect(); const dpr = Math.min(devicePixelRatio, 2); gc.width = Math.max(1, r.width * dpr); gc.height = Math.max(1, r.height * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const ro = new ResizeObserver(fit); ro.observe(gc); fit();

  // ── 主迴圈 ──
  const loop = (now) => {
    if (stopped) return;
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.05, (now - lastFrame) / 1000); lastFrame = now;
    const W = gc.clientWidth, H = gc.clientHeight;
    g.clearRect(0, 0, W, H);
    if (phase === 'play' && game) {
      game.update(now / 1000, dt, sensor);
      game.draw(g, W, H);
      $('#sc').textContent = Math.round(game.score).toLocaleString();
      const left = game.left; $('#tm').textContent = left != null ? `⏱ ${Math.ceil(left)}` : '';
      poseAvatar(game.pose());
    } else if (phase === 'cal' || phase === 'count') {
      drawCal(W, H, now / 1000);
    }
  };
  // 校正畫面：中間一顆球（讓你看到感測有在動）
  const drawCal = (W, H, t) => {
    const R = Math.min(W, H) * 0.36, cx = W / 2, cy = H / 2;
    g.fillStyle = '#141a26'; g.beginPath(); g.arc(cx, cy, R, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.15)'; g.lineWidth = 2; g.beginPath(); g.arc(cx, cy, R * 0.3, 0, Math.PI * 2); g.stroke();
    if (calRing != null) { g.strokeStyle = '#23d18b'; g.lineWidth = 10; g.beginPath(); g.arc(cx, cy, R + 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * calRing); g.stroke(); }
    const max = 12 / progress.sens;
    const x = sensor.cal ? clamp(sensor.leanRight / max, -1.1, 1.1) : 0, y = sensor.cal ? clamp(-sensor.leanToe / max, -1.1, 1.1) : 0;
    g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(cx + x * R, cy + y * R, R * 0.09, 0, Math.PI * 2); g.fill();
    if (calText) { g.fillStyle = '#fff'; g.font = `900 ${Math.round(R * 0.32)}px -apple-system, "PingFang TC", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(calText, cx, cy); }
  };
  let calRing = null, calText = '';

  const ov = $('#ov');
  const panel = (html) => { ov.innerHTML = ''; ov.append(h(`<div class="ppanel">${html}</div>`)); ov.classList.add('on'); return ov.firstElementChild; };
  const hidePanel = () => { ov.classList.remove('on'); ov.innerHTML = ''; };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // ── 1. 開場：怎麼拿手機＋（第一次）安全提醒 ──
  const intro = () => {
    phase = 'intro';
    const safe = !progress.seenSafety();
    const p = panel(`
      <div class="big-ic">${st.icon}</div><h2>${st.name}</h2>
      <p class="how">${st.how}</p>
      <div class="holdtip"><b>📱 怎麼拿手機</b>：雙手拿在胸前，<b>手肘夾緊、貼著身體</b>，螢幕對著你。手機跟著上半身一起動，教練才量得到你往哪邊傾。</div>
      ${safe ? `<div class="safety1"><b>⛑ 安全第一（只顯示這一次）</b><ul>
        <li>手持遊戲只在<b>板子不會滾</b>的地方玩：草地、地毯，或先不上板、站在地上玩。</li>
        <li><b>不要邊滑邊看手機。</b>要真的滑的關卡，手機放口袋、用耳機聽。</li>
        <li>安全帽、護腕、護膝、護肘戴好。覺得不穩就下板——按下面大大的「停」。</li></ul></div>` : ''}
      <div class="stars-need">⭐ ${st.stars}</div>
      <button class="btn pri huge" id="go">${safe ? '我知道了，開始' : '開始'}</button>
      <button class="btn" id="back">回地圖</button>`);
    p.querySelector('#back').onclick = () => app.go('home');
    p.querySelector('#go').onclick = async () => {
      voice.unlock(); sfx.unlock();
      try { await HandSensor.permit(); }
      catch (e) { panel(`<h2>需要動作感測</h2><p class="how">${e.message}。<br>iPhone：用 Safari 打開 https 網址，按「允許」。如果之前按了「不允許」，把 Safari 分頁關掉重開再試。</p><button class="btn pri huge" id="re">再試一次</button><button class="btn" id="back">回地圖</button>`);
        ov.querySelector('#re').onclick = intro; ov.querySelector('#back').onclick = () => app.go('home'); return; }
      if (safe) progress.setSafety();
      calibrate();
    };
  };

  // ── 2. 校正：站穩 5 秒 → 往腳尖壓一下 → 回中間 ──
  const calibrate = async () => {
    hidePanel(); phase = 'cal';
    if (!sensor.running) { sensor.start(); offEv = sensor.on(onSensor); }
    try { await keepAwake(true); } catch (e) { /* 沒有也沒關係 */ }
    sensor.cal = null;
    calText = '站穩'; calRing = 0; cue('站上板子、站穩，膝蓋微彎'); voice.say('站上板子，膝蓋微彎，站穩五秒', { force: true, urgent: true });
    await sleep(1200); if (stopped) return;
    if (sensor.n < 5) { phase = 'intro'; panel(`<h2>收不到感測資料</h2><p class="how">這台裝置沒有送出動作感測資料。請確認是用手機的 Safari 打開，並允許「動作與方向」。</p><button class="btn pri huge" id="re">再試一次</button><button class="btn" id="back">回地圖</button>`); ov.querySelector('#re').onclick = calibrate; ov.querySelector('#back').onclick = () => app.go('home'); return; }
    sensor.beginCal();
    const T = 5000, t0 = performance.now();
    while (performance.now() - t0 < T) { if (stopped) return; sensor.calSample(); calRing = (performance.now() - t0) / T; calText = String(Math.ceil((T - (performance.now() - t0)) / 1000)); await sleep(50); }
    sensor.finishStill();
    sfx.tick();
    if (sensor.cal.noise > 4) { cue('有點晃，沒關係，玩的時候會越來越穩'); }
    // 往腳尖壓
    calText = '腳尖'; calRing = null; cue('身體輕輕往腳尖壓一下，再回來'); voice.say('身體輕輕往腳尖壓一下，再回到中間', { force: true, urgent: true });
    const t1 = performance.now(); let peak = 0;
    while (performance.now() - t1 < 3500) { if (stopped) return; peak = Math.max(peak, sensor.learnToe() || 0); await sleep(30); }
    const learned = sensor.finishToe();
    if (!learned) cue('沒量到往腳尖，先用預設方向');
    sensor.recenterYaw();
    // 3、2、1
    phase = 'count'; calRing = null;
    for (const n of ['3', '2', '1']) { if (stopped) return; calText = n; sfx.count(false); await sleep(700); }
    calText = ''; sfx.count(true); voice.say('開始！', { force: true, urgent: true });
    start();
  };
  window.__play.calibrate = calibrate;

  // ── 3. 遊戲 ──
  const start = () => {
    const G = GAMES[st.game];
    game = new G({ sens: progress.sens, goofy: app.isGoofy(), fx });
    game.S = sensor; game.begin(performance.now() / 1000);
    sensor.recenterYaw();
    phase = 'play'; $('#cb').classList.add('hidden');
  };
  const onSensor = (type, d) => {
    if (type === 'tick') return;
    if (type === 'fall') return showFall();
    if (type === 'rolling' && phase === 'play' && ['balance', 'targets', 'carve', 'manual'].includes(st.game)) { sfx.warn(); haptic('warn'); cue('板子在滾！手持遊戲請在草地或地毯上玩', 'bad'); voice.say('板子在滾，請到草地或地毯上玩', { key: 'roll', cooldown: 10, urgent: true }); return; }
    if (phase === 'play' && game) game.event(type, d);
  };

  // ── 4. 結算 ──
  const finish = (r) => {
    if (phase === 'result') return;
    phase = 'result';
    const rep = progress.report(st.id, { stars: r.stars, score: r.score });
    app.logSession('game', `${st.id} ${st.name} ${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)} ${r.score} 分`);
    const nx = nextId(st.id), nxs = STAGES.find((s) => s.id === nx);
    const p = panel(`
      <div class="res-stars">${[0, 1, 2].map((i) => `<span class="st" data-i="${i}">★</span>`).join('')}</div>
      <h2>${r.stars === 3 ? '完美過關！' : r.stars ? '過關！' : '再挑戰一次！'}</h2>
      <div class="res-score">${r.score.toLocaleString()} <small>分</small></div>
      <p class="how">${r.detail}${rep.newBest ? '<br>🏅 新紀錄！' : ''}<br>🔥 連續 ${progress.streak()} 天・⭐ 總共 ${progress.totalStars()} 顆</p>
      ${rep.unlocked ? `<div class="unlock">🔓 解鎖：${nxs.icon} ${nxs.name}</div>` : ''}
      <div class="tipbox">🧑‍🏫 教練小提醒：${tipFor(st, r)}</div>
      ${nxs && progress.unlocked(nx) ? `<button class="btn pri huge" id="next">下一關：${nxs.icon} ${nxs.name}</button>` : ''}
      <div class="btnrow"><button class="btn" id="again">再玩一次</button><button class="btn" id="map">回地圖</button></div>`);
    r.stars ? sfx.fanfare() : sfx.miss();
    if (r.stars) { haptic('win'); setTimeout(() => confetti({ n: 60 + r.stars * 40 }), 450); }
    p.querySelectorAll('.st').forEach((s, i) => { if (i < r.stars) setTimeout(() => { s.classList.add('on'); sfx.star(i); haptic('star'); }, 500 + i * 380); });
    voice.say(r.stars ? `${r.stars} 顆星！${r.score} 分` : '再試一次，你可以的', { force: true });
    p.querySelector('#again').onclick = () => { calibrate(); };
    p.querySelector('#map').onclick = () => app.go('home');
    const nb = p.querySelector('#next'); if (nb) nb.onclick = () => app.go('stage', nx);
    window.__play.result = r;
  };

  // ── 跌倒／停 ──
  const showFall = () => {
    if (phase === 'fall') return; const prev = phase; phase = 'fall';
    voice.say('還好嗎？沒事的話按我沒事', { force: true, urgent: true }); if (navigator.vibrate) navigator.vibrate([300, 200, 300]);
    const f = h(`<div class="fall"><h2>還好嗎？</h2><p>手機掉了或有很大的衝擊。<br>（可能是誤判）</p><button class="btn ok" id="ok">我沒事</button><a class="btn" style="background:#fff;color:#a00;text-decoration:none" href="tel:119">需要幫忙：撥 119</a></div>`);
    document.body.append(f);
    f.querySelector('#ok').onclick = () => { f.remove(); phase = prev === 'play' ? 'intro' : prev; game = null; voice.say('好，慢慢來', { force: true }); intro(); };
  };
  $('#stop').onclick = () => {
    voice.stop();
    if (phase === 'play' || phase === 'cal' || phase === 'count') {
      phase = 'paused'; game = null; calText = '';
      panel(`<h2>停下來了</h2><p class="how">先下板、站穩。準備好再繼續。</p><button class="btn pri huge" id="re">重新開始這關</button><button class="btn" id="map">回地圖</button>`);
      ov.querySelector('#re').onclick = calibrate; ov.querySelector('#map').onclick = () => app.go('home');
    } else app.go('home');
  };

  raf = requestAnimationFrame(loop);
  intro();
  if (new URLSearchParams(location.search).get('autoplay')) setTimeout(() => ov.querySelector('#go')?.click(), 300);
  return () => {
    stopped = true; cancelAnimationFrame(raf); sensor.stop(); offEv?.(); ro.disconnect(); keepAwake(false);
    avatar?.S.dispose(); voice.stop(); page.classList.remove('full'); document.querySelector('.fall')?.remove();
  };
}

function tipFor(st, r) {
  const T = {
    balance: '雙腳踩在前後輪架螺絲上方，膝蓋像坐椅子一樣彎（SGB、SLAG）。',
    targets: '壓腳趾、壓腳跟就是轉彎的基本功——熟了再邊滑邊練（SLAG）。',
    squat: '從站姿蹲到屈膝深蹲再站起來，背打直、用膝蓋蹲（SGB）。',
    ollie: '研究發現熟手是「蹲下立刻跳」，初學者會停在下面（Walsh 2006）。落地一定要屈膝（SKS）。',
    tictac: '頭保持在板子中間上方，用肩膀和髖部帶著轉（SGB、SLAG）。',
    kickturn: '肩膀先轉，板子跟著來（SKS）。',
    manual: '重心在後輪架上方，不是踩在板尾上；壓太多板尾會磨地（SKS）。',
    carve: '眼睛看要去的方向，不要看板子（SKS、SLAG）。',
  };
  return T[st.game] || '慢慢來，控制比速度重要（SLAG）。';
}

let _wl = null;
async function keepAwake(on) {
  try { if (on && 'wakeLock' in navigator && !_wl) { _wl = await navigator.wakeLock.request('screen'); _wl.addEventListener?.('release', () => { _wl = null; }); } else if (!on && _wl) { await _wl.release(); _wl = null; } } catch (e) { /* 不支援 */ }
}
