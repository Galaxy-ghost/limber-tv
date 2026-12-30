import { pose, stand } from '../core/pose.ts'
import type { Arm, Move, Routine } from '../core/types.ts'

const stride = pose(stand, {
  shift: [0.095, 0],
  rise: -0.014,
  twist: -6,
  legs: { L: { up: 0.11, to: [0.035, 0.082] } },
  arms: { R: { to: [0.24, -0.65, 0.62] }, L: { to: [0.24, -0.9, -0.28] } },
})

const march: Move = {
  id: 'march',
  beats: 2,
  cycles: 8,
  alternate: true,
  keys: [
    { at: 0, pose: stand, ease: 'flow' },
    { at: 1, pose: stride, ease: 'flow' },
  ],
}

function both(to: Arm['to'], elbow: number) {
  return { L: { to, elbow }, R: { to, elbow } }
}
const step = pose(stand, {
  rise: -0.035,
  shift: [0.065, -0.025],
  legs: { L: { up: 0.065, to: [0.125, 0] } },
  arms: both([0.72, -0.62, 0.16], 35),
})
const wide = pose(stand, {
  rise: -0.045,
  shift: [-0.02, -0.04],
  legs: { L: { to: [0.215, 0] } },
  arms: both([0.97, 0.06, 0.12], 55),
})
const reach = pose(wide, { shift: [-0.13, -0.025], bend: [0, 5], arms: both([0.33, 0.91, 0.13], 70) })
const sweep: Move = {
  id: 'side-sweep',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    { at: 0, pose: stand, ease: 'flow' },
    { at: 1, pose: step, ease: 'flow' },
    { at: 2, pose: wide, ease: 'flow' },
    { at: 4, pose: reach, ease: 'flow' },
    { at: 6, pose: wide, ease: 'flow' },
    { at: 7, pose: step, ease: 'flow' },
  ],
}

const gather = pose(stand, {
  rise: -0.045,
  shift: [0, -0.045],
  bend: [5, 0],
  arms: both([-0.13, -0.42, 0.45], 28),
})
const open = pose(stand, { arms: both([0.32, 0.16, 0.72], 43) })
const sky = pose(stand, { arms: both([-0.055, 0.975, 0.15], 65), head: [-12, 0, 0] })
const stretch: Move = {
  id: 'sky',
  beats: 16,
  cycles: 2,
  alternate: false,
  keys: [
    { at: 0, pose: stand, ease: 'settle' },
    { at: 2, pose: gather, ease: 'settle' },
    { at: 5, pose: open, ease: 'flow' },
    { at: 8, pose: sky, ease: 'settle' },
    { at: 10, pose: sky, ease: 'settle' },
    { at: 13, pose: open, ease: 'flow' },
  ],
}

const foot = { to: [0.195, 0] as const, turn: 21 }
const fist: Arm = { to: [0.1, -0.51, 0.34], elbow: 22, hand: 'fist' }
const horse = pose(stand, {
  legs: { L: foot, R: foot },
  rise: -0.085,
  shift: [0, -0.08],
  bend: [6, 0],
  arms: { L: fist, R: fist },
})
const strike = pose(horse, {
  twist: -12,
  head: [0, 0, 12],
  shift: [-0.045, -0.035],
  arms: { R: { to: [0.13, -0.065, 0.966], elbow: 30 } },
})
const punch: Move = {
  id: 'horse-punch',
  beats: 4,
  cycles: 4,
  alternate: true,
  keys: [
    { at: 0, pose: horse, ease: 'settle' },
    { at: 2, pose: strike, ease: 'snap' },
  ],
}

export const demo = {
  id: 'demo',
  bpm: 80,
  posture: 'stand',
  prop: 'none',
  moves: [march, sweep, stretch, punch],
} satisfies Omit<Routine, 'id'> & { id: 'demo' }
