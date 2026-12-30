import { pose, stand } from '../core/pose.ts'
import type { Arm, Hand, Key, Leg, Move, Pose, Reach, Routine, Side } from '../core/types.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

function both(to: Reach, elbow: number, hand: Hand = 'open') {
  return { L: { to, elbow, hand }, R: { to, elbow, hand } }
}

// seat.ts compresses legs, bends and foot pitch for every routine, this one included:
// a foot written at front 1 lands 0.13 m ahead of rest, up 0.5 becomes 0.065 m, pitch keeps 40 %.
// The numbers below are the inputs that give the seated pose named beside them.
const lap = both([-0.122, -0.587, 0.424], 48)
const seatEdge = both([0.136, -0.931, 0.14], 33)
const sit = pose(stand, { arms: lap })
const holding = pose(stand, { arms: seatEdge })

const beats = [0, 1, 2, 3, 4, 5, 6, 7] as const

const tall = pose(sit, { bend: [-4, 0], arms: both([0.66, 0.6, 0.12], 62) })

const sitTall: Move = {
  id: 'sit-tall',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(sit, { bend: [-1, 0], arms: both([0.22, -0.62, 0.5], 48) }), ease: 'flow' },
    { at: 1.5, pose: pose(sit, { bend: [-3, 0], arms: both([0.84, -0.14, 0.24], 56) }), ease: 'flow' },
    { at: 3, pose: tall, ease: 'settle' },
    { at: 4, pose: pose(tall, { bend: [-1, 0] }), ease: 'settle' },
    { at: 5.5, pose: pose(sit, { bend: [1, 0], arms: both([0.84, -0.18, 0.3], 54) }), ease: 'flow' },
    {
      at: 7,
      pose: pose(sit, { bend: [4, 0], head: [4, 0, 0], arms: both([-0.12, -0.55, 0.43], 48) }),
      ease: 'settle',
    },
  ],
}

/** The left foot ahead of the chair, as far as the seated leg goes, with the ankle at this pitch. */
function ahead(up: number, pitch: number): Partial<Leg> {
  return { to: [0.04, 1], up, pitch }
}

const extended = pose(holding, {
  shift: [0.03, 0],
  bend: [-2, 0],
  head: [6, 0, 3],
  legs: { L: ahead(0.17, 0) },
})
const pointed = pose(extended, { legs: { L: ahead(0.17, 75) } })
const flexed = pose(extended, { bend: [-4, 0], legs: { L: ahead(0.17, -64) } })

const ankleFlex: Move = {
  id: 'ankle-flex',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    { at: 0, pose: holding, ease: 'settle' },
    { at: 1, pose: extended, ease: 'settle' },
    { at: 2, pose: pointed, ease: 'settle' },
    { at: 3, pose: flexed, ease: 'settle' },
    { at: 4, pose: pointed, ease: 'settle' },
    { at: 5, pose: flexed, ease: 'settle' },
    { at: 7, pose: holding, ease: 'settle' },
  ],
}

const pumpAhead: Arm = { to: [-0.02, -0.32, 0.56], elbow: 22, hand: 'fist' }
const pumpBack: Arm = { to: [0.16, -0.68, -0.22], elbow: 26, hand: 'fist' }

function sided(side: Side, own: Arm, other: Arm) {
  return side === 'L' ? { L: own, R: other } : { L: other, R: own }
}

/** One seated step: this foot lands on the beat, then the other knee lifts. */
function step(beat: number, land: Pose, lift: Pose): Key[] {
  const lands: Side = beat % 2 === 0 ? 'L' : 'R'
  const lifts: Side = lands === 'L' ? 'R' : 'L'
  const x = lands === 'L' ? -1 : 1
  const knee: Partial<Leg> = { up: 0.5, to: [0.04, 0.05], pitch: 20 }
  return [
    { at: beat, pose: land, ease: 'settle' },
    { at: beat + 0.5, ease: 'flow', pose: pose(lift, { shift: [0.05 * x, 0], legs: { [lifts]: knee } }) },
  ]
}

function pump(beat: number): Key[] {
  const left = beat % 2 === 0
  const passing = both([0.1, -0.62, 0.3], 24, 'fist')
  // After L lands the R knee lifts, and the opposite arm, L, swings ahead with it.
  const lift = pose(stand, {
    bend: [0, left ? 3 : -3],
    twist: left ? -7 : 7,
    arms: sided(left ? 'L' : 'R', pumpAhead, pumpBack),
  })
  return step(beat, pose(stand, { bend: [2, 0], arms: passing }), lift)
}

const seatedMarch: Move = {
  id: 'seated-march',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand(beats, pump),
}

const ribs: Arm = { to: [0.1, -0.4, 0.14], elbow: 14, hand: 'fist' }
const loaded: Arm = { to: [0.06, -0.3, 0.32], elbow: 18, hand: 'fist' }
const jab: Arm = { to: [-0.1, -0.07, 0.87], elbow: 28, hand: 'fist' }
const lifted: Arm = { to: [0.1, 0.87, 0.14], elbow: 50, hand: 'fist' }
const readyUp: Arm = { to: [0.16, 0.17, 0.32], elbow: 24, hand: 'fist' }

function punch(beat: number): Key[] {
  // The fist opposite to the landing foot punches.
  const fist: Side = beat % 2 === 0 ? 'R' : 'L'
  const x = fist === 'R' ? 1 : -1
  const up = beat >= 4
  const nextUp = beat >= 3
  const land = pose(stand, {
    bend: [up ? -3 : 3, up ? 5 * x : 0],
    twist: up ? 4 * x : 13 * x,
    arms: sided(fist, up ? lifted : jab, ribs),
  })
  const between = nextUp ? readyUp : loaded
  return step(beat, land, pose(stand, { arms: { L: between, R: between } }))
}

const punchMarch: Move = {
  id: 'punch-march',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand(beats, punch),
}

const straight = pose(holding, {
  shift: [0.05, 0],
  bend: [-3, 0],
  legs: { L: ahead(0.55, -55) },
})

const legExtend: Move = {
  id: 'leg-extend',
  beats: 8,
  cycles: 6,
  alternate: true,
  keys: [
    { at: 0, pose: holding, ease: 'settle' },
    { at: 1.5, pose: straight, ease: 'settle' },
    { at: 3, pose: pose(straight, { bend: [-5, 0], legs: { L: ahead(0.6, -64) } }), ease: 'settle' },
    { at: 4, pose: straight, ease: 'settle' },
    { at: 7, pose: holding, ease: 'settle' },
  ],
}

const wideArms = pose(sit, { bend: [-4, 0], arms: both([0.78, -0.52, -0.12], 30) })
const ball = pose(sit, { bend: [8, 0], head: [8, 0, 0], arms: both([-0.2, -0.45, 0.52], 56) })

const chestStretch: Move = {
  id: 'chest-stretch',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(sit, { bend: [1, 0], arms: both([0.46, -0.44, 0.55], 48) }), ease: 'flow' },
    { at: 1.3, pose: wideArms, ease: 'settle' },
    { at: 2.5, pose: pose(wideArms, { bend: [-7, 0], arms: both([0.8, -0.48, -0.17], 30) }), ease: 'settle' },
    { at: 4, pose: pose(wideArms, { bend: [-7, 0], arms: both([0.8, -0.48, -0.17], 30) }), ease: 'settle' },
    { at: 5.4, pose: pose(sit, { bend: [3, 0], arms: both([0.5, -0.42, 0.54], 48) }), ease: 'flow' },
    { at: 7, pose: ball, ease: 'settle' },
  ],
}

function sideReach(start: number, side: Side): Key[] {
  const other: Side = side === 'L' ? 'R' : 'L'
  // Bend away from the reaching arm.
  const x = side === 'L' ? -1 : 1
  const arms = (own: Partial<Arm>, held: Partial<Arm> = {}) => ({ [side]: own, [other]: held })
  const sweep = pose(holding, { bend: [-2, 0], arms: arms({ to: [0.92, 0.06, 0.16], elbow: 58 }) })
  const above = pose(holding, { bend: [-3, 3 * x], arms: arms({ to: [0.26, 0.9, 0.08], elbow: 68 }) })
  const over = pose(holding, {
    bend: [0, 22 * x],
    head: [0, 5 * x, 0],
    arms: arms({ to: [-0.24, 0.88, 0.07], elbow: 84 }, { to: [0.158, -0.847, 0.14], elbow: 49 }),
  })
  return [
    { at: start, pose: pose(holding, { arms: arms({ to: [0.42, -0.84, 0.12], elbow: 44 }) }), ease: 'flow' },
    { at: start + 1.1, pose: sweep, ease: 'flow' },
    { at: start + 2.3, pose: above, ease: 'flow' },
    { at: start + 4.5, pose: over, ease: 'settle' },
    { at: start + 5.2, pose: over, ease: 'settle' },
    { at: start + 6.3, pose: pose(sweep, { bend: [1, 4 * x] }), ease: 'flow' },
    { at: start + 7.3, pose: holding, ease: 'settle' },
  ]
}

const sideReaching: Move = {
  id: 'side-reach',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: [...sideReach(0, 'L'), ...sideReach(8, 'R')],
}

// The left forearm crosses above the right one, each hand on the front of the opposite shoulder.
const hug = pose(sit, {
  arms: {
    L: { to: [-0.565, 0.06, 0.235], elbow: 72 },
    R: { to: [-0.575, -0.05, 0.235], elbow: 56 },
  },
})

const hugTurn: Move = {
  id: 'hug-turn',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: expand([1, -1] as const, (sign, half): Key[] => {
    const start = half * 8
    const turned = pose(hug, { bend: [-2, 0], twist: 28 * sign, head: [0, 0, 4 * sign] })
    return [
      { at: start, pose: hug, ease: 'settle' },
      { at: start + 2.5, pose: turned, ease: 'settle' },
      { at: start + 4, pose: pose(turned, { bend: [-4, 0] }), ease: 'settle' },
      { at: start + 5, pose: turned, ease: 'settle' },
      { at: start + 7, pose: hug, ease: 'settle' },
    ]
  }),
}

// The knees rise with the heels and carry the hands up.
const heelsUp = pose(sit, {
  bend: [-3, 0],
  arms: both([-0.12, -0.52, 0.43], 50),
  legs: { L: { pitch: 75 }, R: { pitch: 75 } },
})
const toesUp = pose(sit, {
  bend: [2, 0],
  arms: both([-0.12, -0.545, 0.43], 49),
  legs: { L: { pitch: -50 }, R: { pitch: -50 } },
})

const heelRaise: Move = {
  id: 'heel-raise',
  beats: 4,
  cycles: 8,
  alternate: false,
  keys: [
    { at: 0, pose: heelsUp, ease: 'settle' },
    { at: 0.3, pose: heelsUp, ease: 'settle' },
    { at: 1, pose: sit, ease: 'settle' },
    { at: 2, pose: toesUp, ease: 'settle' },
    { at: 2.3, pose: toesUp, ease: 'settle' },
    { at: 3, pose: sit, ease: 'settle' },
  ],
}

const settling: Move = {
  id: 'settle',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: pose(sit, { bend: [0, 0], arms: both([-0.02, -0.52, 0.52], 48) }), ease: 'flow' },
    { at: 3, pose: pose(sit, { bend: [-4, 0], arms: both([0.02, -0.08, 0.72], 44) }), ease: 'settle' },
    { at: 4, pose: pose(sit, { bend: [-1, 0], arms: both([0.02, -0.1, 0.72], 44) }), ease: 'settle' },
    {
      at: 7,
      pose: pose(sit, { bend: [5, 0], head: [5, 0, 0], arms: both([-0.12, -0.55, 0.43], 48) }),
      ease: 'settle',
    },
  ],
}

export const chair: Routine = {
  id: 'chair',
  bpm: 88,
  posture: 'chair',
  prop: 'none',
  moves: [
    sitTall,
    ankleFlex,
    seatedMarch,
    punchMarch,
    legExtend,
    chestStretch,
    sideReaching,
    hugTurn,
    heelRaise,
    settling,
  ],
}
