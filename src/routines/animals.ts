import { pose, stand } from '../core/pose.ts'
import type { Arm, Hand, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

function arm(to: Reach, elbow: number, hand: Hand, point: Reach, palm: Reach, shrug?: number): Arm {
  return { to, elbow, hand, point, palm, shrug }
}

function both(...args: Parameters<typeof arm>) {
  const limb = arm(...args)
  return { L: limb, R: limb }
}

function flow(at: number, pose: Pose): Key {
  return { at, pose, ease: 'flow' }
}

const down: Reach = [0, -1, 0]
const up: Reach = [0, 1, 0]
const front: Reach = [0, 0, 1]
const back: Reach = [0, 0, -1]
const inward: Reach = [-1, 0, 0]
const outward: Reach = [1, 0, 0]

// Match the ankle height at contact so a travelling foot clears its pivot before it moves.
function contact(pitch: number) {
  const radius = pitch > 0 ? 0.165 : -0.055
  return { pitch, up: radius * Math.sin((pitch * Math.PI) / 180) }
}

const foot = { ...stand.legs.L, to: [0.045, 0] as const, turn: 6 }
const ready = pose(stand, { legs: { L: foot, R: foot } })

const clawsLow = pose(ready, {
  head: [18, 0, 0],
  arms: both([-0.06, -0.74, 0.49], 22, 'open', front, down),
})
const bar = pose(ready, {
  round: -6,
  head: [-9, 0, 0],
  arms: both([0.01, 0.94, 0.2], 44, 'open', [-0.96, 0.22, 0.16], up),
})
const tigerLift: Move = {
  id: 'tiger-lift',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    flow(0, clawsLow),
    flow(
      0.5,
      pose(clawsLow, { arms: both([-0.06, -0.73, 0.5], 22, 'claw', [0, -0.83, 0.55], [0, -0.55, -0.83]) }),
    ),
    flow(0.83, pose(clawsLow, { arms: both([-0.06, -0.75, 0.46], 14, 'fist', [0, -0.6, 0.8], inward) })),
    flow(1.17, pose(clawsLow, { arms: both([-0.065, -0.68, 0.4], 8, 'fist', front, up) })),
    flow(
      1.65,
      pose(ready, {
        head: [8, 0, 0],
        arms: both([-0.08, -0.31, 0.36], 10, 'fist', [0, 0.68, 0.73], [0, 0.73, -0.68]),
      }),
    ),
    flow(2, pose(ready, { head: [-3, 0, 0], arms: both([-0.08, 0.06, 0.36], 24, 'fist', up, back) })),
    flow(
      2.46,
      pose(ready, {
        head: [-8, 0, 0],
        arms: both([0, 0.46, 0.43], 61, 'open', [-0.92, 0.38, 0], [0, 0.65, -0.76]),
      }),
    ),
    flow(3.12, bar),
    { at: 3.55, pose: bar, ease: 'settle' },
    flow(
      4,
      pose(bar, { arms: both([-0.06, 0.95, 0.18], 35, 'claw', [-0.36, 0.93, 0], [0.78, 0.34, -0.52]) }),
    ),
    flow(4.36, pose(bar, { arms: both([-0.07, 0.91, 0.22], 14, 'fist', up, back) })),
    flow(5, pose(ready, { head: [-7, 0, 0], arms: both([-0.07, 0.46, 0.53], 8, 'fist', up, back) })),
    flow(5.55, pose(ready, { head: [1, 0, 0], arms: both([-0.08, 0.02, 0.41], 12, 'fist', up, back) })),
    flow(
      5.95,
      pose(ready, {
        head: [10, 0, 0],
        arms: both([0, -0.12, 0.33], 48, 'fist', [-0.88, 0.46, 0.1], back),
      }),
    ),
    flow(6.3, pose(ready, { head: [14, 0, 0], arms: both([0.015, -0.27, 0.37], 76, 'open', inward, down) })),
    flow(
      6.94,
      pose(ready, { head: [18, 0, 0], arms: both([0.006, -0.62, 0.43], 46, 'open', [-0.86, 0, 0.5], down) }),
    ),
    flow(7.55, pose(clawsLow, { arms: both([-0.06, -0.78, 0.45], 24, 'open', [-0.24, 0, 0.97], down) })),
  ],
}

const flanks = both([0.09, -0.46, 0.14], 24, 'fist', front, inward)
const gathered = pose(ready, {
  round: -10,
  head: [-6, 0, 0],
  arms: both([0.06, 0.06, 0.29], 74, 'fist', [-0.8, 0.44, 0.4], down),
})
const raised = both([0.08, 0.83, 0.41], 54, 'fist', up, inward)
const prowl = pose(ready, {
  rise: -0.005,
  shift: [0, -0.105],
  bend: [38, 0],
  round: -19,
  head: [-10, 0, 0],
  arms: both([0.035, 0.47, 0.86], 35, 'claw', [0, 0.47, 0.88], [0, -0.88, 0.47]),
})
const heel = { to: [0.055, 0.185] as const, ...contact(-13) }
const pounce = pose(ready, {
  shift: [0.085, -0.018],
  rise: -0.018,
  bend: [19, 0],
  round: -12,
  head: [-6, 0, 3],
  arms: both([0.55, -0.25, 0.76], 38, 'claw', [0.32, 0.06, 0.94], [0, -0.97, 0.22]),
  legs: { L: heel },
})
const tigerPounce: Move = {
  id: 'tiger-pounce',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 21,
  keys: [
    flow(0, ready),
    flow(0.48, pose(ready, { arms: flanks })),
    flow(0.95, gathered),
    flow(1.48, pose(gathered, { arms: raised })),
    flow(
      1.94,
      pose(ready, {
        shift: [0, -0.076],
        bend: [26, 0],
        round: -9,
        head: [-9, 0, 0],
        arms: both([0.07, 0.71, 0.67], 40, 'claw', [0, 0.96, 0.28], [0, -0.28, 0.96]),
      }),
    ),
    flow(2.37, prowl),
    { at: 2.64, pose: prowl, ease: 'settle' },
    flow(
      3.1,
      pose(ready, {
        rise: -0.015,
        shift: [0, -0.085],
        bend: [26, 0],
        round: 7,
        head: [5, 0, 0],
        arms: both([0.1, -0.09, 0.95], 36, 'claw', front, down),
      }),
    ),
    flow(
      3.56,
      pose(ready, {
        rise: -0.02,
        shift: [0, -0.045],
        bend: [15, 0],
        round: 8,
        head: [10, 0, 0],
        arms: both([0.1, -0.73, 0.55], 26, 'fist', [0, -0.64, 0.76], down),
      }),
    ),
    flow(4, pose(ready, { shift: [0.048, 0], rise: -0.01, arms: flanks })),
    flow(4.48, pose(gathered, { shift: [0.115, 0], legs: { L: contact(6) } })),
    flow(
      5,
      pose(gathered, {
        shift: [0.126, 0],
        arms: raised,
        legs: { L: { to: [0.045, 0.09], up: 0.073, pitch: -4 } },
      }),
    ),
    flow(
      5.45,
      pose(pounce, {
        shift: [0.11, 0],
        rise: -0.02,
        bend: [5, 0],
        head: [-4, 0, 0],
        arms: both([0.44, 0.41, 0.76], 42, 'claw', [0.22, 0.64, 0.73], [0, -0.77, 0.64]),
      }),
    ),
    { at: 6, pose: pounce, ease: 'settle' },
    { at: 6.4, pose: pounce, ease: 'settle' },
    flow(6.72, pose(pounce, { shift: [0.102, -0.005], rise: -0.013, bend: [14, 0], round: -5 })),
    flow(
      7.12,
      pose(ready, {
        shift: [0.12, 0],
        rise: -0.007,
        bend: [9, 0],
        arms: both([0.32, -0.46, 0.76], 26, 'claw', front, down),
        legs: { L: { to: [0.058, 0.105], up: 0.06 } },
      }),
    ),
    flow(
      7.56,
      pose(ready, {
        shift: [0.085, 0],
        arms: both([0.18, -0.83, 0.44], 15, 'fist', [0, -0.83, 0.55], inward),
      }),
    ),
  ],
}

const antlerStep = { to: [0.095, 0.14] as const, turn: 24 }
const windUp = pose(ready, {
  shift: [0.098, 0.01],
  rise: -0.017,
  yaw: -9,
  twist: -21,
  bend: [1, -5],
  head: [1, 0, -26],
  arms: {
    L: arm([-0.49, -0.05, 0.81], 35, 'fist', [-0.56, 0, 0.83], down),
    R: arm([0.56, 0.045, 0.78], 33, 'fist', [0.56, 0, 0.83], down),
  },
  legs: { L: { ...antlerStep, ...contact(-12) } },
})
const sweep = pose(ready, {
  shift: [0, 0.06],
  rise: -0.018,
  yaw: 6,
  twist: 1,
  head: [0, 0, 6],
  arms: {
    L: arm([0.18, -0.04, 0.79], 25, 'antler', [0.62, 0, 0.78], inward),
    R: arm([0.42, 0.57, 0.62], 54, 'antler', [0.22, 0.78, 0.58], inward),
  },
  legs: { L: antlerStep },
})
const antlers = pose(ready, {
  shift: [-0.097, 0.124],
  rise: -0.018,
  yaw: 25,
  twist: 29,
  bend: [2, 21],
  head: [20, 6, 48],
  arms: {
    L: arm([0.1, -0.43, 0.51], 4, 'antler', [0.18, 0.31, 0.93], inward),
    R: arm([-0.23, 0.63, 0.708], 48, 'antler', [-0.35, 0.26, 0.9], down),
  },
  legs: { L: antlerStep },
})
const deerAntlers: Move = {
  id: 'deer-antlers',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, ready),
    flow(
      0.47,
      pose(ready, {
        shift: [0.11, 0],
        rise: -0.007,
        twist: -10,
        head: [0, 0, -11],
        arms: {
          L: arm([-0.19, -0.51, 0.66], 29, 'fist', front, down),
          R: arm([0.53, -0.42, 0.63], 27, 'fist', front, down),
        },
      }),
    ),
    flow(
      0.9,
      pose(windUp, {
        shift: [0.117, 0],
        yaw: -6,
        twist: -17,
        legs: { L: { to: [0.076, 0.075], up: 0.05, pitch: -5 } },
      }),
    ),
    flow(1.34, windUp),
    flow(
      1.7,
      pose(windUp, {
        shift: [0.083, 0.019],
        twist: -16,
        head: [0, 0, -16],
        arms: { L: { hand: 'antler' }, R: { hand: 'antler' } },
      }),
    ),
    flow(2.37, sweep),
    flow(
      3.05,
      pose(antlers, {
        shift: [-0.081, 0.11],
        yaw: 18,
        twist: 21,
        bend: [2, 13],
        head: [7, 4, 35],
        arms: { L: { to: [0.16, -0.29, 0.64] }, R: { to: [-0.11, 0.69, 0.66] } },
      }),
    ),
    flow(3.8, antlers),
    flow(4.34, pose(antlers, { bend: [2, 22], head: [23, 6, 49] })),
    flow(
      4.95,
      pose(antlers, {
        shift: [-0.035, 0.086],
        yaw: 15,
        twist: 18,
        bend: [1, 12],
        head: [6, 1, 26],
        arms: { L: { to: [0.13, -0.17, 0.66] }, R: { to: [-0.16, 0.74, 0.58] } },
      }),
    ),
    flow(
      5.55,
      pose(sweep, {
        shift: [0.043, 0.047],
        yaw: 0,
        twist: -3,
        head: [-5, 0, 0],
        arms: { L: { to: [0.09, 0.45, 0.72], point: [0.11, 0.82, 0.56] }, R: { to: [0.16, 0.78, 0.5] } },
      }),
    ),
    flow(
      6.12,
      pose(windUp, {
        head: [-2, 0, -19],
        arms: {
          L: { to: [-0.37, 0.13, 0.82], hand: 'antler' },
          R: { to: [0.51, 0.29, 0.76], hand: 'antler' },
        },
      }),
    ),
    flow(6.53, pose(windUp, { rise: -0.012 })),
    flow(
      6.98,
      pose(windUp, {
        shift: [0.113, 0],
        rise: -0.01,
        yaw: -6,
        twist: -13,
        head: [0, 0, -16],
        arms: { L: { to: [-0.34, -0.31, 0.77] }, R: { to: [0.43, -0.25, 0.8] } },
        legs: { L: { to: [0.07, 0.091], up: 0.056, pitch: 0 } },
      }),
    ),
    flow(
      7.45,
      pose(ready, {
        shift: [0.077, 0],
        twist: -6,
        head: [0, 0, -4],
        arms: {
          L: arm([-0.1, -0.73, 0.48], 23, 'fist', front, down),
          R: arm([0.35, -0.72, 0.47], 23, 'fist', front, down),
        },
      }),
    ),
  ],
}

const runStep = { to: [0.025, 0.169] as const, turn: 4 }
const deerFists = pose(ready, {
  shift: [-0.049, 0.135],
  rise: -0.016,
  bend: [4, 0],
  round: -5,
  head: [-2, 0, 0],
  arms: both([0.01, 0.08, 0.94], 32, 'fist', [0, -0.85, 0.52], [0, -0.54, -0.84]),
  legs: { L: runStep },
})
const rotateHooves = pose(deerFists, {
  shift: [0, 0.079],
  rise: -0.022,
  bend: [6, 0],
  round: 14,
  head: [6, 0, 0],
  arms: both([-0.09, 0.21, 0.92], 48, 'antler', [0.18, 0.22, 0.96], [0.66, -0.75, 0]),
})
const deerBack = pose(deerFists, {
  shift: [0.062, -0.004],
  rise: -0.016,
  bend: [9, 0],
  round: 40,
  head: [17, 0, 0],
  arms: both([-0.18, 0.47, 0.835], 60, 'antler', [0.09, 0.45, 0.89], outward),
})
const deerRun: Move = {
  id: 'deer-run',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 38,
  keys: [
    flow(0, ready),
    flow(0.55, pose(ready, { shift: [0.114, 0], rise: -0.005, arms: flanks })),
    flow(
      0.92,
      pose(gathered, { shift: [0.125, 0], head: [-2, 0, 0], legs: { L: { to: [0.032, 0.063], up: 0.068 } } }),
    ),
    flow(
      1.25,
      pose(ready, {
        shift: [0.107, 0.015],
        rise: -0.009,
        arms: both([0.03, 0.46, 0.67], 28, 'fist', up, inward),
        legs: { L: { to: [0.025, 0.166], up: 0.053, pitch: -9 } },
      }),
    ),
    flow(
      1.54,
      pose(deerFists, {
        shift: [0.058, 0.036],
        arms: both([0.02, 0.32, 0.86], 25, 'fist', [0, 0.72, 0.69], inward),
        legs: { L: contact(-10) },
      }),
    ),
    flow(2.13, deerFists),
    flow(2.75, rotateHooves),
    flow(3.58, deerBack),
    flow(4.28, pose(deerBack, { round: 42, head: [19, 0, 0] })),
    flow(4.94, rotateHooves),
    flow(5.52, deerFists),
    flow(
      5.97,
      pose(deerFists, {
        shift: [-0.016, 0.1],
        arms: { L: { to: [0, -0.01, 0.95] }, R: { to: [0, -0.01, 0.95] } },
      }),
    ),
    flow(
      6.52,
      pose(ready, {
        shift: [0.1, 0.01],
        rise: -0.016,
        arms: both([0.035, -0.42, 0.81], 28, 'fist', front, down),
        legs: { L: { ...runStep, ...contact(-8) } },
      }),
    ),
    flow(
      6.97,
      pose(ready, {
        shift: [0.12, 0],
        rise: -0.008,
        arms: both([0.09, -0.76, 0.56], 20, 'fist', [0, -0.69, 0.72], inward),
        legs: { L: { to: [0.035, 0.103], up: 0.052 } },
      }),
    ),
    flow(
      7.45,
      pose(ready, {
        shift: [0.075, 0],
        arms: both([0.19, -0.94, 0.19], 16, 'fist', [0, -0.89, 0.45], inward),
      }),
    ),
  ],
}

function bearCircle(at: number): Key {
  const turn = (at / 8) * 2 * Math.PI
  const right = Math.sin(turn),
    low = Math.cos(turn)
  const height = -0.435 - 0.215 * low
  const across = right * 0.072
  const fingers: Reach = [-0.44, -0.71, 0.54]
  const palm: Reach = [-0.78, -0.19, -0.59]
  return flow(
    at,
    pose(ready, {
      rise: -0.003,
      bend: [4 + 8 * low, -14 * right],
      twist: -14 * right,
      round: 7 * low,
      head: [4 + 6 * low, -3 * right, -5 * right],
      arms: {
        L: arm([-0.199 - across, height, 0.31], 38 - 12 * low, 'paw', fingers, palm),
        R: arm([-0.199 + across, height, 0.31], 38 - 12 * low, 'paw', fingers, palm),
      },
    }),
  )
}
const bearTurn: Move = {
  id: 'bear-turn',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [0, 1, 2, 3, 4, 5, 6, 7].map(bearCircle),
}

const bearStep = { to: [0.101, 0.145] as const, turn: 14 }
const hanging = both([0.17, -0.92, 0.24], 18, 'paw', down, inward)
const swinging = arm([0.01, -0.26, 0.86], 44, 'paw', [0, -0.74, 0.67], [0, -0.67, -0.74])
const behind = arm([0.12, -0.8, -0.48], 16, 'paw', [0, -0.87, -0.49], inward)
const bearLean = pose(ready, {
  shift: [-0.105, 0.119],
  rise: -0.017,
  yaw: 9,
  twist: -26,
  bend: [9, 9],
  head: [-3, -3, 38],
  arms: { L: swinging, R: behind },
  legs: { L: bearStep },
})
const bearThrough = pose(bearLean, {
  shift: [-0.016, 0.067],
  rise: -0.021,
  twist: 0,
  bend: [5, 0],
  head: [-2, 0, 12],
  arms: both([0.22, -0.82, 0.34], 30, 'paw', [0, -0.89, 0.45], inward),
})
const bearBack = pose(bearLean, {
  shift: [0.07, 0.017],
  rise: -0.018,
  yaw: 9,
  twist: 22,
  bend: [1, -8],
  head: [2, 4, -9],
  arms: { L: behind, R: { ...swinging, to: [-0.15, -0.31, 0.83] } },
})
const bearSway: Move = {
  id: 'bear-sway',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: -16,
  keys: [
    flow(0, ready),
    flow(
      0.52,
      pose(ready, { shift: [0.115, 0], rise: -0.005, bend: [2, -5], head: [0, 3, 12], arms: hanging }),
    ),
    flow(
      0.97,
      pose(ready, {
        shift: [0.123, 0],
        bend: [3, -6],
        twist: 6,
        head: [0, 4, 15],
        arms: { L: { ...hanging.L, to: [0.13, -0.9, -0.17] }, R: hanging.R },
        legs: { L: { to: [0.08, 0.066], up: 0.066 } },
      }),
    ),
    flow(
      1.45,
      pose(bearLean, {
        shift: [0.048, 0.046],
        rise: -0.015,
        twist: 0,
        bend: [5, 3],
        head: [0, -2, 15],
        arms: hanging,
      }),
    ),
    flow(
      1.83,
      pose(bearLean, {
        shift: [-0.081, 0.096],
        rise: -0.024,
        twist: -16,
        arms: { L: { to: [0.11, -0.53, 0.68] }, R: { to: [0.18, -0.86, -0.27] } },
      }),
    ),
    flow(2.23, bearLean),
    flow(2.63, pose(bearLean, { twist: -18, bend: [7, 6], arms: { L: { to: [0.03, -0.41, 0.79] } } })),
    flow(3.14, bearThrough),
    flow(3.94, bearBack),
    flow(4.68, bearThrough),
    flow(5.45, bearLean),
    flow(5.98, bearThrough),
    flow(
      6.48,
      pose(ready, {
        shift: [0.094, 0.011],
        rise: -0.021,
        bend: [3, -3],
        head: [1, 2, 11],
        arms: hanging,
        legs: { L: bearStep },
      }),
    ),
    flow(
      6.93,
      pose(ready, {
        shift: [0.122, 0],
        rise: -0.005,
        bend: [2, -5],
        head: [0, 3, 6],
        arms: hanging,
        legs: { L: { to: [0.075, 0.063], up: 0.054 } },
      }),
    ),
    flow(7.4, pose(ready, { shift: [0.08, 0], rise: -0.005, arms: hanging })),
  ],
}

const hooks = pose(ready, {
  rise: 0.034,
  round: 6,
  head: [-3, 0, 0],
  arms: both([-0.195, -0.116, 0.41], 8, 'hook', [0, -0.43, 0.9], [0, -0.9, -0.43], 0.074),
  legs: { L: { pitch: 14 }, R: { pitch: 14 } },
})
const alert = pose(hooks, { head: [-4, -3, 43] })
const monkeyLift: Move = {
  id: 'monkey-lift',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, ready),
    flow(
      0.47,
      pose(ready, { head: [14, 0, 0], arms: both([-0.15, -0.69, 0.61], 19, 'open', [-0.32, 0, 0.95], down) }),
    ),
    {
      at: 0.81,
      ease: 'snap',
      pose: pose(ready, {
        round: 9,
        head: [13, 0, 0],
        arms: both([-0.19, -0.64, 0.6], 13, 'hook', [0, -0.73, 0.68], [0, -0.68, -0.73], 0.024),
      }),
    },
    flow(
      1.24,
      pose(ready, {
        rise: 0.014,
        round: 8,
        head: [2, 0, 0],
        arms: both([-0.195, -0.24, 0.51], 8, 'hook', [0, -0.61, 0.79], [0, -0.79, -0.61], 0.054),
        legs: { L: { pitch: 7 }, R: { pitch: 7 } },
      }),
    ),
    { at: 1.62, ease: 'settle', pose: hooks },
    { at: 3.78, ease: 'settle', pose: alert },
    { at: 4, ease: 'settle', pose: alert },
    flow(5.78, pose(hooks, { head: [-3, 0, 3] })),
    { at: 6.23, ease: 'settle', pose: pose(hooks, { rise: 0, legs: ready.legs }) },
    flow(
      6.56,
      pose(ready, {
        arms: both([0.064, 0.013, 0.35], 62, 'open', inward, down, 0.03),
      }),
    ),
    flow(6.98, pose(ready, { arms: both([0.012, -0.35, 0.36], 68, 'open', inward, down) })),
    flow(7.45, pose(ready, { arms: both([-0.008, -0.71, 0.36], 35, 'open', [-0.76, 0, 0.65], down) })),
    flow(
      7.75,
      pose(ready, { arms: both([0.06, -0.91, 0.23], 18, 'open', [0, -0.77, 0.63], [-0.75, -0.66, 0]) }),
    ),
  ],
}

const backFoot = { to: [0.055, -0.105] as const, turn: 16 }
const tucked = { to: [-0.019, -0.04] as const, turn: 5, ...contact(4) }
const peachStep = { to: [0.086, 0.12] as const, turn: 19 }
const hookAtWaist = arm([0.085, -0.41, 0.03], 34, 'hook', down, inward)
const spying = pose(ready, {
  shift: [-0.111, -0.079],
  rise: -0.011,
  yaw: 9,
  twist: 12,
  bend: [4, 6],
  round: -10,
  head: [-9, -7, -48],
  arms: { L: hookAtWaist, R: arm([-0.57, 0.15, 0.5], 28, 'open', [0, 0.95, 0.3], back) },
  legs: { L: backFoot, R: tucked },
})
const picking = pose(ready, {
  shift: [0.112, 0.09],
  rise: -0.006,
  yaw: -13,
  twist: -21,
  bend: [2, -3],
  round: -7,
  head: [-9, 0, 7],
  arms: {
    L: arm([-0.175, 0.63, 0.728], 26, 'hook', [0, 0.3, 0.95], [0, -0.95, 0.3]),
    R: arm([0.88, 0.23, 0.3], 27, 'hook', [0.64, -0.75, 0.15], [-0.74, -0.67, 0.1]),
  },
  legs: { L: { ...backFoot, pitch: 10 }, R: peachStep },
})
const peach = pose(ready, {
  shift: [-0.105, -0.071],
  rise: -0.013,
  yaw: 12,
  twist: 19,
  bend: [6, 3],
  head: [3, 4, 28],
  arms: {
    L: arm([0.021, 0.175, 0.465], 13, 'open', [0.1, 0.72, 0.68], [-0.4, 0.66, -0.64]),
    R: arm([-0.507, -0.417, 0.335], 18, 'open', inward, up),
  },
  legs: { L: backFoot, R: contact(5) },
})
const monkeyPick: Move = {
  id: 'monkey-pick',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, ready),
    flow(
      0.31,
      pose(ready, {
        shift: [0.104, 0],
        rise: -0.007,
        twist: -10,
        head: [5, 0, -11],
        arms: { L: hookAtWaist, R: arm([0.48, -0.61, 0.51], 27, 'open', front, down) },
      }),
    ),
    flow(
      0.62,
      pose(ready, {
        shift: [0.108, 0],
        rise: -0.007,
        twist: -17,
        bend: [7, -10],
        head: [4, 0, -18],
        arms: { L: hookAtWaist, R: arm([0.76, -0.29, 0.53], 24, 'open', [0.79, 0, 0.61], down) },
        legs: { L: { to: [0.05, -0.061], up: 0.048 } },
      }),
    ),
    flow(
      0.92,
      pose(ready, {
        shift: [0.06, -0.018],
        rise: -0.016,
        twist: -6,
        bend: [5, -5],
        head: [4, 0, -15],
        arms: { L: hookAtWaist, R: arm([0.38, -0.38, 0.78], 31, 'open', [0.42, 0, 0.91], down) },
        legs: { L: backFoot },
      }),
    ),
    flow(
      1.44,
      pose(spying, {
        shift: [-0.092, -0.067],
        yaw: 7,
        twist: 12,
        head: [2, 0, -6],
        arms: { R: arm([-0.31, -0.08, 0.74], 32, 'open', [-0.62, 0.28, 0.73], [-0.52, 0.4, -0.75]) },
        legs: { R: foot },
      }),
    ),
    flow(1.75, pose(spying, { head: [-2, -2, -15], legs: { R: { to: [0, -0.02], up: 0.04, pitch: 4 } } })),
    flow(2, pose(spying, { head: [-6, -5, -33] })),
    { at: 2.34, pose: spying, ease: 'settle' },
    flow(
      2.75,
      pose(spying, {
        bend: [9, 2],
        round: 5,
        head: [3, -2, -33],
        arms: { R: arm([-0.58, -0.17, 0.48], 34, 'open', inward, down) },
      }),
    ),
    flow(
      3.09,
      pose(spying, {
        twist: 12,
        bend: [12, 2],
        round: 7,
        head: [10, 0, -11],
        arms: { R: arm([-0.45, -0.6, 0.43], 26, 'open', [-0.65, 0, 0.76], down) },
      }),
    ),
    flow(
      3.46,
      pose(spying, {
        yaw: 5,
        twist: 5,
        head: [1, 0, -15],
        arms: { R: arm([-0.19, -0.49, 0.67], 20, 'open', front, down) },
        legs: { R: { to: [0.023, 0.048], up: 0.052, pitch: 0 } },
      }),
    ),
    flow(
      3.82,
      pose(ready, {
        shift: [-0.047, -0.03],
        rise: -0.018,
        twist: -6,
        head: [-6, 0, -14],
        arms: {
          L: arm([0.5, -0.18, 0.39], 57, 'open', outward, front),
          R: arm([0.41, -0.2, 0.8], 32, 'open', [0.4, 0, 0.92], down),
        },
        legs: { L: backFoot, R: peachStep },
      }),
    ),
    flow(
      4.27,
      pose(picking, {
        shift: [0.066, 0.057],
        rise: -0.011,
        yaw: -7,
        twist: -11,
        head: [-9, 0, 0],
        arms: {
          L: arm([0.47, 0.62, 0.49], 68, 'open', [0.23, 0.94, 0.25], front),
          R: arm([0.81, 0.14, 0.49], 35, 'open', outward, down),
        },
        legs: { L: { pitch: 4 } },
      }),
    ),
    flow(4.77, picking),
    { at: 5.11, pose: pose(picking, { arms: { L: { hand: 'fist', palm: inward } } }), ease: 'snap' },
    flow(
      5.49,
      pose(picking, {
        shift: [0.003, 0],
        rise: -0.015,
        yaw: -2,
        twist: -3,
        head: [-5, 1, 13],
        arms: {
          L: arm([0.01, 0.34, 0.48], 32, 'fist', up, back),
          R: arm([0.53, -0.18, 0.63], 39, 'open', [0.53, -0.32, 0.79], down),
        },
        legs: { L: { pitch: 0 } },
      }),
    ),
    flow(
      5.94,
      pose(peach, {
        shift: [-0.084, -0.05],
        rise: -0.02,
        twist: 12,
        arms: {
          L: { to: [0.09, 0.22, 0.36] },
          R: arm([-0.08, -0.45, 0.63], 34, 'open', [-0.75, 0, 0.66], inward),
        },
        legs: { R: { ...peachStep, ...contact(5) } },
      }),
    ),
    flow(
      6.26,
      pose(peach, {
        arms: { R: { to: [-0.38, -0.428, 0.49] } },
        legs: { R: { to: [0.06, 0.065], up: 0.05, pitch: 6 } },
      }),
    ),
    flow(6.58, peach),
    { at: 6.88, pose: peach, ease: 'settle' },
    flow(
      7.3,
      pose(ready, {
        shift: [0.097, -0.006],
        rise: -0.014,
        twist: 8,
        head: [4, 0, 6],
        arms: {
          L: arm([0.04, -0.22, 0.49], 24, 'open', front, [-0.9, 0.43, 0]),
          R: arm([-0.16, -0.56, 0.5], 24, 'open', [-0.78, 0, 0.63], [-0.52, 0.57, -0.63]),
        },
        legs: { L: backFoot },
      }),
    ),
    flow(
      7.62,
      pose(ready, {
        shift: [0.104, 0],
        rise: -0.004,
        arms: both([0.07, -0.74, 0.41], 18, 'open', [0, -0.66, 0.75], inward),
        legs: { L: { to: [0.05, -0.046], up: 0.044 } },
      }),
    ),
  ],
}

const stacked = pose(ready, {
  rise: -0.017,
  bend: [5, 0],
  round: 5,
  head: [10, 0, 0],
  arms: {
    L: arm([-0.26, -0.38, 0.81], 42, 'open', [-0.12, 0.12, 0.98], down),
    R: arm([-0.26, -0.5, 0.78], 42, 'open', [-0.12, 0.12, 0.98], down),
  },
})
const overhead = pose(ready, {
  rise: 0.005,
  bend: [5, 0],
  round: -14,
  head: [1, 0, 0],
  arms: {
    L: arm([-0.25, 0.89, 0.18], 52, 'open', [-0.34, 0.56, 0.75], [0, -0.8, 0.6], 0.05),
    R: arm([-0.25, 0.86, 0.3], 52, 'open', [-0.34, 0.56, 0.75], [0, -0.8, 0.6], 0.05),
  },
})
const wingsBack = pose(ready, {
  shift: [0.112, -0.003],
  rise: 0.002,
  bend: [9, 0],
  round: -21,
  head: [-4, 0, 0],
  arms: both([0.59, -0.52, -0.56], 19, 'wing', [0.62, -0.39, -0.68], [0.23, 0.92, -0.3]),
  legs: { L: { to: [0.03, -0.17], ...contact(8) } },
})
const craneStretch: Move = {
  id: 'crane-stretch',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 24,
  keys: [
    flow(0, ready),
    flow(0.6, stacked),
    flow(
      1.05,
      pose(stacked, {
        rise: -0.009,
        bend: [3, 0],
        head: [4, 0, 0],
        arms: {
          L: { to: [-0.26, 0.09, 0.93], point: [0, -0.24, 0.97] },
          R: { to: [-0.26, -0.025, 0.91], point: [0, -0.24, 0.97] },
        },
      }),
    ),
    flow(
      1.48,
      pose(overhead, {
        rise: 0,
        round: -7,
        arms: {
          L: { to: [-0.25, 0.71, 0.57], palm: [0, -0.97, 0.24], shrug: 0.028 },
          R: { to: [-0.25, 0.64, 0.66], palm: [0, -0.97, 0.24], shrug: 0.028 },
        },
      }),
    ),
    flow(2, overhead),
    { at: 2.29, pose: overhead, ease: 'settle' },
    flow(
      2.8,
      pose(overhead, {
        rise: 0,
        head: [-4, 0, 0],
        round: -7,
        arms: {
          L: { to: [-0.26, 0.61, 0.62], point: up, palm: front, shrug: 0.02 },
          R: { to: [-0.26, 0.51, 0.7], point: up, palm: front, shrug: 0.02 },
        },
      }),
    ),
    flow(
      3.33,
      pose(stacked, {
        rise: -0.009,
        round: 0,
        head: [2, 0, 0],
        arms: {
          L: { to: [-0.26, 0.046, 0.932], point: [0, 0.86, 0.51], palm: [0, -0.51, 0.86] },
          R: { to: [-0.26, -0.07, 0.9], point: [0, 0.86, 0.51], palm: [0, -0.51, 0.86] },
        },
      }),
    ),
    flow(3.93, stacked),
    flow(
      4.37,
      pose(ready, {
        shift: [0.102, 0],
        rise: -0.012,
        bend: [5, 0],
        head: [2, 0, 0],
        arms: both([0.33, -0.46, 0.73], 31, 'open', [0.38, 0.11, 0.92], down),
      }),
    ),
    flow(
      4.88,
      pose(ready, {
        shift: [0.123, 0],
        bend: [7, 0],
        round: -9,
        head: [-4, 0, 0],
        arms: both([0.67, -0.64, 0.22], 25, 'wing', [0.74, -0.63, 0.23], [-0.46, -0.62, -0.63]),
        legs: { L: { to: [0.035, -0.095], up: 0.041, pitch: 4 } },
      }),
    ),
    flow(
      5.36,
      pose(wingsBack, {
        round: -15,
        arms: both([0.71, -0.57, -0.25], 22, 'wing', [0.75, -0.53, -0.38], [-0.18, 0.39, -0.9]),
      }),
    ),
    flow(5.93, wingsBack),
    { at: 6.22, pose: wingsBack, ease: 'settle' },
    flow(
      6.73,
      pose(wingsBack, {
        round: -12,
        arms: both([0.84, -0.39, -0.25], 28, 'wing', [0.88, -0.31, -0.34], [-0.2, 0.49, -0.85]),
      }),
    ),
    flow(
      7.13,
      pose(ready, {
        shift: [0.116, -0.01],
        rise: 0.006,
        bend: [4, 0],
        round: -6,
        arms: both([0.94, -0.08, 0.17], 32, 'wing', [0.99, 0, 0.1], [0.08, -0.87, -0.48]),
        legs: { L: { to: [0.035, -0.11], up: 0.045, pitch: 5 } },
      }),
    ),
    flow(
      7.59,
      pose(ready, {
        shift: [0.078, -0.01],
        rise: 0.003,
        arms: both([0.5, -0.46, 0.63], 41, 'open', [0.64, 0, 0.77], down),
      }),
    ),
  ],
}

const wingsIn = both([-0.034, -0.56, 0.51], 34, 'open', [-0.79, 0, 0.6], [-0.42, 0.84, -0.34])
const perched = pose(ready, { shift: [0.121, 0], rise: 0.007, legs: { L: { pitch: 11 } } })
const gather = pose(ready, {
  shift: [0.09, 0],
  rise: -0.01,
  bend: [4, 0],
  head: [7, 0, 0],
  arms: wingsIn,
  legs: { L: { pitch: 6 } },
})
const liftWings = pose(perched, {
  rise: 0.002,
  arms: both([0.75, -0.4, 0.34], 54, 'wing', [0.26, -0.96, 0.1], [-0.96, -0.26, 0]),
})
const span = pose(perched, {
  round: -6,
  arms: both([0.93, 0.245, 0.15], 52, 'wing', [0.87, -0.47, 0.12], [-0.47, -0.87, 0], 0.018),
})
const glide = pose(perched, {
  rise: 0,
  arms: both([0.921, 0.105, 0.21], 45, 'wing', [0.69, 0.72, 0.06], [0.72, -0.69, 0]),
})
const lower = pose(perched, {
  rise: -0.006,
  head: [4, 0, 0],
  arms: both([0.57, -0.658, 0.38], 27, 'wing', [0.95, -0.19, 0.25], down),
  legs: { L: { pitch: 9 } },
})
const highWings = pose(perched, {
  round: -6,
  arms: both([-0.239, 0.924, 0.11], 38, 'wing', [0.53, 0.84, 0.11], [0.84, -0.53, 0], 0.035),
})
const craneFly: Move = {
  id: 'crane-fly',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, ready),
    flow(0.23, pose(ready, { arms: both([0.05, -0.78, 0.4], 22, 'open', [0, -0.53, 0.85], inward) })),
    flow(0.49, pose(gather, { shift: [0.053, 0], legs: { L: { pitch: 0 } } })),
    flow(0.86, liftWings),
    flow(
      1.26,
      pose(perched, { arms: both([0.93, 0, 0.19], 58, 'wing', [0.48, -0.87, 0.1], [-0.87, -0.48, 0]) }),
    ),
    flow(1.71, span),
    flow(
      2.07,
      pose(span, {
        arms: both([0.916, 0.256, 0.16], 49, 'wing', [0.99, 0.12, 0.07], [0.12, -0.99, 0], 0.012),
      }),
    ),
    flow(2.48, glide),
    flow(3, lower),
    flow(3.23, pose(gather, { arms: both([0.23, -0.68, 0.49], 31, 'open', [0.07, -0.28, 0.96], inward) })),
    flow(3.48, gather),
    flow(3.96, liftWings),
    flow(4.42, span),
    flow(
      4.89,
      pose(perched, {
        arms: both([0.55, 0.756, 0.16], 48, 'wing', [0.98, 0.18, 0.08], [0.18, -0.98, 0], 0.027),
      }),
    ),
    flow(5.4, highWings),
    { at: 5.72, pose: highWings, ease: 'settle' },
    flow(
      6.25,
      pose(perched, {
        arms: both([0.43, 0.816, 0.19], 41, 'wing', [0.15, 0.98, 0.08], [0.98, -0.15, 0], 0.023),
      }),
    ),
    flow(6.85, glide),
    flow(7.42, pose(lower, { shift: [0.07, 0], legs: { L: { pitch: 0 } } })),
  ],
}

export const animals: Routine = {
  id: 'animals',
  bpm: 54,
  posture: 'stand',
  prop: 'none',
  moves: [
    tigerLift,
    tigerPounce,
    deerAntlers,
    deerRun,
    bearTurn,
    bearSway,
    monkeyLift,
    monkeyPick,
    craneStretch,
    craneFly,
  ],
}
