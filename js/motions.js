// 滑伴 · 教練示範動作（關鍵影格）
// 只寫跟上一格不同的地方；rig.buildClip 會一格一格繼承。
// 慣用腳 regular（左腳在前）；goofy 直接把整個場景左右鏡像。
import { buildClip, rotAxis } from './rig.js';

// 以後輪（或前輪）為支點轉板時，板子的位置要補償，輪子才不會滑走
function pivotPos(yawDeg, pivot, base = [0, 0, 0]) {
  const r = rotAxis([pivot, 0, 0], [0, 1, 0], yawDeg * Math.PI / 180);
  return [base[0] + pivot - r[0], base[1], base[2] + pivot * 0 - r[2]];
}

const ARMS_RELAX = { armL: { up: [-0.35, -0.9, 0.1], fore: [-0.15, -0.95, 0.25] }, armR: { up: [0.35, -0.9, 0.1], fore: [0.15, -0.95, 0.25] } };
const ARMS_OUT = { armL: { up: [-0.85, -0.45, 0.15], fore: [-0.9, -0.2, 0.35] }, armR: { up: [0.85, -0.45, 0.1], fore: [0.9, -0.2, 0.3] } };
const ARMS_LOW = { armL: { up: [-0.25, -0.9, 0.35], fore: [-0.1, -0.7, 0.7] }, armR: { up: [0.25, -0.9, 0.35], fore: [0.1, -0.7, 0.7] } };

export const MOTIONS = {
  // 0. 原地站姿：板子放草地/地毯上，找平衡
  stance: buildClip({
    loop: true, dur: 4,
    base: { speed: 0, footL: { p: [0.18, 0, 0], ang: 30 }, footR: { p: [-0.21, 0, 0], ang: 5 }, pelvis: [-0.01, 0.98, 0] },
    keys: [
      { t: 0, p: {} },
      { t: 1.4, p: { pelvis: [0.0, 0.94, 0], lean: 8, ...ARMS_OUT } },
      { t: 2.8, p: { pelvis: [-0.02, 0.97, 0], lean: 6, ...ARMS_RELAX } },
      { t: 4, p: { pelvis: [-0.01, 0.98, 0] } },
    ],
  }),

  // 1. 推板（後腳推地）
  push: buildClip({
    loop: true, dur: 2.6,
    base: {
      speed: 1.6, facing: 55, lean: 10, pelvis: [0.12, 0.95, 0.0], head: { yaw: 15, pitch: -15 },
      footL: { on: 'board', p: [0.16, 0, 0.0], ang: 80 },
      footR: { on: 'ground', p: [-0.2, 0.105, 0.0], ang: 0, yaw: 10 },
    },
    keys: [
      { t: 0, p: {} },
      { t: 0.45, p: { pelvis: [0.14, 0.86, 0.04], lean: 16, footR: { p: [0.05, 0.03, 0.2] }, armR: { up: [0.3, -0.9, 0.4], fore: [0.1, -0.8, 0.6] }, armL: { up: [-0.3, -0.9, -0.3], fore: [-0.1, -0.9, -0.3] } } },
      { t: 0.7, p: { footR: { p: [0.08, 0, 0.21] } } },
      { t: 1.35, linear: true, p: { footR: { p: [-0.5, 0, 0.21] }, pelvis: [0.12, 0.84, 0.04], armR: { up: [0.3, -0.9, -0.4], fore: [0.1, -0.9, -0.3] }, armL: { up: [-0.3, -0.9, 0.4], fore: [-0.1, -0.8, 0.6] } } },
      { t: 1.75, p: { footR: { p: [-0.35, 0.16, 0.1] }, pelvis: [0.1, 0.92, 0.02] } },
      { t: 2.2, p: { footR: { p: [-0.2, 0.105, 0.0] }, pelvis: [0.12, 0.95, 0], lean: 10, ...ARMS_RELAX } },
      { t: 2.6, p: {} },
    ],
  }),

  // 2. 腳煞車（後腳輕刷地面減速）
  brake: buildClip({
    loop: true, dur: 4.2,
    base: {
      speed: 1.6, facing: 55, lean: 8, pelvis: [0.12, 0.96, 0], head: { yaw: 15, pitch: -12 },
      footL: { on: 'board', p: [0.16, 0, 0.0], ang: 80 },
      footR: { on: 'ground', p: [-0.2, 0.105, 0.0], ang: 0, yaw: 10 },
    },
    keys: [
      { t: 0, p: {} },
      { t: 0.6, p: { pelvis: [0.14, 0.86, 0.04], lean: 14, footR: { p: [-0.05, 0.07, 0.2] }, ...ARMS_OUT } },
      { t: 1.1, p: { speed: 1.4, footR: { p: [-0.12, 0.004, 0.21] } } },
      { t: 2.6, linear: true, p: { speed: 0.15, footR: { p: [-0.14, 0.004, 0.21] }, pelvis: [0.14, 0.85, 0.04] } },
      { t: 3.1, p: { speed: 0, footR: { p: [-0.14, 0, 0.21] }, pelvis: [0.08, 0.96, 0.08], lean: 6, ...ARMS_RELAX } },
      { t: 3.7, p: { speed: 0 } },
      { t: 4.2, p: { speed: 1.6, footR: { p: [-0.2, 0.105, 0.0] }, pelvis: [0.12, 0.96, 0], lean: 8 } },
    ],
  }),

  // 3. 壓板轉彎（toe side / heel side）
  carve: buildClip({
    loop: true, dur: 6,
    base: { speed: 1.8, footL: { p: [0.18, 0, 0.0], ang: 40 }, footR: { p: [-0.2, 0, 0.0], ang: 8 }, head: { yaw: 60, pitch: -10 } },
    keys: [
      { t: 0, p: { board: { yaw: 0, roll: 0 } } },
      { t: 1.5, p: { board: { yaw: 18, roll: 7 }, lean: 18, pelvis: [0, 0.92, 0.07], twist: 12, head: { yaw: 75 }, ...ARMS_OUT } },
      { t: 3, p: { board: { yaw: 0, roll: 0 }, lean: 6, pelvis: [0, 0.97, 0], twist: 0, head: { yaw: 60 }, ...ARMS_RELAX } },
      { t: 4.5, p: { board: { yaw: -18, roll: -7 }, lean: -4, pelvis: [0, 0.9, -0.07], twist: -12, head: { yaw: 45 }, ...ARMS_OUT } },
      { t: 6, p: { board: { yaw: 0, roll: 0 }, lean: 6, pelvis: [-0.01, 0.98, 0], twist: 0, head: { yaw: 60 }, ...ARMS_RELAX } },
    ],
  }),

  // 4. Kick turn（踩板尾、翹板頭、以後輪為軸轉 90°）
  kickturn: buildClip({
    loop: false, dur: 3.4,
    base: { speed: 0, footL: { p: [0.1, 0, 0.0], ang: 35 }, footR: { p: [-0.29, 0, 0.0], ang: 10 } },
    keys: [
      { t: 0, p: {} },
      { t: 0.6, p: { pelvis: [-0.08, 0.9, 0], lean: 10, twist: 0, ...ARMS_OUT } },
      { t: 1.0, p: { board: { pitch: 14, pivot: -0.22 }, twist: 30, head: { yaw: 85 } } },
      { t: 1.5, p: { board: { yaw: 45, pos: pivotPos(45, -0.22), pitch: 14, pivot: -0.22 }, twist: 20 } },
      { t: 2.0, p: { board: { yaw: 90, pos: pivotPos(90, -0.22), pitch: 14, pivot: -0.22 }, twist: 0, head: { yaw: 70 } } },
      { t: 2.4, p: { board: { yaw: 90, pos: pivotPos(90, -0.22), pitch: 0, pivot: -0.22 }, pelvis: [-0.06, 0.9, 0] } },
      { t: 3.0, p: { pelvis: [-0.02, 0.98, 0], lean: 6, ...ARMS_RELAX } },
      { t: 3.4, p: {} },
    ],
  }),

  // 5. Tic-tac（左右小幅 kick turn 前進）
  tictac: buildClip({
    loop: true, dur: 2.4,
    base: { speed: 0.6, footL: { p: [0.1, 0, 0.0], ang: 35 }, footR: { p: [-0.29, 0, 0.0], ang: 10 }, pelvis: [-0.07, 0.91, 0], lean: 10, ...ARMS_OUT },
    keys: [
      { t: 0, p: { board: { yaw: 0, pitch: 0, pivot: -0.22, pos: [0, 0, 0] }, twist: 0 } },
      { t: 0.35, p: { board: { yaw: 0, pitch: 10, pivot: -0.22, pos: [0, 0, 0] } } },
      { t: 0.65, p: { board: { yaw: 25, pitch: 10, pivot: -0.22, pos: pivotPos(25, -0.22) }, twist: 22 } },
      { t: 0.95, p: { board: { yaw: 25, pitch: 0, pivot: -0.22, pos: pivotPos(25, -0.22) } } },
      { t: 1.2, p: { board: { yaw: 0, pitch: 0, pivot: -0.22, pos: [0, 0, 0] }, twist: 0 } },
      { t: 1.55, p: { board: { yaw: 0, pitch: 10, pivot: -0.22, pos: [0, 0, 0] } } },
      { t: 1.85, p: { board: { yaw: -25, pitch: 10, pivot: -0.22, pos: pivotPos(-25, -0.22) }, twist: -22 } },
      { t: 2.15, p: { board: { yaw: -25, pitch: 0, pivot: -0.22, pos: pivotPos(-25, -0.22) } } },
      { t: 2.4, p: { board: { yaw: 0, pitch: 0, pivot: -0.22, pos: [0, 0, 0] }, twist: 0 } },
    ],
  }),

  // 6. Manual（只用後輪平衡）
  manual: buildClip({
    loop: true, dur: 4.4,
    base: { speed: 1.5, footL: { p: [0.12, 0, 0.0], ang: 38 }, footR: { p: [-0.24, 0, 0.0], ang: 10 } },
    keys: [
      { t: 0, p: {} },
      { t: 0.7, p: { pelvis: [-0.1, 0.93, 0], lean: 2, footL: { p: [0.04, 0, 0] }, footR: { p: [-0.28, 0, 0] }, ...ARMS_OUT } },
      { t: 1.1, p: { board: { pitch: 9, pivot: -0.22 } } },
      { t: 1.8, p: { board: { pitch: 7, pivot: -0.22 }, pelvis: [-0.09, 0.93, 0] } },
      { t: 2.5, p: { board: { pitch: 10, pivot: -0.22 }, pelvis: [-0.11, 0.93, 0], side: 3 } },
      { t: 3.2, p: { board: { pitch: 8, pivot: -0.22 }, side: -2 } },
      { t: 3.6, p: { board: { pitch: 0, pivot: -0.22 }, pelvis: [-0.02, 0.96, 0], side: 0 } },
      { t: 4.4, p: { pelvis: [-0.01, 0.98, 0], footL: { p: [0.12, 0, 0] }, footR: { p: [-0.24, 0, 0] }, lean: 6, ...ARMS_RELAX } },
    ],
  }),

  // 7. Ollie（蹲 → 踩板尾 pop → 前腳往板頭刷 → 收腿 → 屈膝落地）
  ollie: buildClip({
    loop: false, dur: 3.2,
    base: { speed: 1.4, footL: { p: [0.04, 0, 0.0], ang: 40 }, footR: { p: [-0.31, 0, 0.0], ang: 12 }, pelvis: [-0.06, 0.97, 0], head: { yaw: 70, pitch: -18 } },
    keys: [
      { t: 0, p: {} },
      { t: 0.7, p: { pelvis: [-0.06, 0.79, 0], lean: 18, ...ARMS_LOW } },
      { t: 0.95, p: { pelvis: [-0.05, 0.86, 0], lean: 12, board: { pitch: 24, pivot: -0.33 }, footL: { p: [0.1, 0, 0], ang: 50 }, footR: { p: [-0.31, 0, 0] } } },
      { t: 1.12, p: { pelvis: [-0.02, 1.08, 0], lean: 6, board: { pitch: 20, pivot: -0.33, pos: [0, 0.1, 0] }, footL: { p: [0.27, 0, 0], ang: 65 }, footR: { p: [-0.3, 0, 0], lift: 0.02 }, armL: { up: [-0.6, 0.3, 0.3], fore: [-0.5, 0.6, 0.3] }, armR: { up: [0.6, 0.2, 0.2], fore: [0.5, 0.5, 0.2] } } },
      { t: 1.32, p: { pelvis: [0, 1.12, 0], lean: 10, board: { pitch: 0, pivot: 0, pos: [0, 0.32, 0] }, footL: { p: [0.18, 0, 0], ang: 45, lift: 0 }, footR: { p: [-0.22, 0, 0], lift: 0 }, ...ARMS_OUT } },
      { t: 1.55, p: { pelvis: [0, 0.98, 0], board: { pos: [0, 0.08, 0] } } },
      { t: 1.66, p: { pelvis: [0, 0.83, 0], lean: 16, board: { pos: [0, 0, 0] } } },
      { t: 2.3, p: { pelvis: [-0.01, 0.97, 0], lean: 6, ...ARMS_RELAX } },
      { t: 3.2, p: {} },
    ],
  }),

  // 安全：失去平衡時往前跑下板（run-out）
  runout: buildClip({
    loop: false, dur: 3.2,
    base: { speed: 1.4 },
    keys: [
      { t: 0, p: {} },
      { t: 0.5, p: { pelvis: [0.02, 0.86, 0], lean: 18, side: -6, ...ARMS_OUT } },
      { t: 0.9, p: { facing: 50, pelvis: [0.2, 0.9, 0.12], footL: { on: 'ground', p: [0.35, 0, 0.22], ang: 85, yaw: 0 }, head: { yaw: 10, pitch: -10 } } },
      { t: 1.3, p: { speed: 0.6, board: { pos: [0.4, 0, 0] }, footR: { on: 'ground', p: [0.55, 0, 0.32], ang: 85, yaw: 0 }, pelvis: [0.6, 0.95, 0.25], facing: 85 } },
      { t: 1.8, p: { speed: 0.2, board: { pos: [0.9, 0, -0.05] }, footL: { p: [0.95, 0, 0.22] }, pelvis: [0.95, 0.97, 0.27], lean: 8, ...ARMS_RELAX } },
      { t: 3.2, p: { speed: 0 } },
    ],
  }),
};
