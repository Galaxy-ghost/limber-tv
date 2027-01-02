import { pose, stand } from '../core/pose.ts'
import { sampleMove } from '../core/sample.ts'
import type { Arm, Key, Move, Pose, Reach, Routine, Side } from '../core/types.ts'

// Fan in R, kerchief in L. A held flower is drawn by the wrist, so every arm here says
// where the fingers point and where the palm faces.
type Path = readonly (readonly [at: number, arm: Arm])[]

function arm(to: Reach, elbow: number, point: Reach, palm: Reach): Arm {
  return { to, elbow, hand: 'open', point: unit(point), palm: unit(palm) }
}
function unit([x, y, z]: Reach): Reach {
  const l = Math.hypot(x, y, z)
  return [x / l, y / l, z / l]
}
/** Array.flat is missing on the oldest TVs. */
function joined<T>(lists: readonly (readonly T[])[]): T[] {
  return ([] as T[]).concat(...lists)
}
function later(path: Path, beats: number): Path {
  return path.map(([at, a]) => [at + beats, a])
}
function raised(path: Path, up: number): Path {
  return path.map(([at, a]) => {
    const weight = Math.max(0, Math.min(1, (a.to[1] + 0.8) / 0.6))
    return [at, { ...a, to: [a.to[0], a.to[1] + up * weight, a.to[2]] }]
  })
}

const grid = 1 / 8
/** Feet and trunk keep one clock, each hand its own: the wrist arrives after the waist. */
function weave(beats: number, body: readonly Key[], left: Path, right: Path, alternate = false): Key[] {
  function sampler(keys: readonly Key[], alternate: boolean) {
    const sorted = [...keys].sort((a, b) => a.at - b.at)
    const move: Move = { id: 'part', beats, cycles: 1, alternate, keys: sorted }
    return (at: number) => sampleMove(move, at)
  }
  function hand(path: Path) {
    return sampler(
      path.map(([at, a]) => ({
        at: (at + beats) % beats,
        pose: pose(stand, { arms: { L: a } }),
        ease: 'flow',
      })),
      false,
    )
  }
  const trunk = sampler(body, alternate),
    l = hand(left),
    r = hand(right)
  return Array.from({ length: beats / grid }, (_, i) => {
    const at = i * grid
    return { at, pose: { ...trunk(at), arms: { L: l(at).arms.L, R: r(at).arms.L } }, ease: 'flow' }
  })
}

const lively = pose(stand, { rise: -0.012, bend: [3, 0], legs: { L: { turn: 10 }, R: { turn: 10 } } })
const other = { L: 'R', R: 'L' } as const

interface Step {
  side: Side
  /** Metres from the point under the hip, as in Leg.to. */
  to: readonly [out: number, front: number]
  /** Trunk and head once the weight is over this foot. */
  body: Parameters<typeof pose>[1]
  /** How far the foot shoots ahead of its landing spot. */
  kick?: number
  lift?: number
}
const give = 0.02

/**
 * 出脚快、收脚慢: the free foot shoots out on the last quarter and lands on the beat, both knees
 * give, the weight follows slowly, and the pose holds until the standing knee springs up.
 */
function walk(steps: readonly Step[]): Key[] {
  const last: Record<Side, Step['to']> = { L: lively.legs.L.to, R: lively.legs.R.to }
  for (const s of steps) last[s.side] = s.to
  const settled = steps.map((s) => {
    last[s.side] = s.to
    return pose(pose(lively, s.body), { legs: { L: { to: last.L }, R: { to: last.R } } })
  })
  const strides = steps.map((s, i): Key[] => {
    const before = settled[(i || steps.length) - 1] ?? lively
    const now = settled[i] ?? lively
    const next = steps[(i + 1) % steps.length] ?? s
    const after = settled[(i + 1) % steps.length] ?? now
    const free = other[s.side]
    const from = now.legs[free].to
    const mid = (a: number, b: number, t: number) => a + (b - a) * t
    const over = (t: number): Pose['shift'] => [
      mid(before.shift[0], now.shift[0], t),
      mid(before.shift[1], now.shift[1], t),
    ]
    // The heel left behind peels at once, so a join always moves the empty foot first.
    const land = pose(now, {
      legs: { [free]: { up: 0.003, pitch: 4 } },
      shift: over(0.45),
      rise: now.rise - give * 0.5,
      yaw: mid(before.yaw, now.yaw, 0.7),
      twist: mid(before.twist, now.twist, 0.35),
      bend: [now.bend[0], mid(before.bend[1], now.bend[1], 0.35)],
      head: [
        mid(before.head[0], now.head[0], 0.3),
        mid(before.head[1], now.head[1], 0.3),
        mid(before.head[2], now.head[2], 0.3),
      ],
    })
    return [
      { at: i, pose: land, ease: 'flow' },
      {
        at: i + 0.25,
        pose: pose(now, {
          shift: over(0.8),
          rise: now.rise - give,
          legs: { [free]: { up: 0.006, pitch: 6 } },
        }),
        ease: 'flow',
      },
      {
        at: i + 0.5,
        pose: pose(now, { rise: now.rise - give * 0.8, legs: { [free]: { up: 0.026, pitch: 9 } } }),
        ease: 'flow',
      },
      {
        at: i + 0.75,
        pose: pose(now, {
          yaw: mid(now.yaw, after.yaw, 0.35),
          legs: {
            [free]: {
              to: [mid(from[0], next.to[0], 0.55), Math.max(from[1], next.to[1]) + (next.kick ?? 0.05)],
              up: next.lift ?? 0.045,
              pitch: -12,
            },
          },
        }),
        ease: 'flow',
      },
    ]
  })
  return joined(strides)
}
function twice(steps: readonly Step[]) {
  return [...steps, ...steps]
}

const home = [0.035, 0] as const

// 小交替花, one hand: out low, up the side, the wrist turns in before the chest, presses down past the belly.
const alternating: Path = [
  [0, arm([0, -0.27, 0.6], 34, [-0.6, 0.5, 0.45], [-0.45, -0.55, -0.6])],
  [0.25, arm([-0.14, -0.4, 0.58], 40, [-0.8, -0.05, 0.6], [0, -1, 0.1])],
  [0.5, arm([-0.06, -0.67, 0.47], 32, [-0.5, -0.5, 0.65], [-0.2, -0.75, -0.6])],
  [0.75, arm([0.2, -0.81, 0.36], 22, [0.1, -0.95, 0.3], [-0.5, -0.2, -0.8])],
  [1, arm([0.48, -0.75, 0.25], 22, [0.5, -0.85, 0.15], [-0.6, -0.4, -0.6])],
  [1.25, arm([0.65, -0.57, 0.29], 26, [0.65, -0.75, 0.1], [-0.6, -0.6, -0.3])],
  [1.5, arm([0.55, -0.38, 0.47], 30, [0.85, -0.1, 0.5], [-0.3, 0.3, 0.9])],
  [1.75, arm([0.28, -0.24, 0.6], 34, [0.4, 0.9, 0.1], [-0.6, 0.3, -0.75])],
]
function repeat(path: Path, period: number, beats: number, offset = 0): Path {
  return joined(Array.from({ length: beats / period }, (_, i) => later(path, i * period + offset)))
}

const onLeft = {
  shift: [-0.075, 0],
  bend: [4, -8],
  yaw: 5,
  twist: 9,
  head: [-1, 9, 6],
} as const satisfies Step['body']
const onRight = {
  shift: [0.075, 0],
  bend: [4, 8],
  yaw: -5,
  twist: -9,
  head: [-1, -9, -6],
} as const satisfies Step['body']
const sway: readonly Step[] = [
  { side: 'L', to: home, body: onLeft, kick: 0.13 },
  { side: 'R', to: home, body: onRight, kick: 0.13 },
]
const walkSway: Move = {
  id: 'walk-sway',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: weave(8, walk(twice(twice(sway))), repeat(alternating, 2, 8, 1), repeat(alternating, 2, 8)),
}

// Both feet cross, L first and R in front of it, then each goes straight home behind.
const square: readonly Step[] = [
  {
    side: 'L',
    to: [-0.15, 0.15],
    body: { shift: [0.015, 0.1], rise: -0.022, bend: [3, 5], yaw: -8, twist: -4, head: [-1, -6, 4] },
  },
  {
    side: 'R',
    to: [-0.17, 0.26],
    kick: -0.03,
    lift: 0.085,
    body: { shift: [-0.025, 0.19], rise: -0.022, bend: [3, -5], yaw: 16, twist: -4, head: [-1, 6, -8] },
  },
  {
    side: 'L',
    to: home,
    kick: -0.08,
    body: { shift: [-0.07, 0.07], rise: -0.036, bend: [4, 4], yaw: 9, twist: 5, head: [-1, -5, -8] },
  },
  {
    side: 'R',
    to: home,
    kick: -0.12,
    body: { shift: [0.06, 0.01], rise: -0.026, bend: [3, -4], yaw: -2, twist: 3, head: [-1, 5, 2] },
  },
]
// Down past the hips between the beats, up on the landing: the hand opposite the stepping foot goes higher.
const tossed: Path = [
  [-0.5, arm([0.28, -0.8, 0.36], 26, [0.2, -0.9, 0.35], [-0.7, -0.1, -0.6])],
  [-0.25, arm([0.5, -0.55, 0.5], 34, [0.75, -0.1, 0.65], [-0.4, 0.2, 0.9])],
  [0, arm([0.42, -0.18, 0.62], 36, [0.55, 0.8, 0.2], [-0.75, 0.4, 0.4])],
  [0.2, arm([0.34, -0.1, 0.62], 40, [-0.25, 0.95, 0.15], [-0.7, -0.35, -0.6])],
  [0.45, arm([0.24, -0.4, 0.58], 36, [-0.7, -0.1, 0.65], [0, -1, 0.1])],
  [0.75, arm([0.38, -0.74, 0.42], 28, [0.5, -0.4, 0.75], [-0.3, -0.85, 0.3])],
  [1.05, arm([0.5, -0.44, 0.56], 36, [0.6, 0.3, 0.7], [-0.5, -0.5, 0.6])],
  [1.25, arm([0.46, -0.46, 0.54], 38, [0.3, 0.1, 0.9], [-0.3, -0.9, 0.1])],
]
const crossStep: Move = {
  id: 'cross-step',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: weave(8, walk(twice(square)), repeat(tossed, 2, 8, 1), repeat(tossed, 2, 8)),
}

// 单臂花 on the wheel of 大交替花: out and up the side, over the head, down past the chest, never across the face. The other hand waits on the hip.
const hip = arm([0.2, -0.62, 0.06], 80, [-0.5, -0.75, 0.4], [-0.3, 0.1, -0.95])
const wheel: Path = [
  [-0.5, arm([0.4, -0.78, 0.26], 28, [0.45, -0.85, 0.2], [-0.5, -0.4, -0.7])],
  [0, arm([0.78, -0.3, 0.32], 28, [0.85, -0.35, 0.35], [-0.3, -0.1, 0.95])],
  [0.5, arm([0.74, 0.42, 0.28], 40, [0.7, 0.65, 0.25], [-0.45, 0.2, 0.85])],
  [1, arm([0.34, 0.87, 0.2], 52, [0.25, 0.95, 0.15], [-0.6, 0, 0.8])],
  [1.375, arm([0.36, 0.68, 0.32], 50, [-0.45, 0.8, 0.35], [-0.7, -0.55, 0.3])],
  [1.75, arm([0.22, 0.16, 0.6], 42, [-0.8, 0.05, 0.6], [-0.2, -0.95, 0.1])],
  [2.25, arm([-0.14, -0.22, 0.64], 48, [-0.75, -0.2, 0.6], [0, -1, 0.1])],
  [2.75, arm([-0.2, -0.46, 0.54], 48, [-0.7, -0.4, 0.55], [-0.2, -0.85, -0.45])],
  [3.25, arm([-0.02, -0.64, 0.38], 58, [-0.6, -0.6, 0.45], [-0.3, -0.5, -0.8])],
  [3.75, hip],
  [6.75, hip],
]
const fanned = square.map((s, i): Step => {
  const gaze = [
    [-3, -4, -18],
    [-8, -7, -24],
    [-2, -3, -12],
    [2, 4, 0],
  ] as const
  const lean = [3, 5, -1, -4] as const
  return { ...s, body: { ...s.body, bend: [2, lean[i] ?? 0], twist: [-6, -10, 2, 6][i], head: gaze[i] } }
})
const kerchiefed = square.map((s, i): Step => {
  const gaze = [
    [-3, 4, 18],
    [-8, 7, 24],
    [-2, 3, 12],
    [2, -4, 0],
  ] as const
  const lean = [-3, -5, 1, 4] as const
  return { ...s, body: { ...s.body, bend: [2, lean[i] ?? 0], twist: [6, 6, -2, -6][i], head: gaze[i] } }
})
const crossFan: Move = {
  id: 'cross-fan',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: weave(8, walk([...fanned, ...kerchiefed]), later(wheel, 4), wheel),
}

const threeOne: Move = {
  id: 'three-one',
  beats: 8,
  cycles: 6,
  alternate: false,
  view: 28,
  keys: weave(
    8,
    walk([
      { side: 'L', to: [0.035, 0.12], kick: 0.02, body: { ...onLeft, shift: [-0.06, 0.09], bend: [2, -5] } },
      { side: 'R', to: [0.035, 0.24], kick: 0.01, body: { ...onRight, shift: [0.06, 0.2], bend: [2, 5] } },
      { side: 'L', to: [0.035, 0.36], kick: 0.01, body: { ...onLeft, shift: [-0.06, 0.31], bend: [2, -5] } },
      {
        side: 'R',
        to: [0.035, 0.18],
        kick: -0.12,
        body: { shift: [0.05, 0.2], rise: -0.022, bend: [6, 4], yaw: -4, twist: -12, head: [-2, -8, -28] },
      },
      {
        side: 'L',
        to: [0.035, 0.12],
        kick: -0.1,
        body: { ...onLeft, shift: [-0.06, 0.13], head: [-1, 6, -2] },
      },
      { side: 'R', to: [0.035, 0.05], kick: -0.08, body: { ...onRight, shift: [0.06, 0.06], twist: -7 } },
      { side: 'L', to: home, kick: -0.06, body: { ...onLeft, shift: [-0.06, 0.02] } },
      { side: 'R', to: home, kick: 0.02, body: { ...onRight, shift: [0.06, 0] } },
    ]),
    repeat(alternating, 2, 8, 1),
    repeat(alternating, 2, 8),
  ),
}

// 里绕花, both hands, two beats: flung up at once, pressed down slowly, still for a moment at the thighs.
const flower: Path = [
  [0, arm([0, -0.84, 0.4], 26, [-0.1, -0.95, 0.3], [-0.3, -0.2, -0.95])],
  [0.3125, arm([0.12, -0.56, 0.6], 26, [0.5, -0.2, 0.85], [-0.6, 0.7, 0.4])],
  [0.625, arm([0.2, -0.26, 0.6], 30, [0.45, 0.88, -0.1], [-0.6, 0.3, -0.75])],
  [0.875, arm([0.1, -0.22, 0.6], 34, [-0.55, 0.8, 0.2], [-0.5, -0.45, -0.75])],
  [1.125, arm([-0.05, -0.34, 0.6], 38, [-0.8, 0, 0.6], [0, -1, 0.1])],
  [1.4375, arm([-0.07, -0.6, 0.52], 34, [-0.65, -0.35, 0.65], [-0.1, -0.9, -0.3])],
  [1.75, arm([-0.02, -0.82, 0.42], 26, [-0.2, -0.9, 0.35], [-0.3, -0.3, -0.9])],
]
const blossoms: Path = joined([0, 0.1, 0.18, 0.1].map((up, i) => later(raised(flower, up), 2 * i)))
const inPlace: readonly Step[] = [
  {
    side: 'L',
    to: home,
    kick: 0.07,
    body: { ...onLeft, shift: [-0.06, 0], twist: 10, bend: [3, -3], head: [-2, 5, 8] },
  },
  {
    side: 'R',
    to: home,
    kick: 0.07,
    body: { ...onRight, shift: [0.05, 0], yaw: 3, twist: 8, bend: [4, 3], head: [2, 3, 8] },
  },
  {
    side: 'L',
    to: home,
    kick: 0.07,
    body: { ...onLeft, shift: [-0.05, 0], yaw: -3, twist: -8, bend: [3, -3], head: [-2, -5, -8] },
  },
  {
    side: 'R',
    to: home,
    kick: 0.07,
    body: { ...onRight, shift: [0.06, 0], twist: -10, bend: [4, 3], head: [2, -3, -8] },
  },
]
const wristFlower: Move = {
  id: 'wrist-flower',
  beats: 8,
  cycles: 6,
  alternate: false,
  keys: weave(8, walk(twice(inPlace)), blossoms, blossoms),
}

// 蝴蝶花: crossed low, up the diagonal, flower, down; apart low, up the sides, flower, down. Two beats each.
const atThighs = arm([0.06, -0.84, 0.4], 24, [-0.1, -0.95, 0.3], [-0.4, -0.3, -0.85])
const lowCrossed = arm([-0.14, -0.84, 0.4], 26, [-0.3, -0.9, 0.3], [-0.4, -0.3, -0.85])
const parted: Path = [
  [2.375, arm([0.38, -0.8, 0.3], 24, [0.45, -0.85, 0.2], [-0.6, -0.4, -0.7])],
  [2.75, arm([0.82, -0.24, 0.32], 26, [0.85, -0.1, 0.5], [-0.3, -0.2, 0.9])],
  [3, arm([0.8, 0.1, 0.38], 32, [0.5, 0.85, 0.15], [-0.75, 0.4, 0.5])],
  [3.25, arm([0.74, 0.1, 0.42], 38, [-0.5, 0.85, 0.2], [-0.75, -0.55, 0.1])],
  [3.5, arm([0.72, -0.31, 0.44], 38, [0.3, -0.15, 0.95], [-0.1, -1, 0])],
  [3.75, arm([0.4, -0.65, 0.45], 28, [0.45, -0.65, 0.6], [-0.4, -0.8, -0.4])],
]
/** The far hand reaches across on top, the near one goes out beside it. */
const across: Path = [
  [0, atThighs],
  [0.5, arm([-0.42, -0.46, 0.66], 34, [-0.45, -0.3, 0.8], [-0.4, 0.5, 0.75])],
  [0.875, arm([-0.54, -0.06, 0.66], 44, [-0.2, 0.95, 0.1], [-0.3, 0.1, -0.95])],
  [1.125, arm([-0.58, -0.08, 0.6], 50, [-0.85, 0.4, 0.3], [0.1, -0.85, -0.5])],
  [1.5, arm([-0.5, -0.32, 0.58], 46, [-0.75, -0.3, 0.55], [-0.1, -0.95, 0.1])],
  [2, lowCrossed],
]
const under: Path = [
  [0, atThighs],
  [0.5, arm([0.22, -0.52, 0.68], 28, [0.25, -0.3, 0.92], [-0.6, 0.7, 0.2])],
  [0.875, arm([0.34, -0.18, 0.68], 28, [0.2, 0.96, 0.15], [-0.6, 0.1, -0.8])],
  [1.125, arm([0.32, -0.22, 0.66], 34, [-0.6, 0.65, 0.45], [-0.3, -0.7, -0.6])],
  [1.5, arm([0.16, -0.42, 0.6], 34, [-0.6, -0.3, 0.7], [-0.1, -0.95, 0.1])],
  [2, lowCrossed],
]
const crossedLeft: Step['body'] = { shift: [-0.06, 0], bend: [4, -3], yaw: 6, twist: 14, head: [-1, 4, 20] }
const openedLeft: Step['body'] = { shift: [0.06, 0], bend: [1, 3], yaw: 0, twist: 0, head: [-4, -4, -8] }
const pulse = { side: 'R', to: home, kick: 0.05 } as const
const pressed: Step['body'] = { shift: [0.05, 0], bend: [5, 2], yaw: 3, twist: 10, head: [1, 3, 14] }
const half: readonly Step[] = [
  { side: 'L', to: home, kick: 0.09, body: crossedLeft },
  { ...pulse, body: pressed },
  { side: 'L', to: home, kick: 0.09, body: { ...openedLeft, shift: [-0.06, 0], bend: [0, -3] } },
  { ...pulse, body: { ...openedLeft, bend: [3, 2], twist: -6, head: [0, -4, -14] } },
]
const otherHalf: readonly Step[] = [
  {
    side: 'L',
    to: home,
    kick: 0.09,
    body: { shift: [-0.05, 0], bend: [4, 3], yaw: -6, twist: -14, head: [-1, -4, -20] },
  },
  { ...pulse, body: { shift: [0.05, 0], bend: [5, -2], yaw: -3, twist: -10, head: [1, -3, -14] } },
  {
    side: 'L',
    to: home,
    kick: 0.09,
    body: { shift: [-0.06, 0], bend: [0, -3], yaw: 0, twist: 0, head: [-4, 4, 8] },
  },
  { ...pulse, body: { shift: [0.06, 0], bend: [3, 2], yaw: 0, twist: 6, head: [0, 4, 14] } },
]
const butterfly: Move = {
  id: 'butterfly',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: weave(
    8,
    walk([...half, ...otherHalf]),
    [...under.slice(0, -1), [2, lowCrossed], ...parted, ...later([...across, ...parted], 4)],
    [...across.slice(0, -1), [2, lowCrossed], ...parted, ...later([...under, ...parted], 4)],
  ),
}

// 蚌蛤花: up the sides with hanging wrists, shut before the chest, scoop, push up with open palms, open out.
const clam: Path = [
  [0, arm([0.24, -0.9, 0.24], 20, [0.1, -0.95, 0.3], [-0.6, -0.3, -0.7])],
  [0.5, arm([0.66, -0.62, 0.2], 24, [0.45, -0.88, 0.1], [-0.7, -0.45, -0.5])],
  [1, arm([0.92, 0.04, 0.18], 34, [0.65, -0.72, 0.2], [-0.7, -0.65, 0])],
  [1.5, arm([0.62, 0.66, 0.24], 50, [0.55, 0.8, 0.2], [-0.7, 0.35, 0.6])],
  [2, arm([0.42, 0.67, 0.42], 72, [0.46, 0.64, 0.6], [-0.4, -0.9, 0])],
  [2.25, arm([0.36, 0.28, 0.54], 80, [0.85, -0.16, 0.47], [-0.4, -0.9, 0])],
  [2.625, arm([-0.16, 0.01, 0.6], 84, [-0.75, -0.45, 0.45], [-0.2, -0.8, -0.55])],
  [3, arm([-0.18, -0.2, 0.56], 78, [-0.6, -0.75, 0.2], [0.1, -0.4, -0.9])],
  [3.25, arm([-0.16, -0.24, 0.68], 62, [-0.1, -0.35, 0.9], [-0.2, 0.9, 0.35])],
  [3.75, arm([0.32, 0.18, 0.62], 56, [0.8, 0.15, 0.57], [0, 0.75, -0.65])],
  [4.125, arm([0.4, 0.66, 0.48], 56, [0.6, 0.75, 0.1], [0.1, 0.75, 0.6])],
  [4.75, arm([-0.04, 0.93, 0.2], 50, [-0.7, 0.65, 0], [0.4, 0.75, 0.5])],
  [5.5, arm([0.36, 0.84, 0.24], 40, [0.1, 0.98, 0.1], [0.4, 0.1, 0.9])],
  [6.25, arm([0.74, 0.5, 0.26], 32, [0.65, 0.7, 0.2], [0.2, 0.1, 0.95])],
  [7, arm([0.9, -0.08, 0.24], 26, [0.9, 0.3, 0.2], [0, -0.4, 0.9])],
  [7.5, arm([0.7, -0.6, 0.24], 22, [0.75, -0.55, 0.3], [-0.5, -0.8, 0.1])],
]
const planted = { to: [0.14, 0] as const, turn: 14 }
const drawn = { to: [-0.09, 0.03] as const, pitch: 24 }
const between = { up: 0.045, pitch: 8 }
const wide = pose(lively, {
  shift: [-0.02, 0],
  rise: -0.026,
  twist: 0,
  head: [-1, 2, 0],
  legs: { L: planted },
})
const shut = pose(lively, {
  shift: [-0.15, 0],
  rise: -0.034,
  bend: [5, -3],
  yaw: 10,
  twist: 18,
  head: [2, 4, 12],
  legs: { L: planted, R: drawn },
})
const reach = pose(shut, { rise: -0.002, bend: [0, -2], twist: 6, yaw: 2, head: [-8, 2, 4] })
const beside = pose(reach, {
  shift: [-0.09, 0],
  rise: -0.014,
  twist: 0,
  yaw: 0,
  head: [-6, 0, 0],
  legs: { R: { to: [-0.07, 0], pitch: 0 } },
})
const homeward = pose(beside, {
  shift: [0, 0],
  rise: -0.014,
  bend: [0, 3],
  twist: -4,
  head: [-4, -5, -12],
  legs: { L: { pitch: 12 } },
})
const sinking = pose(lively, {
  shift: [-0.08, 0],
  rise: -0.034,
  bend: [4, 3],
  twist: -7,
  head: [0, -5, -18],
  legs: { R: { to: [-0.07, 0], pitch: 10 } },
})
const bigOpen: Move = {
  id: 'big-open',
  beats: 8,
  cycles: 8,
  alternate: true,
  keys: weave(
    8,
    [
      { at: 0, pose: wide, ease: 'flow' },
      {
        at: 0.5,
        pose: pose(wide, { shift: [-0.13, 0], rise: -0.03, legs: { R: { pitch: 12 } } }),
        ease: 'flow',
      },
      {
        at: 0.75,
        pose: pose(wide, { shift: [-0.15, 0], rise: -0.012, legs: { R: { to: [-0.02, 0.05], ...between } } }),
        ease: 'flow',
      },
      {
        at: 1,
        pose: pose(shut, { rise: -0.03, bend: [2, -3], twist: 4, yaw: 0, head: [-3, 2, 4] }),
        ease: 'flow',
      },
      {
        at: 1.75,
        pose: pose(shut, { rise: 0, bend: [1, -3], twist: 9, yaw: 5, head: [-5, 3, 8] }),
        ease: 'flow',
      },
      { at: 2.5, pose: shut, ease: 'flow' },
      { at: 3.125, pose: pose(shut, { rise: -0.036, twist: 20 }), ease: 'flow' },
      { at: 4.25, pose: reach, ease: 'flow' },
      { at: 4.75, pose: reach, ease: 'flow' },
      {
        at: 5,
        pose: pose(beside, { rise: -0.008, legs: { R: { to: [-0.08, 0.02], up: 0.025, pitch: 8 } } }),
        ease: 'flow',
      },
      { at: 5.25, pose: beside, ease: 'flow' },
      { at: 5.875, pose: homeward, ease: 'flow' },
      {
        at: 6.25,
        pose: pose(homeward, { rise: -0.006, legs: { L: { to: [0.08, 0.04], ...between } } }),
        ease: 'flow',
      },
      {
        at: 6.5,
        pose: pose(sinking, { shift: [-0.03, 0], rise: -0.02, legs: { R: { pitch: 0 } } }),
        ease: 'flow',
      },
      { at: 7.125, pose: sinking, ease: 'flow' },
      {
        at: 7.625,
        pose: pose(sinking, {
          rise: -0.014,
          bend: [3, 1],
          twist: -3,
          head: [-1, -3, -8],
          legs: { R: { to: [0.06, 0.05], ...between, pitch: -8 } },
        }),
        ease: 'flow',
      },
    ],
    clam,
    clam,
    true,
  ),
}
const farewell = pose(lively, { bend: [0, 0], rise: 0 })
const gather = arm([-0.14, -0.42, 0.5], 46, [-0.75, -0.3, 0.6], [-0.1, -0.95, 0.1])
const offered = arm([0.6, -0.6, 0.36], 30, [0.6, -0.3, 0.75], [-0.1, 0.85, 0.5])
const resting = arm([0.21, -0.94, 0.12], 14, [0.1, -0.98, 0.1], [-0.9, 0, -0.4])
const farewellArms: Path = [
  [0, resting],
  [0.5, arm([0.5, -0.76, 0.24], 24, [0.35, -0.9, 0.2], [-0.7, -0.4, -0.5])],
  [1, arm([0.82, -0.2, 0.32], 28, [0.8, 0.2, 0.5], [-0.3, 0.1, 0.95])],
  [1.375, arm([0.78, 0.02, 0.38], 36, [0.1, 0.95, 0.2], [-0.8, 0, 0.5])],
  [1.75, arm([0.6, -0.12, 0.5], 42, [-0.7, 0.4, 0.5], [-0.4, -0.9, 0])],
  [2.5, arm([0.1, -0.24, 0.62], 46, [-0.8, 0, 0.55], [0, -1, 0.1])],
  [3, gather],
  [3.5, gather],
  [4.25, arm([0.22, -0.6, 0.52], 36, [0.3, -0.4, 0.85], [-0.3, 0.6, 0.7])],
  [5, offered],
  [5.625, offered],
  [6.375, arm([0.42, -0.8, 0.26], 22, [0.4, -0.85, 0.35], [-0.8, 0.1, 0.5])],
  [7, resting],
  [7.5, resting],
]
const bow = pose(farewell, { rise: -0.02, shift: [0, -0.05], bend: [18, 0], round: 5, head: [6, 0, 0] })
const bowOut: Move = {
  id: 'bow-out',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: weave(
    8,
    [
      { at: 0, pose: farewell, ease: 'settle' },
      {
        at: 1,
        pose: pose(farewell, {
          ...onLeft,
          rise: -0.024,
          twist: 4,
          head: [-3, 5, 12],
          legs: { R: { pitch: 12 } },
        }),
        ease: 'flow',
      },
      { at: 2, pose: pose(lively, { rise: -0.006, head: [-2, 0, 0] }), ease: 'flow' },
      {
        at: 3,
        pose: pose(farewell, {
          ...onRight,
          rise: -0.024,
          twist: -4,
          head: [1, -5, -8],
          legs: { L: { pitch: 12 } },
        }),
        ease: 'flow',
      },
      { at: 3.75, pose: pose(farewell, { rise: -0.004, head: [-2, 0, 0] }), ease: 'flow' },
      { at: 5, pose: bow, ease: 'settle' },
      { at: 5.625, pose: bow, ease: 'settle' },
      { at: 7, pose: farewell, ease: 'settle' },
    ],
    farewellArms,
    farewellArms,
  ),
}

export const yangko: Routine = {
  id: 'yangko',
  bpm: 100,
  posture: 'stand',
  prop: 'fan',
  moves: [walkSway, crossStep, crossFan, threeOne, wristFlower, butterfly, bigOpen, bowOut],
}
