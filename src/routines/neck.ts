import { pose, stand } from '../core/pose.ts'
import type { Arm, Key, Move, Pose, Reach, Routine } from '../core/types.ts'
import { palmAt } from './touch.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

function same(arm: Partial<Arm>) {
  return { L: arm, R: arm }
}

const inward: Reach = [-1, 0, 0]

const planted = { to: [0.075, 0] as const, turn: 9 }
const base = pose(stand, { rise: -0.008, legs: { L: planted, R: planted } })

// Fingertips rest on the shoulders while the elbows draw a wide circle beside the trunk:
// ahead, up, back, down. The shoulders rise with the elbows and sink with them.
const circle = [
  { to: [-0.08, 0.14, 0.06], elbow: 20, shrug: 0.008, round: 5 },
  { to: [-0.04, 0.14, 0.1], elbow: 110, shrug: 0.032, round: 2 },
  { to: [0.02, 0.07, 0.11], elbow: 158, shrug: 0.05, round: -1 },
  { to: [0.08, 0.03, 0.07], elbow: 132, shrug: 0.035, round: -5 },
  { to: [0.11, 0.02, 0.04], elbow: 88, shrug: 0.01, round: -8 },
  { to: [0.09, 0.02, 0.04], elbow: 40, shrug: -0.008, round: -5 },
  { to: [0.03, 0.05, 0.07], elbow: 12, shrug: -0.014, round: -1 },
  { to: [-0.04, 0.1, 0.07], elbow: 12, shrug: -0.004, round: 3 },
] as const

const shoulderRoll: Move = {
  id: 'shoulder-roll',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: expand([0, 4], (start) =>
    circle.map(
      ({ to, elbow, shrug, round }, i): Key => ({
        at: start + i / 2,
        ease: 'flow',
        pose: pose(base, {
          round,
          arms: same({ to, elbow, shrug, point: [-0.15, -0.45, -0.88], palm: [0, -0.9, -0.4] }),
        }),
      }),
    ),
  ),
}

/** Arms hang, palms to the thighs. Only the shoulders carry them up and down. */
function hanging(shrug: number) {
  return same({ to: [0.2, -0.955, 0.07], elbow: 14, shrug, point: [0, -1, 0.06], palm: inward })
}

const level = pose(base, { arms: hanging(0) })
const shrugged = pose(base, { arms: hanging(0.065) })
const heavy = pose(base, { rise: -0.014, arms: hanging(-0.014) })

const shrugDrop: Move = {
  id: 'shrug-drop',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: level, ease: 'settle' },
    { at: 1.6, pose: shrugged, ease: 'settle' },
    { at: 4, pose: shrugged, ease: 'settle' },
    // Let go rather than lowered, with the breath out.
    { at: 4.8, pose: heavy, ease: 'settle' },
    { at: 6, pose: heavy, ease: 'settle' },
    { at: 7.4, pose: level, ease: 'settle' },
  ],
}

// One hand lies in the other behind the waist. It opens the chest and keeps the shoulders where they are.
const handsBehind = pose(base, {
  arms: {
    L: { ...palmAt([0, -0.47, -0.19], [-0.92, -0.38, 0], [0, 0.1, 1]), elbow: 10 },
    R: { ...palmAt([0, -0.47, -0.23], [-0.92, -0.38, 0], [0, 0.1, 1]), elbow: 10 },
  },
})

/** Out in two beats and a quarter, held for three, back in two, and a rest in the middle. Only the head moves. */
function eachSide(head: (sign: 1 | -1) => Pose['head']): Key[] {
  return expand([1, -1] as const, (sign, half) => {
    const start = half * 8
    const there = pose(handsBehind, { head: head(sign) })
    return [
      { at: start, pose: handsBehind, ease: 'settle' },
      { at: start + 2.25, pose: there, ease: 'settle' },
      { at: start + 5.25, pose: there, ease: 'settle' },
      { at: start + 7.25, pose: handsBehind, ease: 'settle' },
    ]
  })
}

const headTurn: Move = {
  id: 'head-turn',
  beats: 16,
  cycles: 3,
  alternate: false,
  near: true,
  keys: eachSide((sign) => [0, 0, 50 * sign]),
}

const earShoulder: Move = {
  id: 'ear-shoulder',
  beats: 16,
  cycles: 3,
  alternate: false,
  near: true,
  keys: eachSide((sign) => [0, 30 * sign, 0]),
}

// The skeleton has no gliding neck, so the chin draws back by the upper spine leaning 3° with the face level.
const chinBack = pose(level, { bend: [-3, 0], head: [3, 0, 0] })
const nodded = pose(level, { bend: [-2, 0], head: [28, 0, 0] })

const chinNod: Move = {
  id: 'chin-nod',
  // From the side the chin shows its way back, and the nod its depth.
  view: 38,
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: level, ease: 'settle' },
    { at: 1.2, pose: chinBack, ease: 'settle' },
    { at: 1.6, pose: chinBack, ease: 'settle' },
    { at: 3.2, pose: nodded, ease: 'settle' },
    { at: 5.2, pose: nodded, ease: 'settle' },
    { at: 7, pose: level, ease: 'settle' },
  ],
}

// Fingers laced on the back of the head just above the neck, wrists beside it, elbows wide.
function lacedBehind(elbow: number) {
  return same({ to: [-0.083, 0.235, -0.07], elbow, point: [-0.86, 0, -0.5], palm: [-0.5, 0, 0.86] })
}

const resting = pose(base, { round: 3, head: [5, 0, 0], arms: lacedBehind(62) })
const elbowsOpen = pose(base, { round: -3, head: [2, 0, 0], arms: lacedBehind(112) })
// Head and hands push with equal strength, so nothing travels. The elbows brace a little further back.
const pressing = pose(base, { round: -5, arms: lacedBehind(130) })

const headPress: Move = {
  id: 'head-press',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: resting, ease: 'settle' },
    { at: 1.7, pose: elbowsOpen, ease: 'settle' },
    { at: 2.4, pose: pressing, ease: 'settle' },
    { at: 4.9, pose: pressing, ease: 'settle' },
    { at: 7, pose: resting, ease: 'settle' },
  ],
}

const rounded = pose(base, {
  rise: -0.014,
  round: 13,
  head: [8, 0, 0],
  arms: same({ ...palmAt([0.07, -0.3, 0.34], [-0.85, -0.2, 0.5], [-0.25, 0, -1]), elbow: 52 }),
})
const opening = pose(base, {
  rise: -0.006,
  head: [2, 0, 0],
  arms: same({ to: [0.5, -0.42, 0.55], elbow: 40, point: [0.35, -0.2, 0.9], palm: [-0.8, 0.5, 0.2] }),
})
const opened = pose(base, {
  round: -9,
  arms: same({
    to: [0.86, -0.36, -0.13],
    elbow: 28,
    shrug: -0.008,
    point: [0.93, -0.33, -0.1],
    palm: [0, 0.15, 1],
  }),
})
const widest = pose(opened, { round: -12, arms: same({ to: [0.87, -0.34, -0.17] }) })

const openChest: Move = {
  id: 'open-chest',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: opening, ease: 'flow' },
    { at: 2, pose: opened, ease: 'settle' },
    { at: 3, pose: widest, ease: 'settle' },
    { at: 4.6, pose: widest, ease: 'settle' },
    { at: 5.8, pose: opening, ease: 'flow' },
    { at: 7, pose: rounded, ease: 'settle' },
  ],
}

// Upper arms level, forearms upright, palms ahead; then the elbows slide down and back into a W.
const upright = { point: [0, 1, 0.02], palm: [0, 0, 1] } as const
const goal = pose(base, { arms: same({ to: [0.5, 0.5, 0.05], elbow: 4, ...upright }) })
const squeezed = pose(base, {
  round: -9,
  arms: same({ to: [0.44, 0.06, -0.08], elbow: 6, shrug: -0.012, ...upright }),
})

const elbowBack: Move = {
  id: 'elbow-back',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: goal, ease: 'settle' },
    { at: 1, pose: goal, ease: 'settle' },
    { at: 3, pose: squeezed, ease: 'settle' },
    { at: 5, pose: squeezed, ease: 'settle' },
    { at: 7.4, pose: goal, ease: 'settle' },
  ],
}

const floating = pose(base, {
  round: -5,
  arms: same({
    to: [0.7, -0.6, 0.2],
    elbow: 44,
    shrug: 0.015,
    point: [0.7, -0.35, 0.25],
    palm: [0, -0.8, 0.4],
  }),
})
const sunk = pose(heavy, { round: 3, head: [3, 0, 0] })

const letGo: Move = {
  id: 'let-go',
  beats: 8,
  cycles: 2,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: level, ease: 'settle' },
    { at: 3.4, pose: floating, ease: 'settle' },
    { at: 4, pose: floating, ease: 'settle' },
    { at: 7, pose: sunk, ease: 'settle' },
  ],
}

export const neck: Routine = {
  id: 'neck',
  stop: 'neck',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [shoulderRoll, shrugDrop, headTurn, earShoulder, chinNod, headPress, openChest, elbowBack, letGo],
}
