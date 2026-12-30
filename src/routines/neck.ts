import { pose, stand } from '../core/pose.ts'
import type { Hand, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

function both(to: Reach, elbow: number, hand: Hand = 'open') {
  return { L: { to, elbow, hand }, R: { to, elbow, hand } }
}

/** Both arms carried by shoulders raised this many metres. */
function lifted(shrug: number, to: Reach, elbow: number) {
  const arm = { to, elbow, hand: 'open' as const, shrug }
  return { L: arm, R: arm }
}

const planted = { to: [0.075, 0] as const, turn: 9 }
const base = pose(stand, { rise: -0.008, legs: { L: planted, R: planted } })

// Fingertips stay on the shoulders while their angle there steers the elbow round the circle.
const elbowsAhead = pose(base, { rise: -0.012, bend: [3, 0], arms: both([0, 0.129, 0.075], 22) })
const elbowsUp = pose(base, { rise: -0.003, bend: [-1, 0], arms: lifted(0.035, [-0.045, 0.165, 0.035], 104) })
const elbowsBack = pose(base, { rise: -0.004, bend: [-4, 0], arms: both([0.011, 0.14, -0.034], 2) })
const elbowsDown = pose(base, { rise: -0.014, bend: [0, 0], arms: both([0.105, 0.115, -0.004], 0) })

const shoulderRoll: Move = {
  id: 'shoulder-roll',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand([0, 4], (start): Key[] => [
    { at: start, pose: elbowsAhead, ease: 'flow' },
    { at: start + 1, pose: elbowsUp, ease: 'flow' },
    { at: start + 2, pose: elbowsBack, ease: 'flow' },
    { at: start + 3, pose: elbowsDown, ease: 'flow' },
  ]),
}

const heavy = pose(base, { rise: -0.018, bend: [2, 0], arms: lifted(-0.012, [0.2, -0.965, 0.08], 12) })
const shrugStart = pose(base, { rise: -0.008, arms: both([0.22, -0.9, 0.09], 32) })
const shrugged = pose(base, { rise: 0, bend: [-2, 0], arms: lifted(0.055, [0.22, -0.92, 0.09], 30) })
const shrugHeld = pose(shrugged, { bend: [-3, 0], arms: lifted(0.06, [0.22, -0.92, 0.09], 30) })

const shrugDrop: Move = {
  id: 'shrug-drop',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: shrugStart, ease: 'flow' },
    { at: 1, pose: shrugged, ease: 'settle' },
    { at: 3, pose: shrugHeld, ease: 'settle' },
    { at: 4.6, pose: heavy, ease: 'settle' },
    { at: 7, pose: pose(heavy, { rise: -0.012, bend: [1, 0] }), ease: 'settle' },
  ],
}

/** Centre, breathe, go to the left end point, hold it alive, come back and pause; then the same to the right. */
function eachSide(centre: Pose, end: (sign: 1 | -1) => Pose): Key[] {
  const half = (start: number, sign: 1 | -1): Key[] => {
    const there = end(sign)
    return [
      { at: start, pose: centre, ease: 'settle' },
      { at: start + 2, pose: there, ease: 'settle' },
      { at: start + 3.5, pose: pose(there, { rise: 0, bend: [-1.5, 0] }), ease: 'settle' },
      { at: start + 5, pose: there, ease: 'settle' },
      { at: start + 7, pose: centre, ease: 'settle' },
    ]
  }
  return [...half(0, 1), ...half(8, -1)]
}

const handsOnHips = pose(base, { arms: both([0.05, -0.58, 0.1], 80) })

const headTurn: Move = {
  id: 'head-turn',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: eachSide(handsOnHips, (sign) => pose(handsOnHips, { rise: -0.012, head: [0, 0, 50 * sign] })),
}

const level = pose(base, { arms: both([0.22, -0.95, 0.09], 14) })

const earShoulder: Move = {
  id: 'ear-shoulder',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: eachSide(level, (sign) => {
    const long = { to: [0.33, -0.94, 0.03] as const, elbow: 6 }
    return pose(level, {
      rise: -0.012,
      head: [0, 20 * sign, 0],
      arms: sign === 1 ? { R: long } : { L: long },
    })
  }),
}

const chinBack = pose(level, { rise: 0, bend: [-3, 0], head: [3, 0, 0] })
const nodded = pose(level, { rise: -0.012, bend: [0, 0], head: [20, 0, 0] })

const chinNod: Move = {
  id: 'chin-nod',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(level, { rise: -0.004, bend: [-1, 0], head: [1, 0, 0] }), ease: 'settle' },
    { at: 1, pose: chinBack, ease: 'settle' },
    { at: 3, pose: nodded, ease: 'settle' },
    { at: 4, pose: nodded, ease: 'settle' },
    { at: 6, pose: level, ease: 'settle' },
    { at: 7, pose: level, ease: 'settle' },
  ],
}

// Both hands stay behind the head throughout; only the elbows open and draw back.
const laced = pose(base, { rise: -0.012, bend: [2, 0], arms: both([-0.23, 0.31, -0.225], 47) })
const elbowsOpen = pose(base, { rise: -0.002, bend: [-1, 0], arms: both([-0.23, 0.31, -0.225], 125) })
const pressing = pose(elbowsOpen, { rise: -0.008, bend: [-3, 0], arms: both([-0.23, 0.31, -0.235], 150) })

const headPress: Move = {
  id: 'head-press',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(laced, { arms: both([-0.23, 0.31, -0.225], 50) }), ease: 'flow' },
    { at: 1, pose: elbowsOpen, ease: 'settle' },
    { at: 2, pose: pressing, ease: 'settle' },
    { at: 4, pose: pressing, ease: 'settle' },
    { at: 6, pose: laced, ease: 'settle' },
  ],
}

const ball = both([-0.2, -0.56, 0.5], 50)
const rounded = pose(base, { rise: -0.02, bend: [7, 0], head: [10, 0, 0], arms: ball })
const opening = pose(base, { rise: -0.008, bend: [0, 0], head: [3, 0, 0], arms: both([0.42, -0.5, 0.6], 40) })
const opened = pose(base, { rise: 0, bend: [-5, 0], arms: both([0.86, -0.36, -0.15], 30) })

const openChest: Move = {
  id: 'open-chest',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: opening, ease: 'flow' },
    { at: 2, pose: opened, ease: 'settle' },
    {
      at: 4,
      pose: pose(opened, { bend: [-7, 0], arms: both([0.88, -0.33, -0.18], 30) }),
      ease: 'settle',
    },
    {
      at: 5.4,
      pose: pose(base, { rise: -0.01, bend: [2, 0], head: [5, 0, 0], arms: both([0.5, -0.45, 0.55], 40) }),
      ease: 'flow',
    },
    { at: 7, pose: rounded, ease: 'settle' },
  ],
}

const goal = pose(base, { rise: -0.002, bend: [-1, 0], arms: both([0.5, 0.52, 0.03], 2) })
const squeezed = pose(base, { rise: -0.014, bend: [-5, 0], arms: both([0.46, 0.05, -0.12], 6) })

const elbowBack: Move = {
  id: 'elbow-back',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(goal, { arms: both([0.52, 0.42, 0.04], 2) }), ease: 'flow' },
    { at: 1, pose: goal, ease: 'settle' },
    { at: 3.5, pose: squeezed, ease: 'settle' },
    { at: 4.5, pose: pose(squeezed, { bend: [-6, 0] }), ease: 'settle' },
    { at: 7, pose: pose(goal, { arms: both([0.52, 0.36, 0.04], 2) }), ease: 'flow' },
  ],
}

const sunk = pose(base, { rise: -0.02, bend: [3, 0], head: [4, 0, 0], arms: both([0.2, -0.96, 0.1], 12) })
const floating = pose(base, { rise: 0, bend: [-3, 0], arms: both([0.66, -0.62, 0.2], 44) })

const letGo: Move = {
  id: 'let-go',
  beats: 8,
  cycles: 2,
  alternate: false,
  keys: [
    { at: 0, pose: pose(sunk, { rise: -0.012, bend: [0, 0], head: [0, 0, 0] }), ease: 'settle' },
    { at: 3, pose: floating, ease: 'settle' },
    { at: 4, pose: pose(floating, { rise: -0.006, bend: [0, 0] }), ease: 'flow' },
    { at: 7, pose: sunk, ease: 'settle' },
  ],
}

export const neck: Routine = {
  id: 'neck',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [shoulderRoll, shrugDrop, headTurn, earShoulder, chinNod, headPress, openChest, elbowBack, letGo],
}
