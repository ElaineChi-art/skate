// 滑伴 · 主程式（分頁、技巧頁、鏡頭教練、陪滑、我的）
import { SKILLS, SAFETY, STANCE_QUIZ, SOURCES } from './skills.js';
import { MOTIONS } from './motions.js';
import { voice } from './voice.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const store = {
  get: (k, d) => { try { const v = localStorage.getItem('sk_' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set: (k, v) => localStorage.setItem('sk_' + k, JSON.stringify(v)),
};
export function toast(msg, ms = 2200) { const t = h(`<div class="toast">${msg}</div>`); document.body.append(t); setTimeout(() => t.remove(), ms); }

const state = {
  stance: store.get('stance', null),      // 'regular' | 'goofy'
  done: store.get('done', {}),            // skillId → { steps:[...], at }
  log: store.get('log', []),
};
const save = () => { store.set('stance', state.stance); store.set('done', state.done); store.set('log', state.log); };
export const isGoofy = () => state.stance === 'goofy';
export function logSession(kind, detail) { state.log.unshift({ at: Date.now(), kind, detail }); state.log = state.log.slice(0, 60); save(); }

// ── 分頁 ──
const pages = { home: $('#p-home'), skill: $('#p-skill'), cam: $('#p-cam'), ride: $('#p-ride'), me: $('#p-me') };
let current = 'home', leaveHook = null;
export function go(name, arg) {
  if (leaveHook) { try { leaveHook(); } catch (e) { console.warn(e); } leaveHook = null; }
  Object.values(pages).forEach((p) => p.classList.remove('on'));
  pages[name].classList.add('on'); current = name;
  $$('nav.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.go === name || (name === 'skill' && b.dataset.go === 'home')));
  ({ home: renderHome, skill: renderSkill, cam: renderCam, ride: renderRide, me: renderMe })[name](arg);
  history.replaceState(null, '', '#' + name + (arg ? '/' + arg : ''));
  lastHash = location.hash;
}
$$('nav.tabs button').forEach((b) => b.addEventListener('click', () => { voice.unlock(); go(b.dataset.go); }));

// ── 首頁：學習路線 ──
function progressOf(id) { const s = SKILLS.find((x) => x.id === id); const d = state.done[id]; return d?.passed ? 1 : (d?.steps?.length || 0) / (s.steps.length + 1); }
function nextSkill() { return SKILLS.find((s) => !state.done[s.id]?.passed) || SKILLS[SKILLS.length - 1]; }
function renderHome() {
  const p = pages.home; const nx = nextSkill();
  const passed = SKILLS.filter((s) => state.done[s.id]?.passed).length;
  p.innerHTML = '';
  p.append(h(`<div class="hello"><div><h1>滑伴</h1><div class="sub">你的 3D 滑板教練・${state.stance ? (isGoofy() ? 'Goofy（右腳在前）' : 'Regular（左腳在前）') : '還沒測站姿'}</div></div>
    <span class="badge">🛹 ${passed}/${SKILLS.length} 招</span></div>`));
  if (!state.stance) {
    p.append(h(`<div class="hero"><h2>第一步：先找出你的站姿</h2><p>每個人天生有一隻腳習慣在前面。花 30 秒做個小測驗，之後教練的示範都會照你的方向做。</p><button class="go" id="goQuiz">開始測驗</button></div>`));
    $('#goQuiz', p).onclick = () => go('me', 'quiz');
  } else {
    p.append(h(`<div class="hero"><h2>今天練：${nx.icon} ${nx.name}</h2><p>${nx.desc}</p><button class="go" id="goNext">開始上課</button>
      <div class="bar"><i style="width:${Math.round(passed / SKILLS.length * 100)}%"></i></div></div>`));
    $('#goNext', p).onclick = () => go('skill', nx.id);
  }
  p.append(h(`<div class="note warn">⛑ 每次上板前：安全帽、護腕、護膝、護肘；選平坦、沒有車的地方。<a href="#" id="safeLink">看安全須知</a></div>`));
  $('#safeLink', p).onclick = (e) => { e.preventDefault(); go('me', 'safety'); };
  let lastLv = '';
  const path = h('<div class="path"></div>');
  SKILLS.forEach((s, i) => {
    if (s.stage !== lastLv) { path.append(h(`<div class="sec">${s.stage}</div>`)); lastLv = s.stage; }
    const d = state.done[s.id]; const pr = progressOf(s.id);
    const cls = d?.passed ? 'done' : s.id === nx.id ? 'next' : '';
    const st = d?.passed ? '✅ 會了' : pr > 0 ? `${Math.round(pr * 100)}%` : s.id === nx.id ? '下一招' : '';
    const b = h(`<button class="skill ${cls}"><div class="ic">${s.icon}</div><div><div class="t">${s.name}<span class="lvl">${s.level}</span></div><div class="d">${s.desc}</div></div><div class="st">${st}</div></button>`);
    b.onclick = () => go('skill', s.id);
    path.append(b);
  });
  p.append(path);
  p.append(h(`<div class="src" style="margin-top:20px">內容依據：滑板教學與運動醫學資料，來源列在每一招的「出處」與「我的 → 資料來源」。動作偵測為輔助用途，不能取代真人教練與防護裝備。</div>`));
}

// ── 技巧頁 ──
let stage = null;
async function getStage(canvas) {
  const { Stage } = await import('./avatar.js');
  if (stage) stage.dispose();
  stage = new Stage(canvas);
  return stage;
}
async function renderSkill(id) {
  const s = SKILLS.find((x) => x.id === id) || SKILLS[0];
  const p = pages.skill; p.classList.add('full');
  p.innerHTML = '';
  const el = h(`<div class="skillpage">
    <div class="stage"><canvas id="sc"></canvas>
      <div class="top"><button class="round" id="back">‹</button><div class="title">${s.icon} ${s.name}</div><button class="round" id="vo">${voice.on ? '🔊' : '🔇'}</button></div>
      <div class="cap"><span id="cap">${s.motionNote || '拖曳可旋轉、雙指可縮放'}</span></div>
      <div class="ctrl">
        <button class="chip" id="pp">⏸</button>
        <button class="chip" data-sp="0.25">0.25×</button><button class="chip" data-sp="0.5">0.5×</button><button class="chip on" data-sp="1">1×</button>
        <button class="chip" data-v="front">正面</button><button class="chip" data-v="q34">斜前</button><button class="chip" data-v="side">側面</button><button class="chip" data-v="low">看腳</button><button class="chip" data-v="top">俯視</button><button class="chip" data-v="back">背面</button>
      </div></div>
    <div class="skillbody">
      <div class="tabs2"><button class="on" data-t="steps">步驟</button><button data-t="mist">常見錯誤</button><button data-t="safe">安全</button><button data-t="src">出處</button></div>
      <div id="tbody"></div>
    </div></div>`);
  p.append(el);
  $('#back', el).onclick = () => go('home');
  $('#vo', el).onclick = (e) => { voice.setOn(!voice.on); e.target.textContent = voice.on ? '🔊' : '🔇'; };
  const st = await getStage($('#sc', el));
  st.setMirror(isGoofy());
  st.play(MOTIONS[s.motion]);
  if (s.view) st.view(s.view);
  $('#pp', el).onclick = (e) => { st.playing = !st.playing; e.target.textContent = st.playing ? '⏸' : '▶︎'; };
  $$('[data-sp]', el).forEach((b) => b.onclick = () => { st.speed = +b.dataset.sp; $$('[data-sp]', el).forEach((x) => x.classList.toggle('on', x === b)); });
  $$('[data-v]', el).forEach((b) => b.onclick = () => st.view(b.dataset.v));
  // 依動畫時間顯示目前在做哪一步
  const marks = s.steps.map((x, i) => ({ i, at: x.at })).filter((x) => x.at != null);
  st.onFrame = (t) => {
    if (!marks.length) return;
    const dur = st.clip.dur; const tt = st.clip.loop ? t % dur : Math.min(t, dur);
    let cur = marks[0]; for (const m of marks) if (tt >= m.at) cur = m;
    if (cur.i !== st._stepShown) {
      st._stepShown = cur.i;
      $('#cap', el).textContent = s.steps[cur.i].short || s.steps[cur.i].t;
      $$('.step', el).forEach((x, j) => x.classList.toggle('on', j === cur.i));
    }
  };
  const tbody = $('#tbody', el);
  const tabs = {
    steps: () => {
      const d = state.done[s.id] || { steps: [] };
      const box = h('<div></div>');
      if (s.prep) box.append(h(`<div class="note">${s.prep}</div>`));
      s.steps.forEach((x, i) => {
        const row = h(`<div class="step"><div class="n">${i + 1}</div><div class="tx">${x.t}${x.why ? `<small>${x.why}</small>` : ''}</div></div>`);
        row.onclick = () => { voice.unlock(); voice.say(x.say || x.t.replace(/<[^>]+>/g, ''), { force: true, urgent: true }); if (x.at != null) { st.t = x.at; } };
        box.append(row);
      });
      const btns = h(`<div class="btnrow"><button class="btn" id="talk">🔊 跟著唸一遍</button>${s.checks?.length ? '<button class="btn pri" id="cam">📷 鏡頭幫我看</button>' : ''}</div>`);
      box.append(btns);
      if (s.ride) { const r = h('<div class="btnrow"><button class="btn pri" id="ridebtn">🎧 陪滑模式練這招</button></div>'); box.append(r); $('#ridebtn', r).onclick = () => go('ride', s.id); }
      box.append(h(`<div class="sec">我做到了</div>`));
      const goals = h('<div class="card"></div>');
      (s.goals || []).forEach((g, i) => {
        const c = h(`<label class="check"><input type="checkbox" ${d.steps.includes(i) ? 'checked' : ''}> ${g}</label>`);
        $('input', c).onchange = (e) => {
          const dd = state.done[s.id] || { steps: [] };
          dd.steps = e.target.checked ? [...new Set([...dd.steps, i])] : dd.steps.filter((x) => x !== i);
          dd.passed = dd.steps.length >= (s.goals || []).length;
          state.done[s.id] = dd; save();
          if (dd.passed) { toast(`🎉 ${s.name} 過關！`); voice.say(`恭喜，${s.name}過關`, { force: true }); logSession('pass', s.name); }
        };
        goals.append(c);
      });
      box.append(goals);
      tbody.replaceChildren(box);
      $('#talk', box).onclick = async () => {
        voice.unlock();
        for (let i = 0; i < s.steps.length; i++) {
          if (current !== 'skill') return;
          $$('.step', box).forEach((x, j) => x.classList.toggle('on', j === i));
          if (s.steps[i].at != null) st.t = s.steps[i].at;
          await speakWait(s.steps[i].say || s.steps[i].t.replace(/<[^>]+>/g, ''));
        }
      };
      const cb = $('#cam', box); if (cb) cb.onclick = () => go('cam', s.id);
    },
    mist: () => {
      const box = h('<div></div>');
      (s.mistakes || []).forEach((m) => box.append(h(`<div class="mist"><b>✗ ${m.bad}</b><span class="fix">✓ ${m.fix}</span></div>`)));
      tbody.replaceChildren(box);
    },
    safe: () => {
      const box = h('<div></div>');
      (s.safety || []).forEach((x) => box.append(h(`<div class="note warn">${x}</div>`)));
      box.append(h(`<div class="note">通用：${SAFETY.short}</div>`));
      tbody.replaceChildren(box);
    },
    src: () => {
      const box = h('<div class="src"></div>');
      (s.src || []).forEach((k) => { const r = SOURCES[k]; if (r) box.append(h(`<div>・<a href="${r.url}" target="_blank" rel="noopener">${r.name}</a></div>`)); });
      box.append(h('<div style="margin-top:8px">標示（本文分析）者為依據上述資料整理的教學建議，非來源原文。</div>'));
      tbody.replaceChildren(box);
    },
  };
  $$('.tabs2 button', el).forEach((b) => b.onclick = () => { $$('.tabs2 button', el).forEach((x) => x.classList.toggle('on', x === b)); tabs[b.dataset.t](); });
  tabs.steps();
  leaveHook = () => { p.classList.remove('full'); voice.stop(); };
}
function speakWait(text) {
  return new Promise((res) => {
    if (!voice.on || !('speechSynthesis' in window)) return setTimeout(res, 1500);
    const u = new SpeechSynthesisUtterance(text); u.lang = 'zh-TW'; if (voice.voice) u.voice = voice.voice; u.rate = voice.rate;
    u.onend = () => setTimeout(res, 500); u.onerror = () => res();
    speechSynthesis.speak(u);
  });
}

// ── 鏡頭教練、陪滑 → 獨立模組（用到才載入）──
async function renderCam(id) { const m = await import('./campage.js'); leaveHook = await m.render(pages.cam, id, { go, isGoofy, logSession, store }); }
async function renderRide(id) { const m = await import('./ridepage.js'); leaveHook = await m.render(pages.ride, id, { go, logSession, store }); }

// ── 我的 ──
function renderMe(sub) {
  const p = pages.me; p.innerHTML = '';
  p.append(h(`<div class="hello"><div><h1>我的</h1><div class="sub">站姿・安全・紀錄・設定</div></div></div>`));
  // 站姿
  const sc = h(`<div class="card" id="quizcard"><h3>站姿</h3><div class="seg"><button data-s="regular">Regular 左腳在前</button><button data-s="goofy">Goofy 右腳在前</button></div><div class="quiz"></div></div>`);
  const paint = () => $$('[data-s]', sc).forEach((b) => b.classList.toggle('on', b.dataset.s === state.stance));
  $$('[data-s]', sc).forEach((b) => b.onclick = () => { state.stance = b.dataset.s; save(); paint(); toast('已設定，教練示範會照這個方向'); });
  paint();
  const qz = $('.quiz', sc);
  const startQuiz = () => {
    const ans = {}; qz.innerHTML = `<div class="note">${STANCE_QUIZ.intro}</div>`;
    STANCE_QUIZ.qs.forEach((q, i) => {
      const box = h(`<div><div class="q">${i + 1}. ${q.q}</div><div class="seg"><button data-a="L">${q.L}</button><button data-a="R">${q.R}</button></div></div>`);
      $$('[data-a]', box).forEach((b) => b.onclick = () => {
        ans[i] = b.dataset.a; $$('[data-a]', box).forEach((x) => x.classList.toggle('on', x === b));
        if (Object.keys(ans).length === STANCE_QUIZ.qs.length) {
          const goofyVotes = Object.values(ans).filter((a, j) => STANCE_QUIZ.qs[j].goofyIf === a).length;
          const res = goofyVotes * 2 > STANCE_QUIZ.qs.length ? 'goofy' : 'regular';
          state.stance = res; save(); paint();
          const r = h(`<div class="note warn" style="margin-top:12px">結果：<b>${res === 'goofy' ? 'Goofy（右腳在前）' : 'Regular（左腳在前）'}</b>。${STANCE_QUIZ.outro}</div>`);
          qz.append(r); voice.say(res === 'goofy' ? '你是 Goofy，右腳在前' : '你是 Regular，左腳在前', { force: true });
        }
      });
      qz.append(box);
    });
  };
  const qb = h('<div class="btnrow"><button class="btn pri">做站姿小測驗</button></div>'); $('button', qb).onclick = startQuiz; sc.append(qb);
  p.append(sc);
  if (sub === 'quiz') { startQuiz(); setTimeout(() => sc.scrollIntoView({ behavior: 'smooth' }), 50); }
  // 安全
  const sf = h(`<div class="card" id="safety"><h3>⛑ 上板前檢查</h3></div>`);
  const chk = store.get('gear', {});
  SAFETY.gear.forEach((g, i) => { const c = h(`<label class="check"><input type="checkbox" ${chk[i] ? 'checked' : ''}> ${g}</label>`); $('input', c).onchange = (e) => { chk[i] = e.target.checked; store.set('gear', chk); }; sf.append(c); });
  SAFETY.notes.forEach((n) => sf.append(h(`<div class="note">${n}</div>`)));
  p.append(sf);
  if (sub === 'safety') setTimeout(() => sf.scrollIntoView({ behavior: 'smooth' }), 50);
  // 設定
  const st = h(`<div class="card"><h3>設定</h3>
    <label class="check"><input type="checkbox" id="vo" ${voice.on ? 'checked' : ''}> 語音教練</label>
    <div class="q" style="margin:10px 0 6px;font-size:14px">語速</div><div class="seg" id="rate"><button data-r="0.9">慢</button><button data-r="1.05">一般</button><button data-r="1.2">快</button></div>
    <div class="btnrow"><button class="btn" id="test">🔊 試聽</button><button class="btn" id="reset">重設進度</button></div></div>`);
  $('#vo', st).onchange = (e) => voice.setOn(e.target.checked);
  const pr = () => $$('[data-r]', st).forEach((b) => b.classList.toggle('on', +b.dataset.r === voice.rate)); pr();
  $$('[data-r]', st).forEach((b) => b.onclick = () => { voice.rate = +b.dataset.r; localStorage.setItem('sk_rate', voice.rate); pr(); });
  $('#test', st).onclick = () => { voice.unlock(); voice.say('膝蓋微彎，眼睛看前面，放輕鬆', { force: true }); };
  $('#reset', st).onclick = () => { if (confirm('確定把所有招式進度歸零？')) { state.done = {}; save(); toast('已重設'); } };
  p.append(st);
  // 紀錄
  const lg = h(`<div class="card"><h3>練習紀錄</h3><div class="log"></div></div>`);
  const L = $('.log', lg);
  if (!state.log.length) L.append(h('<div>還沒有紀錄，去練一招吧</div>'));
  state.log.slice(0, 20).forEach((x) => L.append(h(`<div><span>${x.kind === 'pass' ? '🎉 過關' : x.kind === 'ride' ? '🛹 陪滑' : '📷 鏡頭'}・${x.detail}</span><span>${new Date(x.at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })}</span></div>`)));
  p.append(lg);
  // 來源
  const so = h(`<div class="card"><h3>資料來源</h3><div class="src"></div></div>`);
  Object.values(SOURCES).forEach((r) => $('.src', so).append(h(`<div>・<a href="${r.url}" target="_blank" rel="noopener">${r.name}</a></div>`)));
  p.append(so);
  p.append(h('<div class="src" style="text-align:center;margin:16px 0">滑伴 v1.0・影像只在手機上分析，不上傳</div>'));
}

// ── 啟動 ──
let lastHash = null;
const route = () => {
  if (location.hash === lastHash) return;
  const [pg, arg] = (location.hash.slice(1) || 'home').split('/');
  go(pages[pg] ? pg : 'home', arg); lastHash = location.hash;
};
addEventListener('hashchange', route);
route();
window.__skOK?.();
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('./sw.js');
