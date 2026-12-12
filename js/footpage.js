// 滑伴 · 腳位掃描：鏡頭找到滑板 → 在板子上畫出「腳應該踩的位置」(AR 腳印) → 拍照檢查你的腳 → 「前腳往板頭一點」
// 兩種拍法：① 手機拿在胸前往下拍（後鏡頭）② 手機立在地上自拍（倒數 5 秒，姿勢模型找腳跟/腳尖）
// 找不到板子或腳 → 你自己拖圓點對齊（一定可以完成）。全部在手機上算，照片不上傳。
import { loadDetector, bestBoard, detectBest, boxToAxis, feetFromColor, feetFromPose, judgeFeet, toBoard, fromBoard, FOOT_PRESETS } from './detect.js';
import { STAGES, progress, nextId } from './stages.js';
import { voice } from './voice.js';
import { sfx } from './sfx.js';
import { haptic, confetti } from './juice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };

export async function render(page, stageId, app) {
  const st = STAGES.find((s) => s.id === stageId && s.type === 'foot');
  let preset = st?.preset || 'ride';
  page.classList.add('full'); page.innerHTML = '';
  const el = h(`<div class="foot">
    <video id="v" playsinline muted autoplay></video><canvas id="cv"></canvas>
    <div class="ftop"><button class="round" id="back">‹</button><div class="title">👟 腳位掃描${st ? `・${st.id}` : ''}</div><button class="round" id="vo">${voice.on ? '🔊' : '🔇'}</button></div>
    <div class="fseg" id="pre">${Object.entries(FOOT_PRESETS).map(([k, p]) => `<button data-p="${k}">${p.name}</button>`).join('')}</div>
    <div class="fmsg" id="msg"></div>
    <div class="fbottom" id="bot"></div>
    <input type="file" accept="image/*" id="fi" class="hidden">
    <div class="pover on" id="ov"></div>
  </div>`);
  page.append(el);
  const $ = (s) => el.querySelector(s);
  const video = $('#v'), cv = $('#cv'), g = cv.getContext('2d');
  let stream = null, mode = null, live = false, raf = 0, det = null, lastDet = 0, liveBox = null, shot = null, stopped = false;
  let noseLeft = !app.isGoofy();     // 往下拍：regular 板頭在你左手邊
  const S = { axis: null, feet: [], judged: null, src: '' };
  window.__foot = { S, get shot() { return shot; } };

  const paintPreset = () => el.querySelectorAll('[data-p]').forEach((b) => b.classList.toggle('on', b.dataset.p === preset));
  el.querySelectorAll('[data-p]').forEach((b) => b.onclick = () => { preset = b.dataset.p; paintPreset(); if (shot) analyze(false); });
  paintPreset();
  const msg = (t, kind = '') => { $('#msg').innerHTML = t; $('#msg').className = 'fmsg ' + kind; };
  $('#back').onclick = () => app.go(st ? 'stage' : 'home', st?.id);
  $('#vo').onclick = (e) => { voice.setOn(!voice.on); e.target.textContent = voice.on ? '🔊' : '🔇'; };

  const fit = () => { const dpr = Math.min(devicePixelRatio, 2); cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; g.setTransform(dpr, 0, 0, dpr, 0, 0); };
  const ro = new ResizeObserver(() => { fit(); if (shot) drawShot(); }); ro.observe(cv);

  // ── 開場選擇 ──
  const ov = $('#ov');
  const choose = () => {
    stopCam(); shot = null; ov.classList.add('on');
    ov.innerHTML = `<div class="ppanel"><div class="big-ic">👟</div><h2>腳位掃描</h2>
      <p class="how">教練在板子上畫出<b>腳該踩的位置</b>，拍一張照片幫你檢查。<br>目前：<b>${FOOT_PRESETS[preset].name}</b>（${FOOT_PRESETS[preset].src}）</p>
      <button class="btn pri huge" id="m1">📱 手機拿在胸前往下拍</button>
      <button class="btn" id="m2">🧍 手機立在地上自拍（倒數 5 秒）</button>
      <button class="btn" id="m3">🖼 用一張照片</button>
      <div class="note">站在<b>草地或地毯</b>上（板子不會滾）。照片只在這支手機上分析，不會上傳。偵測不到也沒關係，可以自己拖圓點對齊。</div></div>`;
    ov.querySelector('#m1').onclick = () => startCam('top');
    ov.querySelector('#m2').onclick = () => startCam('stand');
    ov.querySelector('#m3').onclick = () => $('#fi').click();
  };
  $('#fi').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    const img = new Image(); img.src = URL.createObjectURL(f); await img.decode();
    mode = mode || 'top'; takeFrom(img, img.naturalWidth, img.naturalHeight);
  };

  // ── 相機＋即時 AR 腳印 ──
  async function startCam(m) {
    mode = m; voice.unlock(); sfx.unlock();
    noseLeft = m === 'top' ? !app.isGoofy() : app.isGoofy();   // 立在前方拍你：你的左邊在畫面右邊
    ov.innerHTML = `<div class="ppanel"><h2>開相機中…</h2><p class="how">第一次要下載板子偵測模型（約 4.6 MB），之後離線也能用。</p></div>`;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: m === 'top' ? 'environment' : 'user', width: { ideal: 1280 }, height: { ideal: 720 } } });
      video.srcObject = stream; await video.play();
      video.style.transform = m === 'stand' && !window.__noMirror ? 'scaleX(-1)' : '';
    } catch (e) { ov.innerHTML = `<div class="ppanel"><h2>打不開相機</h2><p class="how">${e.name === 'NotAllowedError' ? '沒有相機權限：到「設定 → Safari → 相機」改成允許' : e.message}<br>也可以改用「用一張照片」。</p><button class="btn pri huge" id="b">回上一步</button></div>`; ov.querySelector('#b').onclick = choose; return; }
    ov.classList.remove('on'); video.style.display = 'block';
    loadDetector('IMAGE').then((d) => { det = d; }).catch((e) => { console.warn(e); msg('板子偵測模型載入失敗，可以直接拍照後自己對齊', 'bad'); });
    live = true; loop();
    if (m === 'top') {
      msg('讓<b>整塊板子橫在畫面中間</b>，畫面出現綠框和腳印就對了');
      voice.say('手機拿在胸前往下拍，讓整塊板子橫在畫面中間', { force: true });
      $('#bot').innerHTML = `<button class="btn" id="cb">換拍法</button><button class="btn pri" id="snap">📸 拍照檢查</button>`;
    } else {
      msg('手機立在地上、離板子約 2 公尺，鏡頭對著你的<b>正面（腳尖那側）</b>，整塊板子和雙腳都要入鏡');
      voice.say('把手機立在地上，對著你的正面，按拍照後有五秒可以站好', { force: true });
      $('#bot').innerHTML = `<button class="btn" id="cb">換拍法</button><button class="btn pri" id="snap">⏱ 5 秒後拍照</button>`;
    }
    $('#cb').onclick = choose;
    $('#snap').onclick = async () => {
      if (mode === 'stand') { for (let i = 5; i > 0; i--) { if (stopped || !live) return; msg(`<span class="countbig">${i}</span>`); sfx.count(false); if (i <= 3) voice.say(String(i), { force: true, urgent: true }); await new Promise((r) => setTimeout(r, 1000)); } sfx.count(true); }
      const c = document.createElement('canvas'); c.width = video.videoWidth; c.height = video.videoHeight; c.getContext('2d').drawImage(video, 0, 0);
      takeFrom(c, c.width, c.height);
    };
  }
  function stopCam() { live = false; cancelAnimationFrame(raf); if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null; video.style.display = 'none'; }

  // 影片在畫面上的位置（object-fit: cover）
  const coverMap = (vw, vh) => { const W = cv.clientWidth, H = cv.clientHeight, s = Math.max(W / vw, H / vh); return { s, ox: (W - vw * s) / 2, oy: (H - vh * s) / 2 }; };
  const small = document.createElement('canvas');
  function loop() {
    if (!live || stopped) return;
    raf = requestAnimationFrame(loop);
    if (video.readyState < 2) return;
    const W = cv.clientWidth, H = cv.clientHeight; g.clearRect(0, 0, W, H);
    const vw = video.videoWidth, vh = video.videoHeight, now = performance.now();
    if (det && now - lastDet > 330) {
      lastDet = now;
      const k = 384 / Math.max(vw, vh); small.width = Math.round(vw * k); small.height = Math.round(vh * k);
      small.getContext('2d').drawImage(video, 0, 0, small.width, small.height);
      try { const b = bestBoard(det.detect(small)); liveBox = b ? { x: b.x / k, y: b.y / k, w: b.w / k, h: b.h / k, score: b.score, t: now } : (liveBox && now - liveBox.t < 900 ? liveBox : null); } catch (e) { console.warn(e); }
    }
    if (liveBox) {
      const m = coverMap(vw, vh), mir = mode === 'stand' && video.style.transform;
      const X = (x) => mir ? W - (m.ox + x * m.s) : m.ox + x * m.s, Y = (y) => m.oy + y * m.s;
      const ax = boxToAxis(liveBox, noseLeft);   // 原始影像座標；畫的時候 X() 會處理鏡像
      const axS = { nose: { x: X(ax.nose.x), y: Y(ax.nose.y) }, tail: { x: X(ax.tail.x), y: Y(ax.tail.y) } };
      g.strokeStyle = '#23d18b'; g.lineWidth = 3; g.setLineDash([10, 8]);
      g.strokeRect(Math.min(X(liveBox.x), X(liveBox.x + liveBox.w)), Y(liveBox.y), Math.abs(liveBox.w * m.s), liveBox.h * m.s); g.setLineDash([]);
      drawTargets(axS, mode === 'stand');
      msg(ax.diag ? '板子斜斜的——把板子轉成<b>橫的</b>，腳印會比較準' : '✓ 找到板子！綠色腳印 = 腳該踩的位置', ax.diag ? '' : 'good');
    }
  }

  // 在板子上畫目標腳印（u = 0 板尾 … 1 板頭）
  function drawTargets(axis, side) {
    const P = FOOT_PRESETS[preset];
    const shoe = (u, ang, label, color) => {
      const c = fromBoard(u, 0, axis), len = Math.hypot(axis.nose.x - axis.tail.x, axis.nose.y - axis.tail.y);
      const a = Math.atan2(axis.nose.y - axis.tail.y, axis.nose.x - axis.tail.x);
      g.save(); g.translate(c.x, c.y);
      g.rotate(a + Math.PI / 2);
      const sl = side ? len * 0.06 : len * 0.33, sw = side ? len * 0.22 : len * 0.12;   // 側拍時腳印只畫成板面上的一小段
      g.rotate(-(ang || 0) * Math.PI / 180);
      g.fillStyle = color + '55'; g.strokeStyle = color; g.lineWidth = 3;
      g.beginPath(); g.ellipse(0, 0, sw / 2, sl / 2, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      g.restore();
      g.fillStyle = '#fff'; g.font = '800 14px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center';
      g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 4; g.strokeText(label, c.x, c.y - (side ? 26 : len * 0.2)); g.fillText(label, c.x, c.y - (side ? 26 : len * 0.2));
    };
    shoe(P.front, P.frontAng, '前腳', '#23d18b');
    if (P.back != null) shoe(P.back, P.backAng, '後腳', '#3aa0ff');
    // 板頭標示
    if (!shot) { g.fillStyle = '#ffb02e'; g.beginPath(); g.arc(axis.nose.x, axis.nose.y, 8, 0, Math.PI * 2); g.fill();
      g.font = '800 13px -apple-system, "PingFang TC", sans-serif'; g.fillText('板頭', axis.nose.x, axis.nose.y + 24); }
  }

  // ── 拍好的照片：偵測板子＋腳 → 可以拖的圓點 → 判斷 ──
  async function takeFrom(src, w, hh) {
    stopCam(); ov.classList.remove('on');
    const c = document.createElement('canvas'); const k = Math.min(1, 1280 / Math.max(w, hh)); c.width = Math.round(w * k); c.height = Math.round(hh * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    shot = { c, w: c.width, h: c.height };
    msg('分析中…'); drawShot();
    try { det = det || await loadDetector('IMAGE'); } catch (e) { det = null; }
    let b = null; try { b = det ? detectBest(det, c) : null; } catch (e) { console.warn(e); }
    if (b) { S.axis = boxToAxis(b, noseLeft); S.box = b; S.src = `找到板子（信心 ${Math.round(b.score * 100)}%）`; }
    else { S.axis = { tail: { x: c.width * (noseLeft ? 0.8 : 0.2), y: c.height * 0.55 }, nose: { x: c.width * (noseLeft ? 0.2 : 0.8), y: c.height * 0.55 } }; S.box = null; S.src = '沒找到板子 → 請把<b>橘色（板頭）和藍色（板尾）圓點</b>拖到板子兩端'; }
    // 找腳：先試姿勢模型（立在地上拍），不行再用顏色
    S.feet = []; S.how = ''; S.moved = null;
    if (mode === 'stand') {
      try {
        const { loadPose } = await import('./pose.js');
        const lm = await loadPose({ model: 'lite', mode: 'IMAGE' });
        const r = lm.detect(c); const fp = feetFromPose(r.landmarks?.[0], c.width, c.height);
        if (fp.length) { S.feet = fp.map((p) => toBoard(p, S.axis).u); S.how = '用姿勢模型找到腳（腳跟與腳尖中點）'; }
      } catch (e) { console.warn('pose', e); }
    }
    if (!S.feet.length && b) {
      const fr = feetFromColor(c.getContext('2d').getImageData(0, 0, c.width, c.height), S.axis);
      S.feet = fr.feet; S.how = fr.feet.length ? '用顏色規則猜腳的位置（不一定準，請拖到鞋子正中間）' : '';
    }
    // 找不到腳：圓點先放在板子中間附近（故意不放在目標上），要你拖到鞋子上才判斷
    const need = FOOT_PRESETS[preset].back != null ? 2 : 1;
    S.guessed = S.feet.length < need;
    if (S.guessed && S.feet.length) S.how = '';
    while (S.feet.length < 2) S.feet.push(S.feet.length ? 0.42 : 0.55);
    analyze(true);
  }

  function analyze(speak) {
    S.judged = judgeFeet(S.feet, preset);
    drawShot();
    const J = S.judged;
    if (S.guessed) {
      msg(`${S.src}<br>找不到腳 → 把兩個<b>粉紅圓點</b>拖到你兩隻鞋子的正中間，教練就會告訴你怎麼調整`);
      $('#bot').innerHTML = `<button class="btn" id="redo">重拍</button><button class="btn" id="flip">⇄ 板頭換邊</button><button class="btn pri" id="done" disabled style="opacity:.5">先拖圓點</button>`;
      $('#redo').onclick = () => mode && mode !== 'file' ? startCam(mode) : choose();
      $('#flip').onclick = () => { const a = S.axis; S.axis = { nose: a.tail, tail: a.nose }; S.feet = S.feet.map((u) => 1 - u); analyze(false); };
      if (speak) voice.say('請把粉紅色圓點拖到你的鞋子上', { force: true, urgent: true });
      return;
    }
    msg(`${S.src}<br>${S.guessed ? '找不到腳 → 把<b>粉紅圓點</b>拖到你兩隻鞋子的正中間' : S.how}<br><b class="${J.ok ? 'okc' : 'badc'}">${J.msgs.join('・')}</b>`, J.ok ? 'good' : '');
    $('#bot').innerHTML = `<button class="btn" id="redo">重拍</button><button class="btn" id="flip">⇄ 板頭換邊</button><button class="btn pri" id="done">完成檢查</button>`;
    $('#redo').onclick = () => mode && mode !== 'file' ? startCam(mode) : choose();
    $('#flip').onclick = () => { const a = S.axis; S.axis = { nose: a.tail, tail: a.nose }; S.feet = S.feet.map((u) => 1 - u); analyze(false); };
    $('#done').onclick = finish;
    if (speak) voice.say(J.msgs[0], { force: true, urgent: true });
  }

  function drawShot() {
    if (!shot) return;
    const W = cv.clientWidth, H = cv.clientHeight; g.clearRect(0, 0, W, H);
    g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
    const s = Math.min(W / shot.w, (H - 0) / shot.h), ox = (W - shot.w * s) / 2, oy = (H - shot.h * s) / 2;
    shot.map = { s, ox, oy };
    g.drawImage(shot.c, ox, oy, shot.w * s, shot.h * s);
    if (!S.axis) return;
    const P = (p) => ({ x: ox + p.x * s, y: oy + p.y * s });
    const ax = { nose: P(S.axis.nose), tail: P(S.axis.tail) };
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.beginPath(); g.moveTo(ax.tail.x, ax.tail.y); g.lineTo(ax.nose.x, ax.nose.y); g.stroke();
    drawTargets(ax, mode === 'stand');
    // 可拖的圓點
    const dot = (p, color, label, up) => { g.fillStyle = color; g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(p.x, p.y, 13, 0, Math.PI * 2); g.fill(); g.stroke(); if (label) { g.font = '800 13px -apple-system, "PingFang TC", sans-serif'; g.textAlign = 'center'; g.strokeStyle = 'rgba(0,0,0,.7)'; g.lineWidth = 4; const y = up ? p.y - 22 : p.y + 32; g.strokeText(label, p.x, y); g.fillStyle = '#fff'; g.fillText(label, p.x, y); } };
    dot(ax.nose, '#ffb02e', '板頭', true); dot(ax.tail, '#3aa0ff', '板尾', true);
    const J = S.judged;
    S.feet.forEach((u, i) => { const p = fromBoard(u, 0, ax); const isF = J && u === J.front; dot(p, '#ff4fa3', S.guessed ? '拖到鞋子上' : isF ? '你的前腳' : '你的後腳'); });
  }

  // 拖曳：板頭/板尾/腳
  let drag = null;
  const pt = (e) => { const r = cv.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  cv.addEventListener('pointerdown', (e) => {
    if (!shot || !S.axis) return; const p = pt(e), { s, ox, oy } = shot.map;
    const cand = [['nose', S.axis.nose], ['tail', S.axis.tail], ...S.feet.map((u, i) => ['f' + i, fromBoard(u, 0, S.axis)])];
    let best = null, bd = 44;
    for (const [k, q] of cand) { const d = Math.hypot(ox + q.x * s - p.x, oy + q.y * s - p.y); if (d < bd) { bd = d; best = k; } }
    if (best) { drag = best; cv.setPointerCapture(e.pointerId); e.preventDefault(); }
  });
  cv.addEventListener('pointermove', (e) => {
    if (!drag) return; const p = pt(e), { s, ox, oy } = shot.map; const q = { x: (p.x - ox) / s, y: (p.y - oy) / s };
    if (drag === 'nose' || drag === 'tail') {
      // 拖板子端點時，腳的位置跟著「影像位置」不動
      const fpx = S.feet.map((u) => fromBoard(u, 0, S.axis)); S.axis = { ...S.axis, [drag]: q }; S.feet = fpx.map((f) => toBoard(f, S.axis).u);
    } else { S.feet[+drag.slice(1)] = Math.max(-0.1, Math.min(1.1, toBoard(q, S.axis).u)); S.moved = (S.moved || new Set()).add(drag); if (S.moved.size >= Math.min(2, S.feet.length)) { S.guessed = false; S.how = '你標的腳位'; } }
    S.judged = judgeFeet(S.feet, preset); drawShot();
  });
  cv.addEventListener('pointerup', () => { if (drag) { drag = null; analyze(true); } });

  function finish() {
    const J = judgeFeet(S.feet, preset), P = FOOT_PRESETS[preset];
    const okF = Math.abs(J.errF) <= P.tol, okB = P.back == null ? true : J.errB != null && Math.abs(J.errB) <= P.tol;
    const stars = okF && okB ? 3 : (okF || okB) ? 2 : 1;
    let unl = null;
    if (st) { const rep = progress.report(st.id, { stars, score: stars * 300 }); unl = rep.unlocked; }
    app.logSession('game', `腳位 ${P.name} ${'★'.repeat(stars)}`);
    stars === 3 ? sfx.fanfare() : sfx.hit(1);
    haptic(stars === 3 ? 'win' : 'hit'); if (stars === 3) confetti();
    voice.say(stars === 3 ? '腳位完美！' : J.msgs.filter((m) => !/剛好/.test(m))[0] || '再調整一下', { force: true });
    const nx = st ? nextId(st.id) : null, nxs = STAGES.find((s) => s.id === nx);
    ov.classList.add('on');
    ov.innerHTML = `<div class="ppanel"><div class="res-stars">${[0, 1, 2].map((i) => `<span class="st ${i < stars ? 'on' : ''}">★</span>`).join('')}</div>
      <h2>${stars === 3 ? '腳位完美！' : '差一點！'}</h2><p class="how">${J.msgs.join('<br>')}</p>
      ${unl ? `<div class="unlock">🔓 解鎖：${nxs.icon} ${nxs.name}</div>` : ''}
      <div class="tipbox">📖 ${P.src}</div>
      <div class="note">這是輔助檢查：腳的位置是偵測或你自己標的，螺絲位置是依常見板子尺寸換算（本文分析）。</div>
      ${nxs && progress.unlocked(nx) ? `<button class="btn pri huge" id="next">下一關：${nxs.icon} ${nxs.name}</button>` : ''}
      <div class="btnrow"><button class="btn" id="again">再拍一次</button><button class="btn" id="map">回地圖</button></div></div>`;
    ov.querySelector('#again').onclick = () => { ov.classList.remove('on'); mode && mode !== 'file' ? startCam(mode) : choose(); };
    ov.querySelector('#map').onclick = () => app.go('home');
    const nb = ov.querySelector('#next'); if (nb) nb.onclick = () => app.go('stage', nx);
    window.__foot.result = { stars, J };
  }

  choose();
  return () => { stopped = true; stopCam(); ro.disconnect(); page.classList.remove('full'); };
}
