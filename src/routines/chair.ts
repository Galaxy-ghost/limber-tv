import { pose, stand } from '../core/pose.ts'
import type { Arm, Key, Leg, Move, Pose, Reach, Routine, Side } from '../core/types.ts'
import { palmAt } from './touch.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

function same(arm: Partial<Arm>) {
  return { L: arm, R: arm }
}

const inward: Reach = [-1, 0, 0]
const ahead: Reach = [0, 0, 1]

// seat.ts bends every routine to the stool, this one included: a foot written at front 1
// straightens the knee, up 0.5 becomes 0.27 m, pitch keeps 40 %.
// The numbers below are the inputs that give the seated pose named beside them.

/** Palms on the thighs, raised by as much as the knees are. */
function onThighs(raised: number) {
  return same({ ...palmAt([0.135, -0.375 + raised, 0.29], [-0.1, -0.08, 1], [0, -1, 0]), elbow: 42 })
}

// The hands hold the sides of the seat to steady the trunk, not to push it up.
const onSeat: Partial<Arm> = { to: [0.13, -0.8, 0.1], elbow: 30, point: [-0.05, -1, 0.15], palm: inward }
const sit = pose(stand, { arms: onThighs(0) })
const holding = pose(stand, { arms: same(onSeat) })

const beats = [0, 1, 2, 3, 4, 5, 6, 7] as const

// The palms lead up: turned up on the way out, toward each other at the top, down on the way back.
const tall = pose(sit, {
  round: -7,
  arms: same({
    to: [0.42, 0.86, 0.12],
    elbow: 40,
    shrug: 0.018,
    point: [0.25, 0.95, 0.1],
    palm: [-0.9, 0, 0.3],
  }),
})
const outAndUp = pose(sit, {
  round: -4,
  arms: same({ to: [0.94, -0.08, 0.2], elbow: 32, point: [0.95, 0.05, 0.25], palm: [0, 0.9, 0.4] }),
})
const outAndDown = pose(sit, {
  round: -2,
  arms: same({ to: [0.94, -0.12, 0.22], elbow: 36, point: [0.93, 0.25, 0.25], palm: [0.2, -0.9, 0.3] }),
})

const sitTall: Move = {
  id: 'sit-tall',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: sit, ease: 'settle' },
    { at: 1.8, pose: outAndUp, ease: 'flow' },
    { at: 3.4, pose: tall, ease: 'settle' },
    { at: 4, pose: tall, ease: 'settle' },
    { at: 5.6, pose: outAndDown, ease: 'flow' },
    { at: 7.4, pose: sit, ease: 'settle' },
  ],
}

/** The left foot ahead of the chair, as far as the seated leg goes, with the ankle at this pitch. */
function legAhead(up: number, pitch: number): Partial<Leg> {
  return { to: [0.04, 1], up, pitch }
}

const extended = pose(holding, { shift: [0.03, 0], legs: { L: legAhead(0.2, 0) } })
const pointed = pose(extended, { legs: { L: legAhead(0.2, 60) } })
const flexed = pose(extended, { legs: { L: legAhead(0.2, -64) } })

const ankleFlex: Move = {
  id: 'ankle-flex',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 36,
  keys: [
    { at: 0, pose: holding, ease: 'settle' },
    { at: 1.2, pose: extended, ease: 'settle' },
    // Every point and every flex is held for a moment at its end.
    { at: 2, pose: pointed, ease: 'settle' },
    { at: 2.3, pose: pointed, ease: 'settle' },
    { at: 3, pose: flexed, ease: 'settle' },
    { at: 3.3, pose: flexed, ease: 'settle' },
    { at: 4, pose: pointed, ease: 'settle' },
    { at: 4.3, pose: pointed, ease: 'settle' },
    { at: 5, pose: flexed, ease: 'settle' },
    { at: 5.4, pose: flexed, ease: 'settle' },
    { at: 7.2, pose: holding, ease: 'settle' },
  ],
}

// Elbows bent like a walker's, thumbs up, swinging from the shoulder.
const pumpAhead: Arm = { to: [0.06, -0.26, 0.56], elbow: 16, hand: 'fist', palm: inward }
const pumpBack: Arm = { to: [0.12, -0.7, -0.06], elbow: 18, hand: 'fist', palm: inward }

function sided(side: Side, own: Arm, other: Arm) {
  return side === 'L' ? { L: own, R: other } : { L: other, R: own }
}

/** One seated step: this foot lands on the beat, then the other knee lifts, the left one first. */
function step(beat: number, land: Pose, lift: Pose): Key[] {
  const lands: Side = beat % 2 === 0 ? 'R' : 'L'
  const lifts: Side = lands === 'L' ? 'R' : 'L'
  const x = lands === 'L' ? -1 : 1
  const knee: Partial<Leg> = { up: 0.5, to: [0.04, 0.05], pitch: 20 }
  return [
    { at: beat, pose: land, ease: 'settle' },
    { at: beat + 0.5, ease: 'flow', pose: pose(lift, { shift: [0.05 * x, 0], legs: { [lifts]: knee } }) },
  ]
}

function pump(beat: number): Key[] {
  const left = beat % 2 === 1
  const passing = same({ to: [0.08, -0.58, 0.26], elbow: 16, hand: 'fist', palm: inward })
  // After L lands the R knee lifts, and the opposite arm, L, swings ahead with it.
  const lift = pose(stand, {
    twist: left ? -5 : 5,
    arms: sided(left ? 'L' : 'R', pumpAhead, pumpBack),
  })
  return step(beat, pose(stand, { arms: passing }), lift)
}

const seatedMarch: Move = {
  id: 'seated-march',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand(beats, pump),
}

// The fist turns over on its way: palm up at the ribs, palm down where the arm is long.
const ribs: Arm = { to: [0.1, -0.42, 0.14], elbow: 12, hand: 'fist', palm: [0, 1, 0.2] }
const loaded: Arm = { to: [0.05, -0.32, 0.36], elbow: 16, hand: 'fist', palm: inward }
const jab: Arm = { to: [-0.12, -0.06, 0.88], elbow: 26, hand: 'fist', palm: [0, -1, 0] }
const raised: Arm = { to: [0.08, 0.88, 0.14], elbow: 46, hand: 'fist', palm: [0, 0, 1] }
const readyUp: Arm = { to: [0.14, 0.12, 0.34], elbow: 20, hand: 'fist', palm: inward }

function punch(beat: number): Key[] {
  // The fist opposite to the landing foot punches.
  const fist: Side = beat % 2 === 0 ? 'L' : 'R'
  const x = fist === 'R' ? 1 : -1
  const up = beat >= 4
  // The guard stays high from the first upward punch until the last fist is down again.
  const guard = beat >= 3 ? readyUp : loaded
  const land = pose(stand, {
    twist: up ? 3 * x : 11 * x,
    arms: sided(fist, up ? raised : jab, up ? readyUp : ribs),
  })
  return step(beat, land, pose(stand, { arms: { L: guard, R: guard } }))
}

const punchMarch: Move = {
  id: 'punch-march',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand(beats, punch),
}

// The knee goes straight with the toes drawn up, and the trunk stays where it was.
const straight = pose(holding, { shift: [0.03, 0], legs: { L: legAhead(0.6, -64) } })

const legExtend: Move = {
  id: 'leg-extend',
  beats: 8,
  cycles: 6,
  alternate: true,
  view: 36,
  keys: [
    { at: 0, pose: holding, ease: 'settle' },
    { at: 1.8, pose: straight, ease: 'settle' },
    { at: 5, pose: straight, ease: 'settle' },
    { at: 7.6, pose: holding, ease: 'settle' },
  ],
}

// Arms low to the sides, palms ahead, shoulders back and down. Then the chest goes forward and up.
const wideArms = pose(sit, {
  round: -3,
  arms: same({ to: [0.8, -0.5, -0.06], elbow: 26, shrug: -0.01, point: [0.85, -0.5, 0], palm: ahead }),
})
const stretched = pose(wideArms, { round: -13, arms: same({ to: [0.81, -0.46, -0.16], shrug: -0.012 }) })
const passingOut = pose(sit, {
  round: 1,
  arms: same({ to: [0.48, -0.42, 0.56], elbow: 44, point: [0.35, -0.2, 0.9], palm: [-0.8, 0.5, 0.2] }),
})
const ball = pose(sit, {
  round: 12,
  head: [6, 0, 0],
  arms: same({ ...palmAt([0.07, -0.27, 0.35], [-0.85, -0.15, 0.5], [-0.25, 0, -1]), elbow: 54 }),
})

const chestStretch: Move = {
  id: 'chest-stretch',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: passingOut, ease: 'flow' },
    { at: 1.3, pose: wideArms, ease: 'settle' },
    { at: 2.4, pose: stretched, ease: 'settle' },
    { at: 4.6, pose: stretched, ease: 'settle' },
    { at: 5.8, pose: passingOut, ease: 'flow' },
    { at: 7, pose: ball, ease: 'settle' },
  ],
}

function sideReach(start: number, side: Side): Key[] {
  const other: Side = side === 'L' ? 'R' : 'L'
  // Bend away from the reaching arm.
  const x = side === 'L' ? -1 : 1
  const arms = (own: Partial<Arm>, held: Partial<Arm> = {}) => ({ [side]: own, [other]: held })
  const low = pose(holding, {
    arms: arms({ to: [0.46, -0.84, 0.12], elbow: 40, point: [0.4, -0.9, 0.1], palm: [-0.7, -0.3, 0.6] }),
  })
  const sweep = pose(holding, {
    arms: arms({ to: [0.93, 0.02, 0.18], elbow: 50, point: [0.97, 0.05, 0.15], palm: [0, 0.8, 0.6] }),
  })
  const above = pose(holding, {
    round: -3,
    bend: [0, 3 * x],
    arms: arms({ to: [0.24, 0.9, 0.1], elbow: 74, point: [-0.1, 0.97, 0], palm: [-0.95, -0.1, 0.2] }),
  })
  // The trunk goes straight sideways, both hips stay on the seat, and the palm looks down on the head.
  const over = pose(holding, {
    round: -3,
    bend: [0, 26 * x],
    head: [0, 4 * x, 0],
    arms: arms(
      { to: [-0.24, 0.89, 0.08], elbow: 88, point: [-0.88, 0.45, 0], palm: [-0.45, -0.88, 0] },
      { to: [0.17, -0.74, 0.12], elbow: 52 },
    ),
  })
  return [
    { at: start, pose: low, ease: 'flow' },
    { at: start + 1.1, pose: sweep, ease: 'flow' },
    { at: start + 2.3, pose: above, ease: 'flow' },
    { at: start + 3.6, pose: over, ease: 'settle' },
    { at: start + 5.3, pose: over, ease: 'settle' },
    { at: start + 6.5, pose: pose(sweep, { bend: [0, 4 * x] }), ease: 'flow' },
    { at: start + 7.5, pose: holding, ease: 'settle' },
  ]
}

const sideReaching: Move = {
  id: 'side-reach',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: [...sideReach(0, 'L'), ...sideReach(8, 'R')],
}

// Each palm lies on the front of the opposite shoulder, the left forearm crossing over the right.
const hug = pose(sit, {
  arms: {
    L: { ...palmAt([-0.135, -0.025, 0.125], [-0.62, 0.15, -0.77], [-0.15, -0.2, -0.97]), elbow: 36 },
    R: { ...palmAt([-0.135, -0.03, 0.105], [-0.65, 0.12, -0.75], [-0.15, -0.2, -0.97]), elbow: 24 },
  },
})

const hugTurn: Move = {
  id: 'hug-turn',
  beats: 16,
  cycles: 3,
  alternate: false,
  keys: expand([1, -1] as const, (sign, half): Key[] => {
    const start = half * 8
    const turned = pose(hug, { twist: 28 * sign, head: [0, 0, 5 * sign] })
    return [
      { at: start, pose: hug, ease: 'settle' },
      { at: start + 2.5, pose: turned, ease: 'settle' },
      { at: start + 5, pose: turned, ease: 'settle' },
      { at: start + 7.4, pose: hug, ease: 'settle' },
    ]
  }),
}

// The knees rise with the heels and carry the hands up.
const heelsUp = pose(sit, { arms: onThighs(0.045), legs: { L: { pitch: 82 }, R: { pitch: 82 } } })
const toesUp = pose(sit, { arms: onThighs(0.01), legs: { L: { pitch: -55 }, R: { pitch: -55 } } })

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

const floated = pose(sit, {
  round: -5,
  arms: same({ to: [0.02, -0.12, 0.7], elbow: 44, shrug: 0.015, point: [-0.1, 0.1, 1], palm: [-0.1, 1, 0] }),
})
const turnedDown = pose(floated, { round: -3, arms: same({ palm: [0, -1, 0.15], shrug: 0 }) })
const settled = pose(sit, { round: 3, head: [4, 0, 0], arms: same({ shrug: -0.012 }) })

const settling: Move = {
  id: 'settle',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: sit, ease: 'settle' },
    { at: 3.2, pose: floated, ease: 'settle' },
    { at: 4.2, pose: turnedDown, ease: 'settle' },
    { at: 7.2, pose: settled, ease: 'settle' },
  ],
}

export const chair: Routine = {
  id: 'chair',
  stop: 'chair',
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
