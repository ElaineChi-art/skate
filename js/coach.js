// 滑伴 · 即時教練引擎：把每格姿勢指標對照該招式的檢查規則 → 選出「最該先改的一件事」→ 畫面＋語音提醒
// 原則（本文分析，參考運動教練回饋設計）：一次只講一件事、改對了要馬上稱讚、同一句不要一直重複。
import { voice } from './voice.js';

export class Coach {
  constructor(skill, { onCue, onRep, onMeters } = {}) {
    this.skill = skill;
    this.onCue = onCue || (() => {}); this.onRep = onRep || (() => {}); this.onMeters = onMeters || (() => {});
    this.badSince = new Map(); this.goodStreak = 0; this.lastFixed = null; this.reps = 0; this.repLog = [];
    this.drill = skill.drill ? new DRILLS[skill.drill.type](skill.drill, this) : null;
    this.lostSince = 0; this.started = performance.now() / 1000;
  }
  update(frame) {
    // 用影格自己的時間（影片分析比即時慢也不會亂）；沒偵測到人才用系統時間
    const now = frame ? frame.t : performance.now() / 1000;
    if (!frame) {
      if (!this.lostSince) this.lostSince = now;
      if (now - this.lostSince > 1.5) { this.onCue('看不到你，請整個人走進畫面', 'bad'); voice.say('看不到你，請整個人走進畫面', { cooldown: 8 }); }
      return;
    }
    this.lostSince = 0;
    const m = frame.m;
    if (!m.fullBody) {
      this.onCue('退後一點，要拍到頭和腳', 'bad'); voice.say('再退後一點，要拍到頭和腳', { cooldown: 8 });
      this.onMeters([], new Set()); return;
    }
    const checks = this.skill.checks || [];
    const res = checks.map((c) => {
      const v = c.value(m);
      return { c, v, ok: c.ok(v, m) };
    });
    const bad = new Set();
    let worst = null;
    for (const r of res) {
      if (r.ok) { this.badSince.delete(r.c.id); continue; }
      if (!this.badSince.has(r.c.id)) this.badSince.set(r.c.id, now);
      // 錯超過 0.6 秒才算（避免動作中一閃而過就被唸）
      if (now - this.badSince.get(r.c.id) > 0.6) {
        (r.c.joints || []).forEach((j) => bad.add(j));
        if (!worst || (r.c.prio || 5) < (worst.c.prio || 5)) worst = r;
      }
    }
    this.onMeters(res, bad);
    if (this.drill) this.drill.update(frame, now, res);
    const busy = this.drill && this.drill.busy;
    if (worst && !busy) {
      this.goodStreak = 0;
      this.onCue(worst.c.cue, 'bad');
      voice.say(worst.c.say || worst.c.cue, { key: worst.c.id, cooldown: 7 });
      this.lastFixed = worst.c.id;
    } else if (!busy) {
      this.goodStreak++;
      if (this.lastFixed && this.goodStreak > 20) {
        voice.say(PRAISE[Math.floor(Math.random() * PRAISE.length)], { key: 'praise', cooldown: 6 });
        this.lastFixed = null;
      }
      this.onCue(this.drill?.hint || '姿勢很好，保持住', 'good');
    }
  }
  rep(info) { this.reps++; this.repLog.push(info); this.onRep(this.reps, info); }
}
const PRAISE = ['很好，就是這樣', '對了，保持', '漂亮，這個姿勢很穩', '很好，記住這個感覺'];

// ── 練習項目：會數次數 ──
const DRILLS = {
  // 保持正確姿勢 N 秒 = 1 次
  hold: class {
    constructor(def, coach) { this.def = def; this.coach = coach; this.t0 = 0; this.busy = false; this.hint = `保持正確姿勢 ${def.sec} 秒`; this.lastSay = 0; }
    update(frame, now, res) {
      const allOk = res.every((r) => r.ok);
      if (allOk) {
        if (!this.t0) this.t0 = now;
        const left = Math.ceil(this.def.sec - (now - this.t0));
        this.hint = `很好！再撐 ${Math.max(0, left)} 秒`;
        if (now - this.t0 >= this.def.sec) {
          this.coach.rep({ ok: true }); this.t0 = 0;
          voice.say(`完成第 ${this.coach.reps} 次，下板休息一下再來`, { key: 'rep', cooldown: 1, force: true });
        }
      } else { this.t0 = 0; this.hint = `保持正確姿勢 ${this.def.sec} 秒`; }
    }
  },
  // tic-tac：肩膀左右轉，一邊超過 def.deg 度再轉到另一邊 = 1 次
  alt: class {
    constructor(def, coach) { this.def = def; this.coach = coach; this.busy = false; this.hint = '肩膀帶動，左右轉'; this.ref = null; this.win = []; this.side = 0; }
    update(frame, now) {
      const y = frame.m.shYaw;
      if (this.ref === null) this.ref = y;
      let d = y - this.ref; d = ((d + 540) % 360) - 180;          // 相對第一格，避免 ±180° 跳號
      this.win.push(d); if (this.win.length > 45) this.win.shift(); // 約 3 秒的中線（會跟著你慢慢轉向）
      const mid = this.win.slice().sort((a, b) => a - b)[this.win.length >> 1];
      const dd = d - mid;
      const s = dd > this.def.deg ? 1 : dd < -this.def.deg ? -1 : 0;
      if (s && s !== this.side) {
        if (this.side !== 0) { this.coach.rep({ ok: true }); voice.say(String(this.coach.reps), { key: 'rep', cooldown: 0.3, force: true }); }
        this.side = s;
      }
      this.hint = s ? '好，換另一邊' : '肩膀帶動，左右轉';
    }
  },
  // 原地 ollie 動作練習（在草地或地毯上）：蹲 → 跳起 → 屈膝落地
  jump: class {
    constructor(def, coach) {
      this.def = def; this.coach = coach; this.state = 'ready'; this.busy = false; this.hint = '先站好，膝蓋微彎';
      this.base = null; this.baseBuf = []; this.minFeet = 1; this.crouchMax = 0; this.tState = 0; this.landFlex = 0;
    }
    update(frame, now) {
      const m = frame.m, H = m.bodyH2;
      const feet = m.feetY2;   // 畫面中腳的高度（越小 = 越高）
      const set = (s) => { this.state = s; this.tState = now; };
      switch (this.state) {
        case 'ready':
          this.baseBuf.push(feet); if (this.baseBuf.length > 20) this.baseBuf.shift();
          this.base = this.baseBuf.slice().sort((a, b) => a - b)[this.baseBuf.length >> 1];
          this.hint = '蹲低準備 → 跳！';
          if (m.kneeFlex > this.def.crouch) { set('crouch'); this.crouchMax = m.kneeFlex; this.busy = true; this.dwell0 = now; this.tBottom = now; this.nearB = true; }
          break;
        case 'crouch':
          // 停在最低點多久：持續在「最深蹲 −4°」以內的時間
          if (m.kneeFlex > this.crouchMax - 4) { if (!this.nearB) { this.nearB = true; this.dwell0 = now; } this.tBottom = now; }
          else this.nearB = false;
          if (m.kneeFlex > this.crouchMax + 4) this.dwell0 = now;   // 還在往下蹲，不算停
          this.crouchMax = Math.max(this.crouchMax, m.kneeFlex);
          this.hint = '用力往上跳、膝蓋收起來';
          if (this.base - feet > H * 0.04) { this.pauseAtBottom = (this.tBottom || now) - (this.dwell0 || now); this.nearB = false; set('air'); this.minFeet = feet; this.kneeLv = 0; }
          else if (m.kneeFlex < this.def.crouch * 0.5 && now - this.tState > 0.25) { set('ready'); this.busy = false; }
          else if (now - this.tState > 3) { set('ready'); this.busy = false; }
          break;
        case 'air':
          if (feet < this.minFeet) { this.minFeet = feet; this.kneeLv = m.kneeLevel2 / H; }
          if (this.base - feet < H * 0.015) { set('land'); this.landFlex = m.kneeFlex; }
          else if (now - this.tState > 1.5) { set('ready'); this.busy = false; }
          break;
        case 'land': {
          this.landFlex = Math.max(this.landFlex, m.kneeFlex);
          if (now - this.tState > 0.35) {
            const heightPct = (this.base - this.minFeet) / H * 100;
            const softLand = this.landFlex >= this.def.land;
            const goodCrouch = this.crouchMax >= this.def.crouch;
            const paused = this.pauseAtBottom > 0.45;      // 蹲到底停超過約半秒才跳（Walsh 2006：初學者會停頓；門檻為本文分析）
            const uneven = this.kneeLv > 0.08;              // 最高點兩膝高度差 > 身高 8%（本文分析）
            const info = { ok: softLand && goodCrouch && !paused, heightPct, crouch: this.crouchMax, land: this.landFlex, paused, uneven };
            this.coach.rep(info);
            let msg;
            if (!softLand) msg = '落地膝蓋要彎，像彈簧一樣吸收';
            else if (!goodCrouch) msg = `第 ${this.coach.reps} 下，起跳前再蹲低一點`;
            else if (paused) msg = `第 ${this.coach.reps} 下，蹲下去就立刻跳，不要停`;
            else if (uneven) msg = `第 ${this.coach.reps} 下，兩個膝蓋抬一樣高`;
            else if (heightPct < 6) msg = `第 ${this.coach.reps} 下，落地很軟，膝蓋再收高一點`;
            else msg = `第 ${this.coach.reps} 下，漂亮！落地很軟`;
            voice.say(msg, { key: 'rep', cooldown: 0.5, force: true });
            this.hint = msg; set('cool'); this.busy = true;
          }
          break;
        }
        case 'cool':
          if (now - this.tState > 1.2) { set('ready'); this.busy = false; this.baseBuf = []; }
          break;
      }
    }
  },
};
