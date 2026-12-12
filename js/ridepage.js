// 滑伴 · 陪滑模式：手機放口袋（螢幕要亮著），戴耳機，教練用說的陪你練
// 依據：W3C 規範 devicemotion 只在頁面可見時觸發 → 一定要螢幕常亮；iOS 要按按鈕才能要權限、要 HTTPS。
// 偵測門檻都是本文分析的經驗值（實驗性），所以只拿來「陪練＋計數」，不做跌倒自動報警、不估 ollie 高度。
import { RideSensor, keepAwake } from './imu.js';
import { voice } from './voice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const fmtT = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// 任務：用感測到的事件判斷進度
const MISSIONS = [
  { id: 'free', name: '自由滑', desc: '教練每隔一段時間提醒你重點', for: ['push', 'brake', 'carve'] },
  { id: 'push20', name: '推板 20 下', desc: '小步推、重心在板上那隻腳（SLAG）', target: (s) => s.pushes / 20, for: ['push'] },
  { id: 'push3stop', name: '推 3 下 → 滑 → 停', desc: '推 3 下，滑行一下，再用腳煞停（SGB、SKS）', for: ['brake'], steps: true },
  { id: 'turns', name: '左轉 5、右轉 5', desc: '壓腳趾、壓腳跟，看要去的方向（SGB、SKS）', target: (s) => (Math.min(s.turnsL, 5) + Math.min(s.turnsR, 5)) / 10, for: ['carve'] },
];
const TIPS = {
  push: ['前腳蓋住前螺絲，不要踩板頭', '心在膝蓋上，重心留在板上', '先小步推，再大步推', '推完後腳放回板尾螺絲'],
  brake: ['停的時候，後腳輕輕放地上', '用腳跟慢慢加壓', '來不及就往前跑下板'],
  carve: ['眼睛看你要去的方向', '壓腳趾往背後轉，壓腳跟往前面轉', '膝蓋彎著，核心出力'],
  free: ['膝蓋保持彎曲', '看前面，不要看腳', '放輕鬆，手臂幫忙平衡'],
};

export async function render(page, skillId, app) {
  const focus = ['push', 'brake', 'carve'].includes(skillId) ? skillId : 'free';
  let mission = MISSIONS.find((m) => m.id === app.mission) || MISSIONS.find((m) => m.for.includes(focus) && m.id !== 'free') || MISSIONS[0];
  page.innerHTML = '';
  const el = h(`<div class="ride">
    <div class="hello" style="text-align:left"><div><h1>陪滑</h1><div class="sub">手機放口袋・戴耳機・教練用說的陪你練</div></div><span class="badge">實驗性</span></div>
    <div class="mission" id="mis"></div>
    <div class="seg" id="msel">${MISSIONS.map((m) => `<button data-m="${m.id}">${m.name}</button>`).join('')}</div>
    <div class="lab" style="margin-top:16px">滑行時間</div>
    <div class="big" id="tm">0:00</div>
    <div class="state" id="stt">尚未開始</div>
    <div class="grid3">
      <div class="stat"><b id="sp">0</b><span>推板次數</span></div>
      <div class="stat"><b id="tl">0</b><span>左轉</span></div>
      <div class="stat"><b id="tr">0</b><span>右轉</span></div>
      <div class="stat"><b id="km">0</b><span>時速 km/h</span></div>
      <div class="stat"><b id="dist">0</b><span>距離 m</span></div>
      <div class="stat"><b id="fl">0</b><span>疑似跌倒</span></div>
    </div>
    <div class="btnrow"><button class="btn pri" id="start">開始陪滑</button></div>
    <div class="btnrow hidden" id="running"><button class="btn" id="lock">🔒 放進口袋</button><button class="btn" id="end">結束</button></div>
    <div class="note warn">怎麼用：按「開始」→ 允許動作感測與位置 → 戴耳機 → 按「放進口袋」。<b>螢幕要保持亮著</b>（iPhone 鎖螢幕後網頁會暫停感測），App 會自動讓螢幕不關，並擋住口袋裡的誤觸。</div>
    <div class="note">偵測方式：輪子滾動的震動＝滑行中；身體上下衝擊＝推一下；陀螺儀轉超過 45°＝轉彎；大衝擊後不動＝疑似跌倒（只會問你，不會自動通報）。都是經驗法則，可能數錯。手機放在口袋，比裝在板子上的感測器研究準確度低很多（本文分析）。</div>
  </div>`);
  page.append(el);
  const $ = (s) => el.querySelector(s);
  const paintMission = (s = { pushes: 0, turnsL: 0, turnsR: 0 }) => {
    let pct = mission.target ? Math.min(1, mission.target(s)) : null;
    if (mission.steps) pct = Math.min(1, (stepState.done || 0) / 3);
    $('#mis').innerHTML = `<div class="h"><span>🎯 ${mission.name}</span><span>${pct == null ? '' : Math.round(pct * 100) + '%'}</span></div><div class="lab" style="margin-top:4px">${mission.desc}</div>${pct == null ? '' : `<div class="p"><i style="width:${pct * 100}%"></i></div>`}`;
    el.querySelectorAll('[data-m]').forEach((b) => b.classList.toggle('on', b.dataset.m === mission.id));
    if (pct != null) app.onMission?.(mission.id, pct);
    if (pct >= 1 && !mission._done) { mission._done = true; voice.say(`任務完成：${mission.name}，太棒了`, { force: true, urgent: true }); }
  };
  el.querySelectorAll('[data-m]').forEach((b) => b.onclick = () => { mission = MISSIONS.find((m) => m.id === b.dataset.m); mission._done = false; paintMission(sensor?.stats); });
  const stepState = { phase: 'push', pushes: 0, done: 0 };
  let sensor = null, tipTimer = 0, lastTip = 0, rideStart = 0;

  const onEv = (type, s) => {
    $('#sp').textContent = s.pushes; $('#tl').textContent = s.turnsL; $('#tr').textContent = s.turnsR;
    $('#tm').textContent = fmtT(s.rideSec); $('#fl').textContent = s.falls;
    $('#km').textContent = s.speed ? s.speed.toFixed(1) : '0'; $('#dist').textContent = Math.round(s.dist);
    if (type === 'roll') { $('#stt').textContent = '🛹 滑行中'; $('#stt').classList.add('roll'); }
    if (type === 'stop') { $('#stt').textContent = '停止'; $('#stt').classList.remove('roll'); }
    if (type === 'push') {
      if (s.pushes % 10 === 0) voice.say(`推了 ${s.pushes} 下`, { key: 'pc', cooldown: 2 });
      if (mission.steps) {
        if (stepState.phase === 'push') { stepState.pushes++; if (stepState.pushes >= 3) { stepState.phase = 'glide'; voice.say('好，現在滑行，準備用腳煞停', { force: true }); } }
      }
    }
    if (type === 'stop' && mission.steps && stepState.phase === 'glide') {
      stepState.done++; stepState.phase = 'push'; stepState.pushes = 0;
      voice.say(stepState.done >= 3 ? '完成三輪' : `停得好，第 ${stepState.done} 輪，再推三下`, { force: true });
    }
    if (type === 'turn') voice.say(s.dir === 'L' ? '左轉' : '右轉', { key: 'turn', cooldown: 1.2 });
    if (type === 'fall') showFall();
    if (type !== 'tick' && type !== 'gps') paintMission(s);
    // 定時提醒重點（滑行中每 25 秒一句）
    const now = performance.now() / 1000;
    if (sensor?.rolling && now - lastTip > 25) {
      const arr = TIPS[focus] || TIPS.free; voice.say(arr[tipTimer++ % arr.length], { key: 'tip', cooldown: 20 }); lastTip = now;
    }
  };
  const showFall = () => {
    voice.say('還好嗎？如果沒事，按我沒事', { force: true, urgent: true });
    if (navigator.vibrate) navigator.vibrate([300, 200, 300]);
    const f = h(`<div class="fall"><h2>還好嗎？</h2><p>偵測到很大的衝擊，接著不動。<br>（可能是誤判）</p>
      <button class="btn ok" id="ok">我沒事，繼續</button><a class="btn" style="background:#fff;color:#a00;text-decoration:none" href="tel:119">需要幫忙：撥 119</a></div>`);
    document.body.append(f); f.querySelector('#ok').onclick = () => { f.remove(); voice.say('好，慢慢來', { force: true }); };
  };
  const startRide = async () => {
    voice.unlock();
    try { await RideSensor.permit(); }
    catch (e) { alert(e.message + '\n（iPhone：需要用 https 網址打開，並按「允許」）'); return; }
    sensor = new RideSensor(onEv); sensor.start(); rideStart = Date.now();
    await keepAwake(true);
    $('#start').parentElement.classList.add('hidden'); $('#running').classList.remove('hidden');
    $('#stt').textContent = '等你開始滑…';
    voice.say(`開始陪滑。${mission.name}。${mission.desc.replace(/（.*?）/g, '')}`, { force: true });
    paintMission(sensor.stats);
  };
  const endRide = async () => {
    if (!sensor) return;
    sensor.stop(); await keepAwake(false);
    const s = sensor.stats;
    app.logSession('ride', `${fmtT(s.rideSec)}・推 ${s.pushes} 下・轉 ${s.turnsL + s.turnsR} 次`);
    voice.say(`今天滑了 ${Math.round(s.rideSec)} 秒，推板 ${s.pushes} 下，轉彎 ${s.turnsL + s.turnsR} 次。辛苦了`, { force: true });
    sensor = null;
    $('#start').parentElement.classList.remove('hidden'); $('#running').classList.add('hidden'); $('#stt').textContent = '已結束';
  };
  $('#start').onclick = startRide; $('#end').onclick = endRide;
  // 口袋鎖：全黑畫面，長按 1.5 秒才能解鎖（避免口袋裡誤觸）
  $('#lock').onclick = () => {
    const L = h(`<div class="pocket"><div>口袋模式・螢幕保持亮著才能感測</div><div class="hold" id="hold"><svg viewBox="0 0 126 126"><circle cx="63" cy="63" r="60" fill="none" stroke="#ff6a2b" stroke-width="4" stroke-dasharray="377" stroke-dashoffset="377" id="ring"/></svg>長按解鎖</div><div id="pk" style="font-size:40px;color:#333;font-weight:800"></div></div>`);
    document.body.append(L);
    const ring = L.querySelector('#ring'); let t0 = 0, raf = 0;
    const tick = () => { const p = Math.min(1, (performance.now() - t0) / 1500); ring.setAttribute('stroke-dashoffset', 377 * (1 - p)); if (p >= 1) { L.remove(); return; } raf = requestAnimationFrame(tick); };
    const down = (e) => { e.preventDefault(); t0 = performance.now(); tick(); };
    const up = () => { cancelAnimationFrame(raf); ring.setAttribute('stroke-dashoffset', 377); };
    const hold = L.querySelector('#hold');
    hold.addEventListener('touchstart', down, { passive: false }); hold.addEventListener('mousedown', down);
    hold.addEventListener('touchend', up); hold.addEventListener('mouseup', up); hold.addEventListener('mouseleave', up);
    const upd = setInterval(() => { if (!document.body.contains(L)) return clearInterval(upd); if (sensor) L.querySelector('#pk').textContent = `${sensor.stats.pushes} 推・${fmtT(sensor.stats.rideSec)}`; }, 1000);
  };
  const vis = () => { if (document.visibilityState === 'hidden' && sensor) voice.say('畫面關掉就感測不到了', { force: true }); else if (sensor) keepAwake(true); };
  document.addEventListener('visibilitychange', vis);
  paintMission();
  return () => { endRide(); document.removeEventListener('visibilitychange', vis); };
}
