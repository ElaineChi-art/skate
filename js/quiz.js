// 滑伴 · 安全問答關：題目全部來自 skills.js 的「常見錯誤 → 教練怎麼說」（每題附出處）
import { SKILLS } from './skills.js';
import { STAGES, progress, nextId } from './stages.js';
import { voice } from './voice.js';
import { sfx } from './sfx.js';
import { haptic, confetti } from './juice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export async function render(page, id, app) {
  const st = STAGES.find((s) => s.id === id && s.type === 'quiz') || STAGES.find((s) => s.type === 'quiz');
  // 題庫：跌倒那一課全部＋其他課跟安全有關的錯誤
  const pick = [['fall', null], ['push', 0], ['brake', 0], ['brake', 1], ['stance', 2], ['ollie', 4]];
  const pool = SKILLS.flatMap((s) => (s.mistakes || []).map((m) => ({ ...m, skill: s.name })));
  const qs = pick.flatMap(([sid, i]) => { const s = SKILLS.find((x) => x.id === sid); const ms = i == null ? s.mistakes : [s.mistakes[i]]; return ms.map((m) => ({ ...m, skill: s.name })); }).slice(0, 6);
  shuffle(qs);
  let k = 0, right = 0, combo = 0;
  page.innerHTML = '';
  const el = h(`<div class="quizg"><div class="hello"><div><h1>${st.icon} ${st.name}</h1><div class="sub">選出教練會說的那一個</div></div><button class="round" id="x">✕</button></div><div id="q"></div></div>`);
  page.append(el);
  el.querySelector('#x').onclick = () => app.go('stage', st.id);
  const show = () => {
    const q = qs[k];
    const wrong = shuffle(pool.filter((m) => m.fix !== q.fix && m.bad !== q.bad)).slice(0, 2).map((m) => m.fix);
    const opts = shuffle([q.fix, ...wrong]);
    const box = h(`<div class="qcard"><div class="qn">第 ${k + 1} / ${qs.length} 題${combo >= 2 ? `・連對 ×${combo}` : ''}</div>
      <div class="qq">練「${q.skill}」時：<b>${q.bad}</b><br>教練會怎麼說？</div>
      ${opts.map((o, i) => `<button class="qopt" data-i="${i}">${o.replace(/（[^）]*）/g, '')}</button>`).join('')}</div>`);
    el.querySelector('#q').replaceChildren(box);
    voice.say(q.bad + '，教練會怎麼說？', { force: true, urgent: true });
    box.querySelectorAll('.qopt').forEach((b) => b.onclick = () => {
      const ok = opts[+b.dataset.i] === q.fix;
      box.querySelectorAll('.qopt').forEach((x) => { x.disabled = true; if (opts[+x.dataset.i] === q.fix) x.classList.add('right'); });
      if (ok) { right++; combo++; sfx.hit(Math.min(3, combo)); haptic('hit'); voice.say('答對了！', { force: true, urgent: true }); }
      else { combo = 0; b.classList.add('wrong'); sfx.miss(); haptic('miss'); voice.say('正確答案是：' + q.fix.replace(/（[^）]*）/g, ''), { force: true, urgent: true }); }
      box.append(h(`<div class="note">出處：${(q.fix.match(/（([^）]*)）/) || [, '見教練小抄'])[1]}</div>`));
      const nb = h(`<button class="btn pri huge">${k + 1 < qs.length ? '下一題' : '看結果'}</button>`); box.append(nb);
      nb.onclick = () => { k++; k < qs.length ? show() : done(); };
    });
  };
  const done = () => {
    const stars = right >= 6 ? 3 : right >= 5 ? 2 : right >= 4 ? 1 : 0;
    const rep = progress.report(st.id, { stars, score: right * 150 });
    app.logSession('game', `${st.id} ${st.name} ${right}/${qs.length}`);
    stars ? sfx.fanfare() : sfx.miss();
    if (stars) { haptic('win'); confetti({ n: 60 + stars * 40 }); }
    const nx = nextId(st.id), nxs = STAGES.find((s) => s.id === nx);
    const box = h(`<div class="qcard center"><div class="res-stars">${[0, 1, 2].map((i) => `<span class="st ${i < stars ? 'on' : ''}">★</span>`).join('')}</div>
      <h2>答對 ${right} / ${qs.length}</h2>${rep.unlocked ? `<div class="unlock">🔓 解鎖：${nxs.icon} ${nxs.name}</div>` : ''}
      <div class="tipbox">最重要的一句：快摔倒先蹲低，<b>不要用手撐地</b>——成人滑板骨折最常見的是手腕（George 2024）。</div>
      ${nxs && progress.unlocked(nx) ? `<button class="btn pri huge" id="next">下一關：${nxs.icon} ${nxs.name}</button>` : ''}
      <div class="btnrow"><button class="btn" id="again">再玩一次</button><button class="btn" id="map">回地圖</button></div></div>`);
    el.querySelector('#q').replaceChildren(box);
    voice.say(`答對 ${right} 題，${stars} 顆星`, { force: true });
    box.querySelector('#again').onclick = () => app.go('quiz', st.id);
    box.querySelector('#map').onclick = () => app.go('home');
    const nb = box.querySelector('#next'); if (nb) nb.onclick = () => app.go('stage', nx);
  };
  show();
  return () => voice.stop();
}
