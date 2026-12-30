import { mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Hand, Key, Leg, Move, Pose, Reach, Routine, Side } from '../core/types.ts'

const up: Reach = [0, 1, 0]
const down: Reach = [0, -1, 0]
const front: Reach = [0, 0, 1]
const back: Reach = [0, 0, -1]
const inward: Reach = [-1, 0, 0]
const outward: Reach = [1, 0, 0]

function arm(to: Reach, elbow: number, point: Reach, palm: Reach, hand: Hand = 'open'): Arm {
  return { to, elbow, point, palm, hand }
}

function both(to: Reach, elbow: number, point: Reach, palm: Reach) {
  const a = arm(to, elbow, point, palm)
  return { L: a, R: a }
}

function flow(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'flow' }
}

function settle(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'settle' }
}

const shoulderFoot: Leg = { to: [0.07, 0], up: 0, turn: 4, pitch: 0 }
const hanging = both([0.075, -0.98, 0.07], 14, down, inward)
const shoulderWidth = pose(stand, { arms: hanging, legs: { L: shoulderFoot, R: shoulderFoot } })
const tall = pose(shoulderWidth, { rise: 0.007 })
const soft = pose(shoulderWidth, { rise: -0.009, shift: [0, -0.028] })
const cup = pose(soft, { arms: both([0.04, -0.685, 0.45], 35, [-0.98, 0, 0.2], up) })
const slanted = both([0.75, -0.59, 0.11], 40, [0.8, -0.6, 0], back)
const gather = both([0.41, -0.46, 0.72], 32, [0.17, -0.28, 0.94], [-0.96, 0, 0.28])

// 预备势. The right foot stays put when the left opens to shoulder width.
const together = pose(shoulderWidth, {
  rise: 0.007,
  shift: [0.11, -0.02],
  legs: { L: { to: [-0.15, 0.006] } },
})
const stepping = pose(together, {
  shift: [0.155, 0],
  rise: -0.009,
  legs: { L: { to: [-0.035, 0.01], up: 0.04, pitch: 5 } },
})
const landed = pose(shoulderWidth, { shift: [0.084, 0], rise: -0.009 })
const ball = pose(soft, { arms: both([0.06, -0.49, 0.58], 44, inward, back) })

const opening: Move = {
  id: 'opening',
  beats: 16,
  cycles: 1,
  alternate: false,
  keys: [
    settle(0, together),
    settle(1, together),
    flow(2.4, pose(together, { shift: [0.155, 0], rise: -0.005, legs: { L: { pitch: 9 } } })),
    flow(2.95, stepping),
    flow(3.5, landed),
    flow(4.8, shoulderWidth),
    flow(6, pose(tall, { arms: both([0.36, -0.9, 0.03], 20, [0.38, -0.92, 0], back) })),
    flow(7.7, pose(tall, { arms: slanted })),
    flow(8.8, pose(shoulderWidth, { arms: gather })),
    flow(9.6, pose(soft, { arms: both([0.17, -0.46, 0.68], 40, [-0.67, -0.08, 0.73], [-0.74, 0, -0.67]) })),
    flow(10.8, ball),
    settle(
      13,
      pose(ball, { rise: -0.006, arms: { L: { to: [0.065, -0.48, 0.6] }, R: { to: [0.065, -0.48, 0.6] } } }),
    ),
    settle(14.5, ball),
    // Only a standalone loop returns to the starting stance. The timeline keeps the feet planted.
    flow(15.1, pose(landed, { arms: cup.arms })),
    flow(15.55, pose(stepping, { arms: both([0.06, -0.84, 0.34], 24, [-0.5, -0.8, 0.33], inward) })),
  ],
}

// 两手托天理三焦. Keep the fingers together through the whole roll, then part at the crown.
function joined(height: number, depth: number, elbow: number, palm: Reach) {
  return both([-0.124, height, depth], elbow, inward, palm)
}

const skyPress = pose(tall, { arms: joined(0.98, 0.045, 64, up) })
const openHigh = both([0.52, 0.79, 0.18], 65, [-0.48, 0.88, 0], [0.88, 0.48, 0])
const openWide = both([0.93, 0.12, 0.25], 48, [0.29, 0.95, 0.1], [0.95, -0.3, 0])
const sweepLow = both([0.7, -0.47, 0.44], 40, [0.91, -0.22, 0.34], down)
const scoop = both([0.19, -0.68, 0.5], 34, [-0.24, -0.91, 0.33], [-0.96, 0.27, 0])

const holdSky: Move = {
  id: 'hold-sky',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    flow(0, cup),
    flow(0.6, pose(soft, { arms: joined(-0.69, 0.43, 34, up) })),
    flow(1.5, pose(shoulderWidth, { arms: joined(-0.15, 0.43, 66, up) })),
    flow(1.78, pose(shoulderWidth, { arms: joined(-0.04, 0.43, 85, back) })),
    flow(2, pose(tall, { arms: joined(0.09, 0.46, 96, down), head: [-3, 0, 0] })),
    flow(2.28, pose(tall, { arms: joined(0.36, 0.54, 88, front), head: [-7, 0, 0] })),
    flow(2.65, pose(tall, { arms: joined(0.78, 0.37, 78, up), head: [-8, 0, 0] })),
    flow(3.35, pose(tall, { arms: joined(0.965, 0.085, 70, up) })),
    flow(4.7, skyPress),
    flow(5.25, pose(tall, { arms: both([0.14, 0.96, 0.1], 68, [-0.86, 0.5, 0], [0.5, 0.86, 0]) })),
    flow(5.65, pose(tall, { arms: openHigh })),
    flow(6.15, pose(shoulderWidth, { arms: openWide })),
    flow(6.7, pose(shoulderWidth, { arms: sweepLow })),
    flow(7.3, pose(soft, { arms: scoop })),
  ],
}

// A side step shared by 开弓, 摇头摆尾 (mirrored) and 攒拳. Roll onto the toe before lifting it.
const weighted = pose(soft, { shift: [0.135, -0.015], legs: { L: { pitch: 9 } } })
const stride = pose(shoulderWidth, {
  shift: [0.115, -0.015],
  rise: -0.022,
  legs: { L: { to: [0.19, 0.015], up: 0.065, turn: 10, pitch: 15 } },
})
const horse = pose(shoulderWidth, {
  rise: -0.037,
  shift: [-0.11, -0.052],
  legs: { L: { to: [0.29, 0], turn: 12 } },
})
const touch = pose(horse, { shift: [0.025, -0.026], rise: -0.026, legs: { L: { pitch: 10 } } })
const highHorse = pose(horse, { shift: [-0.11, -0.018], rise: -0.013 })

// 左右开弓似射雕. Left wrist outside, right claw drawn horizontally in front of the shoulder.
const crossed = {
  L: arm([-0.34, -0.07, 0.59], 19, [-0.9, 0.43, 0], back),
  R: arm([-0.33, -0.07, 0.39], 18, [-0.9, 0.43, 0], back),
}
const bowPalm = arm([0.971, 0, 0.15], 24, up, [0.94, 0, 0.34], 'archer')
const drawn = pose(horse, {
  head: [0, 0, 55],
  arms: { L: bowPalm, R: arm([0.025, 0, 0.35], 94, [-0.94, 0, 0.34], back, 'claw') },
})
const opened = pose(horse, {
  rise: -0.037,
  shift: [-0.01, -0.035],
  head: [0, 0, -17],
  arms: both([0.92, 0.08, 0.26], 38, up, [0.83, 0, 0.56]),
})

const archer: Move = {
  id: 'archer',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, cup),
    flow(
      0.66,
      pose(weighted, {
        arms: {
          L: arm([-0.11, -0.51, 0.56], 32, inward, [0, 0.84, -0.54]),
          R: arm([-0.1, -0.44, 0.42], 32, inward, [0, 0.84, -0.54]),
        },
      }),
    ),
    flow(
      1.14,
      pose(stride, {
        arms: {
          L: arm([-0.33, -0.27, 0.65], 24, [-0.95, 0.3, 0], back),
          R: arm([-0.3, -0.21, 0.44], 23, [-0.95, 0.3, 0], back),
        },
      }),
    ),
    flow(1.6, pose(touch, { arms: crossed })),
    flow(1.98, pose(highHorse, { arms: crossed })),
    flow(
      2.23,
      pose(highHorse, {
        head: [0, 0, 2],
        arms: {
          L: arm([-0.29, -0.06, 0.56], 20, [-0.37, 0.91, 0.2], inward),
          R: arm([-0.28, -0.08, 0.37], 38, inward, back, 'claw'),
        },
      }),
    ),
    flow(
      2.47,
      pose(highHorse, {
        head: [0, 0, 8],
        arms: {
          L: arm([-0.17, -0.05, 0.54], 19, up, front, 'archer'),
          R: arm([-0.21, -0.08, 0.34], 52, inward, back, 'claw'),
        },
      }),
    ),
    flow(
      3.08,
      pose(horse, {
        rise: -0.025,
        head: [0, 0, 34],
        arms: {
          L: arm([0.52, 0, 0.56], 26, up, [0.7, 0, 0.71], 'archer'),
          R: arm([-0.075, -0.02, 0.32], 83, inward, back, 'claw'),
        },
      }),
    ),
    flow(3.98, drawn),
    flow(4.35, pose(drawn, { arms: { L: { to: [0.98, 0, 0.14] }, R: { to: [0.04, 0, 0.35] } } })),
    flow(
      5.02,
      pose(horse, {
        shift: [-0.095, -0.048],
        head: [0, 0, 34],
        arms: {
          L: { ...bowPalm, hand: 'open' },
          R: arm([0.11, 0.135, 0.42], 81, [-0.72, 0.62, 0.31], [-0.61, -0.78, 0.15]),
        },
      }),
    ),
    flow(
      5.32,
      pose(horse, {
        shift: [-0.068, -0.04],
        head: [0, 0, 17],
        arms: {
          L: { ...bowPalm, hand: 'open' },
          R: arm([0.31, 0.25, 0.49], 60, [-0.32, 0.95, 0], front),
        },
      }),
    ),
    flow(5.94, opened),
    flow(
      6.36,
      pose(touch, {
        head: [0, 0, -22],
        arms: both([0.89, -0.16, 0.34], 38, [0.8, 0.57, 0.17], [0.51, -0.84, 0.18]),
      }),
    ),
    flow(6.85, pose(stride, { head: [0, 0, -15], arms: sweepLow })),
    flow(7.34, pose(weighted, { head: [0, 0, -6], arms: scoop })),
  ],
}

// 调理脾胃须单举
const press = arm([0.2, -0.935, 0.115], 33, front, down)
const liftChest = pose(shoulderWidth, {
  arms: {
    L: arm([-0.08, -0.1, 0.47], 39, [-0.8, 0.6, 0], back),
    R: arm([0.04, -0.66, 0.41], 38, [-0.75, -0.66, 0], back),
  },
})
const liftFace = pose(tall, {
  arms: {
    L: arm([0.03, 0.38, 0.48], 57, [-0.61, 0.79, 0], [0.68, 0.53, -0.5]),
    R: arm([0.15, -0.83, 0.22], 38, [-0.23, -0.54, 0.81], [-0.5, -0.65, -0.56]),
  },
})
const lifted = pose(tall, {
  arms: { L: arm([0.17, 0.94, 0.075], 64, [-0.998, 0.06, 0], [0.06, 0.998, 0]), R: press },
})

const singleLift: Move = {
  id: 'single-lift',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, cup),
    flow(
      0.72,
      pose(soft, { arms: { L: arm([-0.03, -0.46, 0.48], 37, inward, [0, 0.86, -0.51]), R: cup.arms.R } }),
    ),
    flow(1.42, liftChest),
    flow(2.12, liftFace),
    flow(2.9, lifted),
    flow(4.55, pose(lifted, { arms: { L: { to: [0.157, 0.961, 0.05] }, R: { to: [0.2, -0.95, 0.11] } } })),
    flow(5.62, liftFace),
    flow(6.45, liftChest),
    flow(
      7.22,
      pose(soft, { arms: { L: arm([-0.03, -0.47, 0.48], 37, inward, [0, 0.83, -0.55]), R: cup.arms.R } }),
    ),
  ],
}

// 五劳七伤往后瞧. Rotate the forearms through palms forward, then up and slightly back.
const pressing = pose(soft, { arms: both([0.24, -0.77, 0.34], 42, front, down) })
const lookedBack = pose(tall, {
  round: -3,
  head: [1.5, 0, 55],
  arms: both([0.79, -0.56, -0.08], 34, [0.83, -0.55, -0.04], [0.36, 0.55, 0.75]),
})
const lookBack: Move = {
  id: 'look-back',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(0, pressing),
    flow(0.88, pose(shoulderWidth, { arms: both([0.24, -0.93, 0.1], 22, [0.25, -0.97, 0], back) })),
    flow(1.39, pose(tall, { arms: both([0.42, -0.88, 0.03], 19, [0.39, -0.92, 0], inward) })),
    flow(
      1.95,
      pose(tall, { head: [0, 0, 8], arms: both([0.61, -0.75, -0.03], 23, [0.64, -0.77, 0], front) }),
    ),
    flow(
      2.57,
      pose(tall, {
        head: [1, 0, 31],
        arms: both([0.76, -0.61, -0.07], 30, [0.78, -0.62, 0], [0.32, 0.42, 0.85]),
      }),
    ),
    flow(3.6, lookedBack),
    flow(4.86, lookedBack),
    flow(
      5.5,
      pose(tall, {
        head: [1, 0, 41],
        arms: both([0.72, -0.63, 0.05], 33, [0.79, -0.6, 0.1], [0.15, 0.3, 0.94]),
      }),
    ),
    flow(
      6.14,
      pose(shoulderWidth, {
        head: [0, 0, 18],
        arms: both([0.56, -0.7, 0.22], 36, [0.5, -0.6, 0.62], [-0.6, -0.72, -0.2]),
      }),
    ),
    flow(
      6.86,
      pose(soft, {
        head: [0, 0, 4],
        arms: both([0.36, -0.74, 0.33], 40, [0.17, -0.2, 0.96], [-0.25, -0.95, -0.15]),
      }),
    ),
    flow(7.68, pressing),
  ],
}

// 摇头摆尾去心火. Reach the thighs once, then keep contact across both sweeps.
// The hip leads back toward the right while the head is still over the left leg.
const rightHorse = mirror(horse)

function thigh(out: number, height: number, depth: number) {
  return arm([out + 0.27, height + 0.13, depth + 0.11], 85, [-0.88, -0.35, 0.32], [0, -0.68, -0.73])
}

function swayPose(
  x: number,
  z: number,
  rise: number,
  bend: Pose['bend'],
  twist: number,
  head: Pose['head'],
  L: Arm,
  R: Arm,
) {
  return pose(rightHorse, { shift: [rightHorse.shift[0] + x, z], rise, bend, twist, head, arms: { L, R } })
}

const onThighs = swayPose(
  0,
  -0.052,
  -0.037,
  [4, 0],
  0,
  [0, 0, 0],
  thigh(-0.09, -0.87, 0.23),
  thigh(-0.09, -0.87, 0.23),
)
const sweep = [
  flow(0, onThighs),
  flow(0.9, pose(onThighs, { rise: -0.024, bend: [2, 0] })),
  flow(
    2,
    swayPose(
      0.05,
      -0.05,
      -0.026,
      [2, -13],
      0,
      [1, 0, 0],
      thigh(-0.11, -0.92, 0.19),
      thigh(-0.09, -0.83, 0.23),
    ),
  ),
  flow(
    2.95,
    swayPose(
      0.055,
      -0.05,
      -0.032,
      [12, -12],
      -10,
      [10, 0, -13],
      thigh(-0.06, -0.88, 0.18),
      thigh(-0.14, -0.79, 0.28),
    ),
  ),
  flow(
    4.15,
    swayPose(
      0,
      -0.06,
      -0.037,
      [14, 0],
      0,
      [12, 0, -18],
      thigh(-0.09, -0.83, 0.25),
      thigh(-0.09, -0.83, 0.25),
    ),
  ),
  flow(
    5.6,
    swayPose(
      -0.055,
      -0.05,
      -0.032,
      [10, 13],
      9,
      [10, 1, -22],
      thigh(-0.13, -0.8, 0.27),
      thigh(-0.07, -0.89, 0.19),
    ),
  ),
  flow(
    6.85,
    swayPose(
      0.008,
      -0.02,
      -0.03,
      [4, 14],
      0,
      [6, 4, -4],
      thigh(-0.07, -0.82, 0.22),
      thigh(-0.12, -0.91, 0.22),
    ),
  ),
  flow(
    7.8,
    swayPose(0.03, 0, -0.029, [1, 7], 0, [2, 3, 0], thigh(-0.07, -0.85, 0.2), thigh(-0.115, -0.9, 0.21)),
  ),
  flow(
    8.85,
    swayPose(
      -0.016,
      -0.02,
      -0.027,
      [2, -2],
      0,
      [1, 0, 0],
      thigh(-0.1, -0.88, 0.22),
      thigh(-0.09, -0.87, 0.21),
    ),
  ),
  flow(9.8, pose(onThighs, { round: 3, head: [3, 0, 0] })),
]

// Mirror the upper body about the centre of the stance, without exchanging the planted feet.
function otherSide(p: Pose, base: Pose) {
  return pose(mirror(p), { legs: base.legs, shift: [2 * base.shift[0] - p.shift[0], p.shift[1]] })
}

const sway: Move = {
  id: 'sway',
  beats: 32,
  cycles: 1,
  alternate: false,
  keys: [
    flow(0, cup),
    flow(0.65, pose(mirror(weighted), { arms: both([-0.025, -0.22, 0.47], 55, inward, up) })),
    flow(1.13, pose(mirror(stride), { arms: both([0, 0.17, 0.53], 73, inward, front) })),
    flow(1.6, pose(mirror(touch), { arms: both([0.085, 0.65, 0.4], 71, [-0.96, 0.28, 0], [0.28, 0.96, 0]) })),
    flow(2.28, pose(mirror(highHorse), { arms: both([0.15, 0.935, 0.13], 63, inward, up) })),
    flow(2.92, pose(mirror(highHorse), { arms: openHigh })),
    flow(3.53, pose(rightHorse, { rise: -0.025, arms: openWide })),
    flow(4.15, pose(rightHorse, { arms: sweepLow })),
    flow(
      4.7,
      pose(rightHorse, { arms: both([0.25, -0.72, 0.4], 61, [0, -0.84, 0.54], [-0.6, -0.4, -0.67]) }),
    ),
    ...sweep.map((k) => flow(5.3 + k.at, k.pose)),
    ...sweep.map((k) => flow(15.9 + k.at, otherSide(k.pose, rightHorse))),
    flow(26.5, onThighs),
    flow(27.33, pose(rightHorse, { arms: both([0.6, -0.46, 0.46], 35, outward, down) })),
    flow(27.94, pose(rightHorse, { arms: both([0.95, 0, 0.19], 30, outward, front) })),
    flow(28.5, pose(mirror(touch), { arms: both([0.9, 0.28, 0.14], 40, [0.94, 0.34, 0], up) })),
    flow(29, pose(mirror(stride), { arms: both([0.66, 0.66, 0.18], 42, [0.71, 0.71, 0], [-0.71, 0.71, 0]) })),
    flow(29.5, pose(mirror(weighted), { arms: both([0.27, 0.91, 0.15], 48, up, inward) })),
    flow(30.1, pose(tall, { arms: both([0.06, 0.72, 0.31], 71, [-0.88, 0.47, 0], [-0.47, -0.88, 0]) })),
    flow(30.58, pose(tall, { arms: both([0.01, 0.23, 0.35], 84, inward, down) })),
    flow(31.13, pose(shoulderWidth, { arms: both([0, -0.29, 0.37], 66, inward, down) })),
  ],
}

// 两手攀足固肾腰. One initial lift, two passes down the back, one final lowering.
const lowPress = pose(soft, { arms: both([0, -0.7, 0.41], 38, [-0.96, 0, 0.28], down) })
const overhead = pose(tall, { arms: both([0.035, 0.978, 0.07], 35, up, front) })
const folded = pose(shoulderWidth, {
  rise: -0.012,
  shift: [0, -0.076],
  bend: [38, 0],
  head: [4, 0, 0],
  arms: both([-0.045, -0.86, 0.47], 38, front, down),
})
const slide = [
  flow(0, overhead),
  flow(0.76, pose(tall, { arms: both([0.12, 0.87, 0.22], 58, [0, 0.96, 0.28], inward) })),
  flow(1.31, pose(tall, { arms: both([0.105, 0.49, 0.4], 78, [-0.81, 0.58, 0], [-0.58, -0.81, 0]) })),
  flow(1.9, pose(tall, { arms: both([0.035, 0.055, 0.36], 86, inward, down) })),
  flow(2.42, pose(tall, { arms: both([-0.065, -0.2, 0.3], 94, [-0.65, -0.76, 0], back) })),
  flow(2.82, pose(tall, { arms: both([0.06, -0.3, 0.19], 83, [-0.52, -0.32, -0.79], [0, 0.93, -0.37]) })),
  flow(3.26, pose(tall, { arms: both([0.11, -0.36, -0.035], 58, [-0.34, -0.46, -0.82], [-0.83, 0.55, 0]) })),
  flow(3.95, pose(tall, { arms: both([-0.085, -0.46, -0.27], 30, [-0.29, -0.95, 0], front) })),
  flow(4.86, pose(shoulderWidth, { arms: both([-0.11, -0.74, -0.27], 24, down, front) })),
  flow(
    5.6,
    pose(shoulderWidth, {
      rise: -0.006,
      shift: [0, -0.044],
      bend: [12, 0],
      arms: both([-0.1, -0.92, -0.13], 18, [0, -0.98, 0.2], front),
    }),
  ),
  flow(
    6.37,
    pose(folded, {
      bend: [26, 0],
      arms: both([0.045, -0.97, 0.085], 29, [0, -0.89, 0.46], [-0.55, 0.36, 0.75]),
    }),
  ),
  flow(
    7.08,
    pose(folded, { bend: [35, 0], arms: both([0.1, -0.93, 0.29], 40, [-0.11, -0.62, 0.78], inward) }),
  ),
  flow(7.85, folded),
  flow(
    8.86,
    pose(folded, { bend: [36, 0], head: [0, 0, 0], arms: both([-0.045, -0.87, 0.45], 38, front, down) }),
  ),
  flow(
    9.65,
    pose(folded, {
      bend: [34, 0],
      head: [0, 0, 0],
      arms: both([0, -0.52, 0.825], 25, [0, -0.21, 0.98], down),
    }),
  ),
  flow(
    10.43,
    pose(folded, {
      bend: [31, 0],
      head: [0, 0, 0],
      arms: both([0.02, 0.14, 0.965], 24, [0, 0.21, 0.98], [0, -0.98, 0.21]),
    }),
  ),
  flow(
    11.29,
    pose(shoulderWidth, {
      rise: -0.004,
      shift: [0, -0.045],
      bend: [21, 0],
      arms: both([0.04, 0.79, 0.56], 31, [0, 0.82, 0.57], [0, -0.57, 0.82]),
    }),
  ),
]

const slideDown: Move = {
  id: 'slide-down',
  beats: 32,
  cycles: 1,
  alternate: false,
  view: 34,
  keys: [
    flow(0, lowPress),
    flow(0.69, pose(soft, { arms: both([0, -0.8, 0.52], 21, front, down) })),
    flow(1.38, pose(shoulderWidth, { arms: both([0.03, -0.13, 0.96], 18, front, down) })),
    flow(2.05, pose(tall, { arms: both([0.04, 0.65, 0.73], 22, [0, 0.65, 0.76], [0, -0.76, 0.65]) })),
    ...slide.map((k) => flow(2.85 + k.at, k.pose)),
    ...slide.map((k) => flow(15.55 + k.at, k.pose)),
    flow(28.25, overhead),
    flow(29, pose(tall, { arms: both([0.04, 0.94, 0.25], 29, up, front) })),
    flow(29.76, pose(tall, { arms: both([0.03, 0.46, 0.86], 23, up, front) })),
    flow(
      30.46,
      pose(shoulderWidth, { arms: both([0.04, -0.21, 0.89], 24, [0, 0.51, 0.86], [0, -0.86, 0.51]) }),
    ),
    flow(31.35, pose(soft, { arms: both([0.04, -0.7, 0.55], 32, front, down) })),
  ],
}

// 攒拳怒目增气力. Keep the wrist near shoulder height. The fingers trace the circle.
const atWaist = arm([0.035, -0.49, 0.16], 19, front, inward, 'fist')
const fists = { L: atWaist, R: atWaist }
const fistStance = pose(horse, { arms: fists })

function thrust(to: Reach, point: Reach, palm: Reach, hand: Hand, twist: number, look: number, nod: number) {
  return pose(fistStance, { twist, head: [nod, 0, look], arms: { L: arm(to, 18, point, palm, hand) } })
}

const punch = [
  flow(0, fistStance),
  flow(0.82, thrust([0, -0.28, 0.56], front, inward, 'fist', 0, 12, 4)),
  flow(1.69, thrust([-0.04, -0.03, 0.92], front, inward, 'fist', -3, 16, 4)),
  flow(2.24, thrust([-0.025, 0, 0.955], front, inward, 'fist', -5, 17, 4)),
  flow(2.63, thrust([0.035, 0.025, 0.978], front, down, 'open', -10, 18, 4)),
  flow(2.99, thrust([0.075, 0.015, 0.975], [0, -0.6, 0.8], [0.75, -0.53, -0.4], 'open', -12, 20, 4)),
  flow(3.34, thrust([0.065, -0.035, 0.969], [0, -0.91, 0.41], outward, 'open', -12, 20, 5)),
  flow(3.74, thrust([0.025, -0.02, 0.963], [-0.94, 0, 0.34], [0.34, 0, 0.94], 'open', -11, 16, 4)),
  flow(4.14, thrust([0.055, 0.02, 0.957], [0, 0.94, 0.34], [0, -0.34, 0.94], 'open', -10, 19, 3)),
  flow(4.54, thrust([0.095, 0, 0.956], [0.94, 0, 0.34], [-0.34, 0, 0.94], 'open', -9, 22, 4)),
  flow(4.94, thrust([0.072, -0.046, 0.96], [0, -0.91, 0.41], [0, 0.41, 0.91], 'open', -8, 20, 5)),
  flow(5.32, thrust([0.055, -0.012, 0.949], front, up, 'fist', -7, 19, 4)),
  flow(5.66, thrust([0.045, 0, 0.926], front, up, 'fist', -5, 17, 4)),
  flow(6.32, thrust([0, -0.26, 0.54], front, [-0.74, 0.67, 0], 'fist', -2, 9, 2)),
]

function punchAt(start: number, side: Side) {
  return punch.map((k) => flow(start + k.at, side === 'R' ? otherSide(k.pose, horse) : k.pose))
}

const slowFist: Move = {
  id: 'slow-fist',
  beats: 32,
  cycles: 1,
  alternate: false,
  view: 18,
  keys: [
    flow(0, lowPress),
    flow(0.55, pose(weighted, { arms: fists })),
    flow(1, pose(stride, { arms: fists })),
    flow(1.45, pose(touch, { arms: fists })),
    ...punchAt(2, 'L'),
    ...punchAt(9, 'R'),
    ...punchAt(16, 'L'),
    ...punchAt(23, 'R'),
    flow(30, fistStance),
    flow(30.5, pose(touch, { arms: fists, legs: { L: { pitch: 13 } } })),
    flow(31, pose(stride, { rise: -0.008, arms: fists })),
    flow(31.5, pose(weighted, { arms: fists })),
  ],
}

// 背后七颠. Press through the toes, keep the crown lifted, then soften the last part of the landing.
const forefoot = pose(together, {
  shift: [0.11, 0.05],
  rise: 0.055,
  arms: both([0.06, -0.99, 0.055], 10, down, inward),
  legs: { L: { pitch: 18 }, R: { pitch: 18 } },
})

const heelDrop: Move = {
  id: 'heel-drop',
  beats: 4,
  cycles: 7,
  alternate: false,
  keys: [
    flow(0, together),
    flow(0.48, pose(together, { shift: [0.11, 0.027] })),
    flow(1.44, forefoot),
    flow(1.97, pose(forefoot, { rise: 0.058 })),
    flow(
      2.76,
      pose(together, { rise: 0.025, shift: [0.11, 0.029], legs: { L: { pitch: 8 }, R: { pitch: 8 } } }),
    ),
    flow(
      3.15,
      pose(together, {
        rise: -0.007,
        shift: [0.11, -0.004],
        arms: both([0.09, -0.97, 0.08], 15, down, inward),
      }),
    ),
    flow(3.66, together),
  ],
}

// 收势. Left palm against the lower abdomen, right palm covering it.
const bellyHands = pose(together, {
  head: [5, 0, 0],
  arms: { L: arm([-0.17, -0.636, 0.27], 29, inward, back), R: arm([-0.17, -0.636, 0.365], 31, inward, back) },
})
const breathIn = pose(bellyHands, {
  rise: 0.004,
  round: -1,
  arms: { L: { to: [-0.17, -0.63, 0.282] }, R: { to: [-0.17, -0.63, 0.377] } },
})

const closing: Move = {
  id: 'closing',
  beats: 16,
  cycles: 1,
  alternate: false,
  keys: [
    settle(0, together),
    flow(1.55, pose(together, { arms: both([0.38, -0.88, 0.04], 24, [0.33, -0.94, 0], back) })),
    flow(3, pose(together, { rise: 0.005, arms: slanted })),
    flow(4.27, pose(together, { arms: gather })),
    flow(
      5.28,
      pose(together, {
        head: [3, 0, 0],
        arms: {
          L: arm([0, -0.58, 0.45], 37, [-0.9, -0.26, 0.34], [-0.33, 0, -0.94]),
          R: arm([0.05, -0.57, 0.54], 39, [-0.9, -0.26, 0.34], [-0.33, 0, -0.94]),
        },
      }),
    ),
    flow(6.55, bellyHands),
    settle(8.55, breathIn),
    settle(10.55, bellyHands),
    settle(12.4, breathIn),
    flow(
      13.6,
      pose(together, { head: [3, 0, 0], arms: both([-0.06, -0.77, 0.32], 29, [-0.67, -0.74, 0], back) }),
    ),
    settle(14.9, together),
  ],
}

export const baduanjin: Routine = {
  id: 'baduanjin',
  stop: 'baduanjin',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [opening, holdSky, archer, singleLift, lookBack, sway, slideDown, slowFist, heelDrop, closing],
}
