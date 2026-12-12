// 滑伴 · 鏡頭教練頁
// 手機靠牆立在地上（或腳架），離你約 2.5–3 公尺，整個人＋滑板入鏡 → 即時骨架、指標、語音糾正、自動數次數。
// 也可以「分析影片」：讓朋友幫你錄（或腳架錄）一段，再逐格分析。
import { SKILLS, CAM_PLACE } from './skills.js';
import { loadPose, PoseTracker, drawSkeleton, toFigureJoints } from './pose.js';
import { Coach } from './coach.js';
import { voice } from './voice.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
let toast = null; import('./app.js').then((m) => { toast = m.toast; });
const camSkills = () => SKILLS.filter((s) => s.checks?.length);

export async function render(page, id, app) {
  page.classList.add('full');
  let skill = camSkills().find((s) => s.id === id) || camSkills()[0];
  page.innerHTML = '';
  const el = h(`<div class="cam">
    <video id="v" playsinline muted autoplay></video><canvas class="ov" id="ov"></canvas>
    <div class="frameguide" id="fg"></div>
    <div class="hud">
      <div class="row"><select class="sel" id="sk">${camSkills().map((s) => `<option value="${s.id}" ${s.id === skill.id ? 'selected' : ''}>${s.icon} ${s.name}</option>`).join('')}</select>
        <button class="round" id="flip" title="切換前後鏡頭">🔄</button><button class="round" id="vo">${voice.on ? '🔊' : '🔇'}</button></div>
      <div class="meters" id="mt"></div>
    </div>
    <div class="reps hidden" id="reps"><b id="rn">0</b><small id="rl">次</small></div>
    <div class="mini3d hidden" id="mini"><canvas id="m3"></canvas></div>
    <div class="cue"><span id="cue" class="hidden"></span></div>
    <div class="bottom">
      <button class="btn" id="file">🎞 分析影片</button>
      <button class="btn" id="me3d">🧍 3D 的我</button>
      <button class="btn pri" id="stop">結束</button>
    </div>
    <input type="file" accept="video/*" id="fi" class="hidden">
    <div class="setup" id="setup">
      <h2>📷 鏡頭教練</h2>
      <ol>
        <li>把手機<b>立在地上</b>靠牆或用腳架：<span id="place"></span></li>
        <li>站到板子上（先在<b>草地或地毯</b>上練，板子不會滾）。</li>
        <li>從頭到腳、連滑板都要在畫面裡；虛線框變綠色就對了。</li>
        <li>戴耳機或把音量開大，教練會用說的提醒你。</li>
      </ol>
      <div class="note">影像只在這支手機上分析，不會上傳。偵測是輔助，覺得不穩就下板。</div>
      <div class="btnrow"><button class="btn pri" id="go">開始（前鏡頭）</button><button class="btn" id="goBack">用後鏡頭</button></div>
      <div class="btnrow"><button class="btn" id="go2">🎞 改成分析一段影片</button></div>
      <div class="note" id="load" style="display:none">載入姿勢模型中…（第一次約 5–10 秒）</div>
    </div>
  </div>`);
  page.append(el);
  const $ = (s) => el.querySelector(s);
  const video = $('#v'), ov = $('#ov'), ctx = ov.getContext('2d');
  let stream = null, raf = 0, running = false, facing = 'user', coach = null, mini = null, miniFig = null;
  const tracker = new PoseTracker();
  let lm = null;

  const paintPlace = () => { $('#place').innerHTML = (CAM_PLACE[skill.cam] || CAM_PLACE.nose).text; };
  const setSkill = (sid) => {
    skill = camSkills().find((s) => s.id === sid) || skill; paintPlace();
    coach = new Coach(skill, {
      onCue: (t, kind) => { const c = $('#cue'); c.textContent = t; c.className = kind === 'good' ? 'good' : ''; },
      onRep: (n, info) => { $('#rn').textContent = n; app.onRep?.(n, skill.id); },
      onMeters: (res) => paintMeters(res),
    });
    $('#reps').classList.toggle('hidden', !skill.drill);
    $('#rl').textContent = skill.drill?.label || '次';
    $('#rn').textContent = '0';
    voice.say(skill.camIntro || `開始練${skill.name}`, { force: true });
  };
  const paintMeters = (res) => {
    $('#mt').innerHTML = res.map((r) => `<div class="meter ${r.ok ? 'good' : 'bad'}">${r.c.label}<b>${r.c.fmt(r.v)}</b></div>`).join('');
  };

  async function startCam(face) {
    facing = face;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: face, width: { ideal: 1280 }, height: { ideal: 720 } } });
    video.srcObject = stream; await video.play();
    video.style.transform = face === 'user' ? 'scaleX(-1)' : '';
  }
  async function begin(face) {
    voice.unlock();
    $('#load').style.display = 'block';
    try {
      await startCam(face);
      lm = await loadPose({ model: 'lite', mode: 'VIDEO' });
    } catch (e) {
      $('#load').textContent = '❌ ' + (e.name === 'NotAllowedError' ? '沒有相機權限：到「設定 → Safari → 相機」改成允許' : e.message);
      return;
    }
    $('#setup').classList.add('hidden');
    tracker.reset(); setSkill(skill.id);
    running = true; loop();
  }
  let lastT = -1;
  function loop() {
    if (!running) return;
    raf = requestAnimationFrame(loop);
    if (video.readyState < 2) return;
    const W = ov.clientWidth, H = ov.clientHeight;
    if (ov.width !== W * devicePixelRatio) { ov.width = W * devicePixelRatio; ov.height = H * devicePixelRatio; }
    const now = performance.now();
    if (video.currentTime === lastT) return; lastT = video.currentTime;
    tracker.aspect = video.videoWidth / video.videoHeight;
    const res = lm.detectForVideo(video, now);
    const frame = tracker.push(res, now);
    coach.update(frame);
    // 畫骨架：對齊 object-fit: cover
    ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    ctx.clearRect(0, 0, W, H);
    $('#fg').classList.toggle('ok', !!frame?.m.fullBody);
    if (frame) {
      const vw = video.videoWidth, vh = video.videoHeight; const s = Math.max(W / vw, H / vh);
      const dw = vw * s, dh = vh * s, ox = (W - dw) / 2, oy = (H - dh) / 2;
      ctx.save(); ctx.translate(ox, oy);
      const bad = new Set(); el.querySelectorAll('.meter.bad').length && coach.skill.checks.forEach((c) => { if (!c.ok(c.value(frame.m), frame.m)) (c.joints || []).forEach((j) => bad.add(j)); });
      drawSkeleton(ctx, frame, dw, dh, { mirror: facing === 'user', bad });
      ctx.restore();
      if (miniFig) miniFig.update(toFigureJoints(frame.p3));
    }
  }

  // 3D 的我（小視窗）：把你的動作即時套到 3D 人偶
  $('#me3d').onclick = async () => {
    const box = $('#mini');
    if (!mini) {
      const { Stage, Figure } = await import('./avatar.js');
      box.classList.remove('hidden');
      mini = new Stage($('#m3'));
      mini.coach.visible = false; mini.board.outer.visible = false;
      miniFig = new Figure(mini.rig, { palette: { hoodie: 0x3aa0ff } });
      mini.camera.position.set(0, 1.1, 3.2); mini.controls.target.set(0, 0.8, 0);
      mini.clip = null;
    } else { box.classList.toggle('hidden'); }
  };
  paintPlace();
  $('#sk').onchange = (e) => { setSkill(e.target.value); toast?.(`手機放在：${(CAM_PLACE[skill.cam] || CAM_PLACE.nose).name}`); };
  $('#vo').onclick = (e) => { voice.setOn(!voice.on); e.target.textContent = voice.on ? '🔊' : '🔇'; };
  $('#flip').onclick = () => startCam(facing === 'user' ? 'environment' : 'user').catch((e) => alert(e.message));
  $('#go').onclick = () => begin('user');
  $('#goBack').onclick = () => begin('environment');
  const stopAll = () => {
    running = false; cancelAnimationFrame(raf);
    if (stream) stream.getTracks().forEach((t) => t.stop()); stream = null;
    if (mini) { mini.dispose(); mini = null; }
    voice.stop();
  };
  $('#stop').onclick = () => {
    if (coach && coach.reps) app.logSession('cam', `${skill.name} ${coach.reps} ${skill.drill?.label || '次'}`);
    stopAll(); app.exit ? app.exit() : app.go('skill', skill.id);
  };
  // ── 分析影片 ──
  const pickFile = () => $('#fi').click();
  $('#file').onclick = pickFile; $('#go2').onclick = pickFile;
  $('#fi').onchange = async (e) => {
    const f = e.target.files[0]; if (!f) return;
    stopAll();
    const { analyzeVideo } = await import('./analyze.js');
    analyzeVideo(page, f, skill, app);
  };
  // 測試用：?autocam=1 直接開始
  if (new URLSearchParams(location.search).get('autocam')) setTimeout(() => begin('user'), 300);
  return () => { stopAll(); page.classList.remove('full'); };
}
