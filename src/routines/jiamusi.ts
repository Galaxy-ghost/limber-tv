import { mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Ease, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

function open(to: Reach): Arm {
  return { to, elbow: 90, hand: 'open' }
}

function both(arm: Arm) {
  return pose(stand, { arms: { L: arm, R: arm } })
}

function move(id: string, beats: number, cycles: number, keys: Key[]): Move {
  return { id, beats, cycles, alternate: false, keys }
}

// A five-step circle and a three-step kick change the lead foot on the return.
function paired(id: string, beats: number, cycles: number, half: Key[]): Move {
  const other = half.map(({ at, pose, ease }) => ({ at: at + beats, pose: mirror(pose), ease }))
  return move(id, beats * 2, cycles, half.concat(other))
}

const foot = { to: [-0.018, 0] as const, turn: 3 }
const land = pose(stand, { rise: -0.003, legs: { L: foot, R: foot } })
const leftStep = pose(land, { shift: [-0.03, 0] })
const rightStep = mirror(leftStep)
const liftRight = pose(land, {
  shift: [-0.083, 0],
  rise: 0.006,
  legs: { R: { to: [-0.018, 0.164], up: 0.077, pitch: 8 } },
})

const liftLeft = mirror(liftRight)

function key(at: number, upper: Pose, lower: Pose, ease: Ease): Key {
  const { arms, head, yaw, bend, twist } = upper
  return { at, pose: pose(lower, { arms, head, yaw, bend, twist }), ease }
}

function step(at: number, onBeat: Pose, between: Pose, ease: Ease): Key[] {
  return [
    key(at, onBeat, at % 2 ? rightStep : leftStep, ease),
    key(at + 0.5, between, at % 2 ? liftLeft : liftRight, 'flow'),
  ]
}

const up = both(open([0, 1, 0]))
const sweep = pose(stand, {
  arms: { L: open([0.93, -0.28, 0.19]), R: open([-0.71, -0.31, 0.61]) },
})
const low = pose(stand, {
  arms: { L: open([-0.16, -0.9, 0.37]), R: open([0.35, -0.89, 0.26]) },
  head: [0, 0, -25],
})
const bow = pose(stand, {
  arms: { L: open([-0.055, 0, 0.22]), R: open([1, 0, 0]) },
  head: [0, 0, -50],
})
const drawUp = pose(stand, {
  arms: { L: open([-0.02, 0.56, 0.34]), R: open([0.68, 0.73, 0.06]) },
  head: [0, 0, -20],
})
const startSweep = pose(stand, {
  arms: { L: open([0.55, 0.83, 0.08]), R: open([-0.46, 0.8, 0.38]) },
})

const circle = paired('arm-circle', 5, 4, [
  ...step(0, sweep, low, 'flow'),
  ...step(1, bow, drawUp, 'snap'),
  ...step(2, up, up, 'snap'),
  ...step(3, up, up, 'settle'),
  ...step(4, up, mirror(startSweep), 'settle'),
])

const front = both(open([0, 0, 1]))
const high = both(open([0, 0.75, 0.66]))
const down = both(open([0.125, -0.82, 0.52]))
const back = both(open([0.12, -0.85, -0.495]))
const reach = move('reach-swing', 4, 12, [
  ...step(0, front, high, 'snap'),
  ...step(1, up, high, 'snap'),
  ...step(2, front, down, 'snap'),
  ...step(3, back, down, 'snap'),
])

const liftedShoulders = both({ ...front.arms.L, shrug: 0.06 })
const shrug: Move = {
  ...paired('front-shrug', 1, 20, step(0, front, liftedShoulders, 'snap')),
  view: 32,
}

const bar = both({ to: [-0.21, 0, 0.4], elbow: 90, hand: 'fist' })
const spread = both({ to: [0.02, 0, 0.21], elbow: 90, hand: 'fist' })
const raised = both({ to: [-0.21, 0.5, 0.45], elbow: 0, hand: 'fist' })
const wide = both({ to: [0.5, 0.5, 0], elbow: 45, hand: 'fist' })
const opening = both({ to: [-0.08, 0, 0.32], elbow: 90, hand: 'fist' })
const unfolding = both({ to: [0.23, 0.5, 0.44], elbow: 16, hand: 'fist' })
const changing = both({ to: [0.04, 0.29, 0.43], elbow: 50, hand: 'fist' })
const chest = move('chest-open', 8, 6, [
  ...step(0, bar, opening, 'snap'),
  ...step(1, spread, opening, 'snap'),
  ...step(2, bar, opening, 'snap'),
  ...step(3, spread, changing, 'snap'),
  ...step(4, raised, unfolding, 'snap'),
  ...step(5, wide, unfolding, 'snap'),
  ...step(6, raised, unfolding, 'snap'),
  ...step(7, wide, changing, 'snap'),
])

const trailing = both(open([0.245, -0.843, -0.477]))
const overhead = pose(trailing, { bend: [0, 10], arms: { R: open([-0.31, 0.95, 0.03]) } })
const side = both(open([0.973, 0.2, -0.11]))
const arc = pose(stand, {
  bend: [0, 7],
  arms: { L: open([0.73, -0.58, -0.36]), R: open([0.426, 0.904, 0.02]) },
})
const transfer = pose(land, {
  shift: [-0.055, 0],
  rise: 0.002,
  legs: { R: { to: [-0.018, 0.082], up: 0.038, pitch: 5 } },
})
const swing = paired('side-swing', 1, 20, [
  key(0, overhead, leftStep, 'flow'),
  key(0.25, arc, transfer, 'flow'),
  key(0.5, side, liftRight, 'flow'),
  key(0.75, mirror(arc), transfer, 'flow'),
])
const penguin = paired('penguin', 1, 16, step(0, pose(trailing, { bend: [0, 14] }), trailing, 'flow'))
const turn = paired('trunk-turn', 1, 20, step(0, pose(bar, { yaw: 20, twist: 25 }), bar, 'settle'))

const tips = both(open([0, 0.08, 0.11]))
const support = pose(land, { shift: liftRight.shift })
const kick = pose(liftRight, { legs: { R: { to: [-0.018, 0.422], up: 0.11, pitch: 20 } } })
const kneeUp = pose(liftRight, { legs: { R: { to: [-0.018, 0.19], up: 0.08, pitch: 18 } } })
const kicks: Move = {
  ...paired('front-kick', 4, 6, [
    ...step(0, tips, tips, 'flow'),
    ...step(1, tips, tips, 'flow'),
    key(2, tips, leftStep, 'flow'),
    key(2.3, tips, support, 'settle'),
    key(2.6, tips, kneeUp, 'flow'),
    key(2.9, tips, kick, 'flow'),
    key(3.28, tips, kick, 'settle'),
    key(3.7, tips, support, 'settle'),
  ]),
  view: 36,
}

const waist = both({ to: [-0.045, -0.5, 0.13], elbow: 80, hand: 'open' })
const counterlean = pose(waist, { bend: [0, -4] })
const hip = pose(land, {
  shift: [-0.056, 0],
  rise: 0.003,
  legs: { R: { pitch: 12 } },
})
const halfStep = pose(hip, { shift: [-0.037, 0], legs: { R: { to: [-0.018, 0.048], up: 0.042 } } })
const sway = paired('hip-sway', 2, 12, [
  key(0, counterlean, hip, 'flow'),
  key(0.5, waist, land, 'flow'),
  key(1, counterlean, hip, 'flow'),
  key(1.5, waist, halfStep, 'flow'),
])

// Set 5 (BV1Ys411Q7bb), in place. Section six requires two forward hip thrusts on every step.
export const jiamusi: Routine = {
  id: 'jiamusi',
  bpm: 72,
  posture: 'stand',
  prop: 'none',
  moves: [circle, reach, shrug, chest, swing, penguin, turn, kicks, sway],
}
