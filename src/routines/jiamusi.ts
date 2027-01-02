import { mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Ease, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

const inward: Reach = [-1, 0, 0]
const outward: Reach = [1, 0, 0]
const ceiling: Reach = [0, 1, 0]
const floor: Reach = [0, -1, 0]
const forward: Reach = [0, 0, 1]

function open(to: Reach, palm: Reach, point: Reach = to): Arm {
  return { to, elbow: 90, hand: 'open', point, palm }
}

function fists(to: Reach, elbow: number, point: Reach, palm: Reach) {
  return both({ to, elbow, hand: 'fist', point, palm })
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
const land = pose(stand, { rise: -0.013, legs: { L: foot, R: foot } })
const leftStep = pose(land, { shift: [-0.03, 0] })
const rightStep = mirror(leftStep)
const liftRight = pose(land, {
  shift: [-0.083, 0],
  rise: 0.006,
  legs: { R: { to: [-0.018, 0.13], up: 0.064, pitch: 8 } },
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

const up = both(open(ceiling, inward))
const sweep = pose(stand, {
  arms: {
    L: open([0.93, -0.28, 0.19], [0.29, 0.95, 0]),
    R: open([-0.71, -0.31, 0.61], [0.33, -0.92, -0.2]),
  },
})
const low = pose(stand, {
  arms: {
    L: open([-0.16, -0.9, 0.37], [0.96, -0.18, -0.2]),
    R: open([0.35, -0.89, 0.26], [-0.91, -0.4, -0.1]),
  },
  head: [0, 0, -30],
})
const bow = pose(stand, {
  arms: { L: open([-0.055, 0, 0.22], floor, inward), R: open(outward, [0, -0.8, 0.6]) },
  head: [0, 0, -50],
})
const startSweep = pose(stand, {
  arms: {
    L: open([0.55, 0.83, 0.08], [-0.83, 0.55, 0]),
    R: open([-0.46, 0.8, 0.38], [-0.86, -0.5, 0]),
  },
})

const circle = paired('arm-circle', 5, 4, [
  ...step(0, sweep, low, 'flow'),
  ...step(1, bow, bow, 'snap'),
  ...step(2, up, up, 'settle'),
  ...step(3, up, up, 'settle'),
  ...step(4, up, mirror(startSweep), 'settle'),
])

const front = both(open(forward, floor))
const high = both(open([0, 0.75, 0.66], [0, -0.66, 0.75]))
const down = both(open([0.125, -0.82, 0.52], [0, -0.53, -0.84]))
const back = both(open([0.12, -0.85, -0.495], [0, 0.5, -0.866]))
const reach = move('reach-swing', 4, 12, [
  ...step(0, front, high, 'snap'),
  ...step(1, both(open(ceiling, forward)), high, 'snap'),
  ...step(2, front, down, 'snap'),
  ...step(3, back, down, 'snap'),
])

const palmsFacing = open(forward, inward)
const liftedShoulders = both({ ...palmsFacing, shrug: 0.06 })
const shrug: Move = {
  ...paired('front-shrug', 1, 20, step(0, both(palmsFacing), liftedShoulders, 'snap')),
  view: 32,
}

// Let the fist follow the forearm as the elbow opens.
const uprightFist: Reach = [0, 0.3, 0]
// The inward component keeps the turn from palm-up smooth. At the stop the fist faces straight down.
const bar = fists([-0.21, 0, 0.4], 90, inward, [-0.48, -0.875, 0])
const spread = fists([0.3, 0, 0.14], 90, [-0.75, 0, 0.66], floor)
const raised = fists([-0.21, 0.5, 0.45], 0, uprightFist, inward)
const wide = fists([0.5, 0.5, 0], 45, uprightFist, forward)
const unfolding = fists([0.23, 0.5, 0.44], 16, uprightFist, [-0.7, 0, 0.7])
const changing = fists([0.04, 0.29, 0.43], 50, [-0.65, 0.75, 0.1], [-0.7, -0.65, 0.28])
const chest = move('chest-open', 8, 6, [
  ...step(0, bar, bar, 'snap'),
  ...step(1, spread, spread, 'snap'),
  ...step(2, bar, bar, 'snap'),
  ...step(3, spread, changing, 'snap'),
  ...step(4, raised, unfolding, 'snap'),
  ...step(5, wide, unfolding, 'snap'),
  ...step(6, raised, unfolding, 'snap'),
  ...step(7, wide, changing, 'snap'),
])

const trailing = both(open([0.245, -0.843, -0.477], [-0.96, 0.24, 0.13], [0.05, -0.26, -0.14]))
const overhead = pose(trailing, { bend: [0, 10], arms: { R: open([-0.31, 0.95, 0.03], [-0.95, -0.31, 0]) } })
const sideLine: Reach = [0.973, 0.2, -0.11]
const side = pose(stand, { arms: { L: open(sideLine, ceiling), R: open(sideLine, floor) } })
const arc = pose(stand, {
  bend: [0, 7],
  arms: {
    L: open([0.73, -0.58, -0.36], [-0.25, 0.22, -0.94]),
    R: open([0.426, 0.904, 0.02], [0.4, -0.2, 0.89]),
  },
})
const returning = pose(mirror(arc), {
  arms: { L: { palm: [-0.9, 0.43, 0] }, R: { palm: [-0.64, -0.76, 0] } },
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
  key(0.75, returning, transfer, 'flow'),
])
// Leaning to the left, the right arm splays wide, the left one tucks behind the hip, and the head stays level.
const waddle = pose(trailing, {
  bend: [0, 14],
  head: [0, -10, 0],
  arms: {
    L: open([0.2, -0.86, -0.36], [-0.96, 0.24, 0.13]),
    R: open([0.52, -0.74, -0.42], [-0.82, -0.45, 0.35]),
  },
})
const penguin = paired('penguin', 1, 16, step(0, waddle, trailing, 'flow'))
// The waist turns the arms. The eyes stay on the line of march.
const turned = pose(bar, { yaw: 8, twist: 30, head: [0, 0, -38] })
const turn = paired('trunk-turn', 1, 20, step(0, turned, bar, 'settle'))

const tips = both(open([0.06, 0.13, 0.15], [0.4, -0.88, -0.23], [-0.895, -0.4, -0.2]))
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
  joinBeats: { feet: 0.3 },
}

const waist = both({ ...open([0.02, -0.5, 0.11], [-0.63, 0, -0.77], [-0.73, -0.29, 0.61]), elbow: 80 })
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
