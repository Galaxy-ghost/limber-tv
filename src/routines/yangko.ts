import { blend, mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Key, Move, Pose, Reach, Routine, Side } from '../core/types.ts'

function arm(to: Reach, elbow: number): Arm {
  return { to, elbow, hand: 'open' }
}
function both(to: Reach, elbow: number) {
  return { L: arm(to, elbow), R: arm(to, elbow) }
}

const waist = arm([0.06, -0.63, 0.08], 78)
const lively = pose(stand, { rise: -0.003, bend: [5, 0], legs: { L: { turn: 10 }, R: { turn: 10 } } })

const dip = 0.018
/** Each step drops into the knee on the beat, the arms and pelvis finish just after it, then the next foot floats. */
function walk(steps: readonly Pose[], lift: number): Key[] {
  const keys: Key[] = []
  steps.forEach((now, i) => {
    const before = steps[(i || steps.length) - 1] ?? now
    const next = steps[(i + 1) % steps.length] ?? now
    const free: Side = i % 2 ? 'L' : 'R'
    const from = now.legs[free].to,
      to = next.legs[free].to
    const land = pose(blend(before, now, 0.8), {
      rise: now.rise - dip,
      arms: blend(before, now, 0.7).arms,
      legs: now.legs,
    })
    const settled = pose(now, { rise: now.rise - dip / 2, legs: { [free]: { pitch: 14 } } })
    const float = pose(blend(now, next, 0.18), {
      rise: now.rise + 0.01,
      arms: blend(now, next, 0.32).arms,
      legs: {
        ...now.legs,
        [free]: {
          ...now.legs[free],
          to: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 + 0.025],
          up: lift,
          pitch: 10,
        },
      },
    })
    keys.push(
      { at: i, pose: land, ease: 'flow' },
      { at: i + 0.3, pose: settled, ease: 'flow' },
      { at: i + 0.62, pose: float, ease: 'flow' },
    )
  })
  return keys
}

const swayLeft = pose(lively, {
  shift: [-0.085, 0],
  bend: [5, -6],
  yaw: -4,
  twist: 9,
  head: [0, 6, 12],
  arms: { L: arm([0.76, -0.42, 0.12], 30), R: arm([-0.3, -0.42, 0.5], 48) },
})
const swayRight = mirror(swayLeft)
const walkSway: Move = {
  id: 'walk-sway',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: walk([swayLeft, swayRight, swayLeft, swayRight, swayLeft, swayRight, swayLeft, swayRight], 0.06),
}

const crossed = { to: [-0.15, 0.19] as const }
const ahead = { to: [0.08, 0.19] as const }
const behind = { to: [0.05, -0.05] as const }
const square = [
  pose(swayRight, { shift: [0.045, 0.15], bend: [5, 5], legs: { L: crossed } }),
  pose(swayLeft, { shift: [0.115, 0.16], bend: [5, 5], legs: { L: crossed, R: ahead } }),
  pose(swayRight, { shift: [-0.07, 0.02], rise: -0.014, bend: [5, -5], legs: { L: behind, R: ahead } }),
  pose(swayLeft, { shift: [0.085, -0.01], bend: [5, 5], legs: { L: behind } }),
] as const
const crossStep: Move = {
  id: 'cross-step',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: walk([...square, ...square], 0.05),
}

const chest = arm([-0.16, -0.36, 0.42], 55)
const fanUp = pose(square[1], {
  bend: [2, 4],
  twist: -8,
  head: [-8, -6, -30],
  arms: { L: waist, R: arm([0.3, 0.86, 0.2], 55) },
})
const kerchiefUp = pose(fanUp, {
  bend: [2, -2],
  twist: 8,
  head: [-8, 6, 30],
  arms: { L: arm([0.3, 0.86, 0.2], 55), R: waist },
})
const crossFan: Move = {
  id: 'cross-fan',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: walk(
    [
      pose(square[0], {
        twist: -6,
        head: [4, -4, -16],
        arms: { L: waist, R: arm([0.66, -0.25, 0.34], 35) },
      }),
      fanUp,
      pose(square[2], {
        twist: 6,
        head: [0, 0, -10],
        arms: { L: waist, R: arm([0.1, -0.02, 0.72], 45) },
      }),
      pose(square[3], { twist: 2, head: [3, 0, 0], arms: { L: waist, R: chest } }),
      pose(square[0], {
        twist: 6,
        head: [4, 4, 16],
        arms: { L: arm([0.66, -0.25, 0.34], 35), R: waist },
      }),
      kerchiefUp,
      pose(square[2], {
        twist: -6,
        head: [0, 0, 10],
        arms: { L: arm([0.1, -0.02, 0.72], 45), R: waist },
      }),
      pose(square[3], { twist: -2, head: [3, 0, 0], arms: { L: chest, R: waist } }),
    ],
    0.05,
  ),
}

function spot(base: Pose, z: number, left: number, right: number) {
  return pose(base, {
    shift: [base.shift[0], z],
    legs: { L: { to: [0.035, left] }, R: { to: [0.035, right] } },
  })
}
const threeOne: Move = {
  id: 'three-one',
  beats: 8,
  cycles: 6,
  alternate: false,
  view: 28,
  keys: walk(
    [
      pose(spot(swayLeft, 0.1, 0.12, 0), { bend: [2, -6] }),
      pose(spot(swayRight, 0.22, 0.12, 0.24), { bend: [2, 6] }),
      pose(spot(swayLeft, 0.33, 0.36, 0.24), { bend: [2, -6], head: [0, 0, -8] }),
      pose(spot(swayRight, 0.2, 0.36, 0.18), {
        bend: [8, 0],
        twist: -18,
        head: [0, -5, -40],
        arms: { L: arm([-0.25, -0.38, 0.55], 45), R: arm([0.74, -0.4, 0.04], 30) },
      }),
      pose(spot(swayLeft, 0.13, 0.12, 0.18), { head: [0, 0, -10] }),
      spot(swayRight, 0.06, 0.12, 0.05),
      spot(swayLeft, 0.02, 0, 0.05),
      pose(swayRight, { head: [0, 0, 0] }),
    ],
    0.05,
  ),
}

function wristCircle(up: number, turn: number): Arm {
  return arm([0.24 + 0.14 * Math.cos(turn), up + 0.12 * Math.sin(turn), 0.55], 38 + 16 * Math.cos(turn))
}
const flowerHeights = [-0.45, -0.2, 0.05, 0.27, 0.17, -0.05, -0.28, -0.48]
const flowerSteps = flowerHeights.map((up, i) =>
  pose(i % 2 ? swayRight : swayLeft, {
    twist: i % 2 ? -5 : 5,
    head: [-10 * up, i % 2 ? -5 : 5, 0],
    arms: both([0.24, up, 0.55], 38),
  }),
)
const wristFlower: Move = {
  id: 'wrist-flower',
  beats: 8,
  cycles: 6,
  alternate: false,
  keys: walk(flowerSteps, 0.045).map((key) => {
    const beat = Math.floor(key.at),
      along = key.at - beat
    const from = flowerHeights[beat] ?? 0,
      to = flowerHeights[(beat + 1) % flowerHeights.length] ?? 0
    const circle = wristCircle(from + (to - from) * along, along * 2 * Math.PI)
    return { ...key, pose: pose(key.pose, { arms: { L: circle, R: circle } }) }
  }),
}

const folded = pose(swayLeft, {
  rise: -0.012,
  bend: [7, -4],
  twist: 12,
  head: [6, 4, 8],
  arms: { L: arm([-0.48, -0.16, 0.54], 48), R: arm([-0.47, -0.29, 0.46], 42) },
})
const spread = pose(swayRight, {
  rise: 0,
  bend: [0, 4],
  twist: 0,
  head: [-4, -5, -8],
  arms: both([0.74, 0.12, 0.38], 45),
})
const foldedRight = pose(folded, { twist: -12, head: [6, -4, -8] })
const butterfly: Move = {
  id: 'butterfly',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: walk([folded, spread, foldedRight, spread, folded, spread, foldedRight, spread], 0.045),
}

const rising = both([0.8, 0.4, 0.22], 50)
const climbing = both([0.56, 0.72, 0.24], 58)
const overhead = both([-0.16, 0.93, 0.2], 66)
const opening = both([0.1, 0.92, 0.24], 64)
const flutter = both([0.8, 0.24, 0.24], 58)
const lowOpen = both([0.76, -0.42, 0.16], 24)
const planted = { to: [0.14, 0] as const, turn: 14 }
const joined = { to: [-0.1, 0.02] as const, pitch: 26, turn: 10 }
function bloom(at: number, side: Side): Key[] {
  const other: Side = side === 'L' ? 'R' : 'L'
  const left = side === 'L' ? 1 : -1
  const out = pose(lively, {
    shift: [-0.06 * left, 0],
    rise: -0.03,
    arms: rising,
    legs: { [side]: planted, [other]: joined },
  })
  const step = pose(out, { legs: { [other]: { ...planted, pitch: 0 } } })
  const over = pose(step, {
    shift: [-0.15 * left, 0],
    rise: -0.018,
    arms: climbing,
    legs: { [other]: { pitch: 16 } },
  })
  const top = pose(out, {
    shift: [-0.16 * left, 0],
    rise: 0.004,
    bend: [0, -3 * left],
    head: [-6, 0, 0],
    arms: overhead,
  })
  const fall = pose(top, {
    rise: -0.024,
    bend: [3, -3 * left],
    twist: 5 * left,
    head: [0, 4 * left, 16 * left],
    arms: flutter,
  })
  const low = pose(fall, {
    bend: [5, -3 * left],
    twist: 9 * left,
    head: [4, 6 * left, 28 * left],
    arms: lowOpen,
  })
  const leave = pose(low, {
    shift: [-0.15 * left, 0],
    rise: -0.012,
    head: [2, 0, 10 * left],
    arms: both([0.86, -0.08, 0.2], 32),
    legs: { [other]: { to: [0.03, 0.02], up: 0.05, pitch: 8 } },
  })
  return [
    { at, pose: step, ease: 'flow' },
    { at: at + 0.35, pose: over, ease: 'flow' },
    {
      at: at + 0.65,
      pose: pose(blend(over, top, 0.5), {
        legs: { [side]: planted, [other]: { to: [0.02, 0.02], up: 0.045, pitch: 18, turn: 12 } },
      }),
      ease: 'flow',
    },
    { at: at + 1, pose: top, ease: 'flow' },
    { at: at + 1.35, pose: pose(top, { rise: 0.008, arms: opening }), ease: 'flow' },
    { at: at + 2, pose: fall, ease: 'flow' },
    { at: at + 2.5, pose: pose(blend(fall, low, 0.5), { rise: -0.008 }), ease: 'flow' },
    { at: at + 3, pose: low, ease: 'flow' },
    { at: at + 3.55, pose: leave, ease: 'flow' },
  ]
}
const bigOpen: Move = {
  id: 'big-open',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: [...bloom(0, 'L'), ...bloom(4, 'R')],
}

const farewell = pose(lively, { bend: [0, 0], rise: 0 })
const bow = pose(farewell, {
  rise: -0.014,
  shift: [0, -0.05],
  bend: [18, 0],
  head: [8, 0, 0],
  arms: both([0.6, -0.6, 0.4], 30),
})
const bowOut: Move = {
  id: 'bow-out',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: farewell, ease: 'settle' },
    {
      at: 1,
      pose: pose(swayLeft, {
        rise: -0.02,
        twist: 0,
        arms: both([0.72, -0.5, 0.25], 32),
        legs: { R: { pitch: 12 } },
      }),
      ease: 'flow',
    },
    { at: 2, pose: pose(lively, { rise: -0.004, arms: both([0.35, -0.5, 0.5], 40) }), ease: 'flow' },
    {
      at: 3,
      pose: pose(swayRight, {
        rise: -0.02,
        twist: 0,
        arms: both([-0.18, -0.52, 0.42], 50),
        legs: { L: { pitch: 12 } },
      }),
      ease: 'flow',
    },
    { at: 5, pose: bow, ease: 'settle' },
    { at: 5.6, pose: bow, ease: 'settle' },
    { at: 7, pose: farewell, ease: 'settle' },
  ],
}

export const yangko: Routine = {
  id: 'yangko',
  bpm: 100,
  posture: 'stand',
  prop: 'fan',
  moves: [walkSway, crossStep, crossFan, threeOne, wristFlower, butterfly, bigOpen, bowOut],
}
