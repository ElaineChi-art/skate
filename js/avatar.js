// 滑伴 · 3D 場景：教練人偶 + 滑板 + 會流動的地面
// 人偶做法沿用虛擬偶像專案「關節到關節膠囊人偶」：每根骨頭 = 圓柱，每個關節 = 球，
// 由 rig.solve() 算出的關節座標每格直接擺放，所以示範動畫與「你的動作鏡像」用同一套人偶。
import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { DIM, solve, sample } from './rig.js';

const UP = new THREE.Vector3(0, 1, 0);

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.05, ...opts });
}

// 一個人偶（可以是教練，也可以是半透明的「你」）
export class Figure {
  constructor(scene, { ghost = false, palette = {} } = {}) {
    const P = {
      skin: 0xf1c7a5, hoodie: 0xff6a2b, pants: 0x2b3442, shoe: 0xf4f4f4, sole: 0x222222,
      helmet: 0x1d9bf0, pads: 0x222831, ...palette,
    };
    const o = ghost ? { transparent: true, opacity: 0.38, depthWrite: false } : {};
    this.m = {
      skin: mat(P.skin, o), hoodie: mat(P.hoodie, o), pants: mat(P.pants, o),
      shoe: mat(P.shoe, o), sole: mat(P.sole, o), helmet: mat(P.helmet, { roughness: 0.3, ...o }),
      pads: mat(P.pads, o), eye: mat(0x111111, o),
    };
    this.group = new THREE.Group();
    scene.add(this.group);
    const cyl = new THREE.CylinderGeometry(1, 1, 1, 18, 1, true);
    const sph = new THREE.SphereGeometry(1, 20, 14);
    this.bones = [];
    this.joints = [];
    const bone = (a, b, r0, r1, m) => {
      const g = new THREE.CylinderGeometry(r1, r0, 1, 18, 1, true);
      const mesh = new THREE.Mesh(g, m); mesh.castShadow = !ghost;
      this.group.add(mesh); this.bones.push({ a, b, mesh });
    };
    const joint = (k, r, m) => {
      const mesh = new THREE.Mesh(sph, m); mesh.scale.setScalar(r); mesh.castShadow = !ghost;
      this.group.add(mesh); this.joints.push({ k, mesh });
    };
    const M = this.m;
    // 軀幹（帽T）
    bone('pelvis', 'chest', 0.13, 0.15, M.hoodie);
    joint('pelvis', 0.135, M.pants); joint('chest', 0.15, M.hoodie);
    bone('chest', 'neck', 0.06, 0.05, M.skin);
    // 手臂
    for (const s of ['L', 'R']) {
      bone('sh' + s, 'el' + s, 0.05, 0.045, M.hoodie);
      bone('el' + s, 'wr' + s, 0.042, 0.035, M.skin);
      joint('sh' + s, 0.058, M.hoodie); joint('el' + s, 0.048, M.pads); joint('wr' + s, 0.045, M.pads);
      // 腿
      bone('hip' + s, 'knee' + s, 0.075, 0.06, M.pants);
      bone('knee' + s, 'ankle' + s, 0.058, 0.045, M.pants);
      joint('hip' + s, 0.08, M.pants); joint('knee' + s, 0.068, M.pads); joint('ankle' + s, 0.046, M.shoe);
    }
    // 頭＋安全帽＋臉（耳朵、眼睛、眉毛、嘴：讓人一眼看出教練在看哪裡——教練最常提醒「眼睛看前方」）
    this.head = new THREE.Group(); this.group.add(this.head);
    const headM = new THREE.Mesh(sph, M.skin); headM.scale.set(0.098, 0.118, 0.105); headM.castShadow = !ghost; this.head.add(headM);
    const jaw = new THREE.Mesh(sph, M.skin); jaw.scale.set(0.075, 0.06, 0.08); jaw.position.set(0, -0.055, 0.02); this.head.add(jaw);
    const helm = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 14, 0, Math.PI * 2, 0, Math.PI * 0.52), M.helmet);
    helm.scale.set(0.118, 0.122, 0.126); helm.position.set(0, 0.022, -0.006); helm.rotation.x = -0.18; helm.castShadow = !ghost; this.head.add(helm);
    const white = mat(0xffffff, o);
    for (const s of [-1, 1]) {
      const ear = new THREE.Mesh(sph, M.skin); ear.scale.set(0.018, 0.03, 0.02); ear.position.set(s * 0.098, -0.01, -0.005); this.head.add(ear);
      const ew = new THREE.Mesh(sph, white); ew.scale.set(0.02, 0.014, 0.01); ew.position.set(s * 0.038, 0.004, 0.095); this.head.add(ew);
      const e = new THREE.Mesh(sph, M.eye); e.scale.setScalar(0.0105); e.position.set(s * 0.038, 0.004, 0.103); this.head.add(e);
      const br = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), M.eye); br.position.set(s * 0.038, 0.03, 0.1); br.rotation.z = s * -0.12; this.head.add(br);
    }
    const nose = new THREE.Mesh(sph, M.skin); nose.scale.set(0.013, 0.022, 0.02); nose.position.set(0, -0.022, 0.108); this.head.add(nose);
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), mat(0x9a4a3a, o)); mouth.position.set(0, -0.058, 0.098); this.head.add(mouth);
    const hand = (k) => { const m = new THREE.Mesh(sph, M.skin); m.scale.set(0.04, 0.05, 0.03); this.group.add(m); return m; };
    this.hands = { L: hand('L'), R: hand('R') };
    // 鞋子
    this.shoes = {};
    for (const s of ['L', 'R']) {
      const g = new THREE.Group();
      const up = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.07, 0.25), M.shoe); up.position.y = 0.045; up.castShadow = !ghost;
      const so = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.022, 0.265), M.sole); so.position.y = 0.011;
      g.add(up, so); this.group.add(g); this.shoes[s] = g;
    }
    this._v = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  }

  set visible(v) { this.group.visible = v; }

  // J：關節字典（陣列座標）
  update(J) {
    const [a, b, d] = this._v;
    for (const { a: ka, b: kb, mesh } of this.bones) {
      if (!J[ka] || !J[kb]) { mesh.visible = false; continue; }
      mesh.visible = true;
      a.fromArray(J[ka]); b.fromArray(J[kb]);
      d.subVectors(b, a); const L = d.length();
      mesh.position.addVectors(a, b).multiplyScalar(0.5);
      mesh.scale.set(1, L, 1);
      mesh.quaternion.setFromUnitVectors(UP, d.normalize());
    }
    for (const { k, mesh } of this.joints) {
      if (!J[k]) { mesh.visible = false; continue; }
      mesh.visible = true; mesh.position.fromArray(J[k]);
    }
    // 頭：位置 + 朝向（face 向量 = 頭的 +Z、headUp = 頭的 +Y）
    if (J.head) {
      this.head.position.fromArray(J.head);
      const z = new THREE.Vector3().fromArray(J.face || [0, 0, 1]).normalize();
      const y0 = new THREE.Vector3().fromArray(J.headUp || [0, 1, 0]);
      const x = new THREE.Vector3().crossVectors(y0, z).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      this.head.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
    }
    for (const s of ['L', 'R']) {
      const hm = this.hands[s]; const w = J['wr' + s], e = J['el' + s];
      if (w && e) { hm.visible = true; a.fromArray(e); b.fromArray(w); d.subVectors(b, a).normalize(); hm.position.copy(b).addScaledVector(d, 0.05); hm.quaternion.setFromUnitVectors(UP, d); } else hm.visible = false;
    }
    for (const s of ['L', 'R']) {
      const g = this.shoes[s];
      const toe = J['toe' + s], heel = J['heel' + s];
      if (!toe || !heel) { g.visible = false; continue; }
      g.visible = true;
      a.fromArray(heel); b.fromArray(toe);
      g.position.addVectors(a, b).multiplyScalar(0.5);
      g.position.y -= 0.0;
      const z = d.subVectors(b, a).normalize().clone();
      const yv = new THREE.Vector3(0, 1, 0);
      if (J.board && J['on' + s] !== false) {
        // 鞋底貼著板面（板子翹起時鞋子跟著翹）
      }
      const x = new THREE.Vector3().crossVectors(yv, z).normalize();
      const y = new THREE.Vector3().crossVectors(z, x);
      g.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
      g.position.addScaledVector(y, -0.01);
    }
  }
}

// 滑板（板面有前後翹、砂紙、輪架、輪子）
export class Board {
  constructor(scene) {
    this.outer = new THREE.Group(); scene.add(this.outer);
    this.pivotG = new THREE.Group(); this.outer.add(this.pivotG);
    this.rollG = new THREE.Group(); this.pivotG.add(this.rollG);
    this.inner = new THREE.Group(); this.rollG.add(this.inner);
    const deckM = mat(0xc98a4b, { roughness: 0.7 });
    const gripM = mat(0x1b1b1b, { roughness: 0.95 });
    const truckM = mat(0xb9c0c7, { metalness: 0.7, roughness: 0.35 });
    const wheelM = mat(0xfff3d6, { roughness: 0.45 });
    const W = DIM.deckW, T = 0.012, top = DIM.deckH;
    const piece = (len, cx, pitch) => {
      const g = new THREE.Group();
      const deck = new THREE.Mesh(new THREE.BoxGeometry(len, T, W), deckM); deck.position.y = -T / 2; deck.castShadow = true; deck.receiveShadow = true;
      const grip = new THREE.Mesh(new THREE.BoxGeometry(len, 0.002, W - 0.004), gripM); grip.position.y = 0.001;
      g.add(deck, grip);
      g.position.set(cx, top, 0); g.rotation.z = pitch;
      this.inner.add(g);
      return g;
    };
    piece(0.56, 0, 0);
    const kick = 0.13, kAng = 0.33;
    const t1 = piece(kick, 0.28 + Math.cos(kAng) * kick / 2, kAng); t1.position.y += Math.sin(kAng) * kick / 2;
    const t2 = piece(kick, -0.28 - Math.cos(kAng) * kick / 2, -kAng); t2.position.y += Math.sin(kAng) * kick / 2;
    // 圓頭
    for (const [x, y, s] of [[0.28 + Math.cos(kAng) * kick, top + Math.sin(kAng) * kick, 1], [-0.28 - Math.cos(kAng) * kick, top + Math.sin(kAng) * kick, -1]]) {
      const c = new THREE.Mesh(new THREE.CylinderGeometry(W / 2, W / 2, T, 24, 1, false, s > 0 ? 0 : Math.PI, Math.PI), deckM);
      c.position.set(x, y - T / 2, 0); c.rotation.z = s * kAng; this.inner.add(c);
    }
    this.wheels = [];
    for (const x of [DIM.truckX, -DIM.truckX]) {
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.012, 0.06), truckM); base.position.set(x, top - T - 0.006, 0); this.inner.add(base);
      const hanger = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.02, 0.05, 12), truckM); hanger.position.set(x, 0.055, 0); this.inner.add(hanger);
      const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.2, 10), truckM); axle.rotation.x = Math.PI / 2; axle.position.set(x, DIM.wheelR, 0); this.inner.add(axle);
      for (const z of [0.085, -0.085]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(DIM.wheelR, DIM.wheelR, 0.032, 22), wheelM);
        w.rotation.x = Math.PI / 2; w.position.set(x, DIM.wheelR, z); w.castShadow = true; this.inner.add(w); this.wheels.push(w);
      }
    }
  }
  update(b, roll = 0) {
    this.outer.position.fromArray(b.pos || [0, 0, 0]);
    this.outer.rotation.set(0, (b.yaw || 0) * Math.PI / 180, 0);
    const pv = b.pivot || 0;
    this.pivotG.position.set(pv, 0, 0); this.pivotG.rotation.set(0, 0, (b.pitch || 0) * Math.PI / 180);
    this.rollG.rotation.set((b.roll || 0) * Math.PI / 180, 0, 0);
    this.inner.position.set(-pv, 0, 0);
    for (const w of this.wheels) w.rotation.y = roll;
  }
}

// 地面：會往後流動的水泥地（模擬滑行）
function groundTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#9aa3ad'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const v = 140 + Math.random() * 40 | 0; g.fillStyle = `rgba(${v},${v + 4},${v + 10},0.35)`;
    g.fillRect(Math.random() * 512, Math.random() * 512, 2, 2);
  }
  g.strokeStyle = 'rgba(60,66,74,0.55)'; g.lineWidth = 3;
  g.beginPath(); g.moveTo(0, 1); g.lineTo(512, 1); g.moveTo(1, 0); g.lineTo(1, 512); g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(20, 20); t.anisotropy = 4;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class Stage {
  constructor(canvas) {
    this.canvas = canvas;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    r.setPixelRatio(Math.min(devicePixelRatio, 2));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05;
    const s = this.scene = new THREE.Scene();
    s.background = new THREE.Color(0xdfe9f3);
    s.fog = new THREE.Fog(0xdfe9f3, 6, 18);
    this.camera = new THREE.PerspectiveCamera(38, 1, 0.05, 60);
    this.camera.position.set(0.5, 1.3, 4.3);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.target.set(0, 0.75, 0); this.controls.enableDamping = true;
    this.controls.minDistance = 1.2; this.controls.maxDistance = 9; this.controls.maxPolarAngle = Math.PI * 0.495;
    s.add(new THREE.HemisphereLight(0xffffff, 0x8a8f99, 1.3));
    const sun = new THREE.DirectionalLight(0xffffff, 2.2);
    sun.position.set(2.5, 5, 3); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024);
    Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2, near: 1, far: 12 });
    s.add(sun);
    this.tex = groundTexture();
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: this.tex, roughness: 0.95 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; s.add(ground);
    // 「方向」小箭頭：板頭往哪
    this.rig = new THREE.Group(); s.add(this.rig);
    this.coach = new Figure(this.rig);
    this.board = new Board(this.rig);
    this.ghost = null;
    this.clip = null; this.t = 0; this.speed = 1; this.playing = true; this.travel = 0; this.wheelRoll = 0;
    this.mirror = false;
    this.onFrame = null;
    this._last = performance.now();
    this._resize = () => this.resize();
    addEventListener('resize', this._resize);
    this._ro = new ResizeObserver(() => this.resize()); this._ro.observe(canvas);
    this.resize();
    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }
  resize() {
    const w = this.canvas.clientWidth || 300, h = this.canvas.clientHeight || 300;
    this.renderer.setSize(w, h, false); this.camera.aspect = w / h;
    // 直式螢幕視野窄：把垂直視角放大，讓人＋滑板都進得來
    this.camera.fov = w / h < 1 ? 38 + (1 - w / h) * 22 : 38;
    this.camera.updateProjectionMatrix();
  }
  setMirror(m) { this.mirror = m; this.rig.scale.x = m ? -1 : 1; this.tex.repeat.x = 20; }
  view(name) {
    // 鏡頭預設位置（距離拉遠一點，上下的按鈕才不會擋到人和板子）
    const v = {
      front: [0.5, 1.3, 4.3],      // 腳尖那側：看得到整塊板子
      q34: [2.6, 1.2, 3.4],        // 斜前方 45°：ollie、manual 看板子翹起最清楚
      side: [4.2, 1.2, 0.3],       // 從板頭看：側面看膝蓋彎曲
      back: [-0.4, 1.5, -4.2],
      top: [0.01, 5.2, 0.8],
      low: [1.6, 0.4, 2.2],        // 腳：看腳的位置
    }[name];
    if (v) { this.camera.position.set(...v); this.controls.target.set(0, name === 'low' ? 0.3 : 0.8, 0); this.controls.update(); }
  }
  play(clip) { this.clip = clip; this.t = 0; this.playing = true; }
  showGhost(on) {
    if (on && !this.ghost) this.ghost = new Figure(this.rig, { ghost: true, palette: { hoodie: 0x1fc47a, pants: 0x1fc47a, skin: 0x1fc47a, shoe: 0x1fc47a, helmet: 0x1fc47a, pads: 0x1fc47a } });
    if (this.ghost) this.ghost.visible = on;
  }
  poseAt(t) { return sample(this.clip, t); }
  _loop(now) {
    if (this._dead) return;
    requestAnimationFrame(this._loop);
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    if (this.clip) {
      if (this.playing) this.t += dt * this.speed;
      if (!this.clip.loop && this.t > this.clip.dur + 1.2) this.t = 0;   // 非循環動作：停一下再重播
      const P = sample(this.clip, this.t);
      const J = solve(P);
      this.coach.update(J);
      this.board.update(P.board, this.wheelRoll);
      const v = (P.speed || 0) * (this.playing ? this.speed : 0);
      this.travel += v * dt; this.wheelRoll -= v * dt / DIM.wheelR;
      this.tex.offset.x = (this.mirror ? 1 : -1) * this.travel / 2 % 1;
      if (this.onFrame) this.onFrame(this.t, P, J);
    }
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
  dispose() { removeEventListener('resize', this._resize); this._ro.disconnect(); this._dead = true; this.renderer.dispose(); }
}
