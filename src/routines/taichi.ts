import { mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Key, Leg, Move, Pose, Reach, Routine } from '../core/types.ts'

function arm(to: Reach, elbow: number): Arm {
  return { to, elbow, hand: 'open' }
}

function both(to: Reach, elbow: number) {
  return { L: arm(to, elbow), R: arm(to, elbow) }
}

/** Passes through without stopping. */
function flow(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'flow' }
}

const level = -0.024

// 起势
const shoulderFoot: Leg = { to: [0.07, 0], up: 0, turn: 4, pitch: 0 }
const shoulderWidth = pose(stand, { legs: { L: shoulderFoot, R: shoulderFoot } })
const pressedDown = pose(shoulderWidth, {
  rise: level,
  shift: [0, -0.03],
  bend: [3, 0],
  arms: both([0.02, -0.6, 0.48], 32),
})

const commence: Move = {
  id: 'commence',
  beats: 8,
  cycles: 2,
  alternate: false,
  view: 28,
  keys: [
    flow(0, shoulderWidth),
    flow(1.4, pose(shoulderWidth, { rise: 0.004, bend: [-1, 0], arms: both([0.07, -0.7, 0.64], 24) })),
    flow(3, pose(shoulderWidth, { rise: 0.004, bend: [-1, 0], arms: both([0.03, 0.02, 0.92], 30) })),
    flow(4.4, pose(shoulderWidth, { rise: -0.014, shift: [0, -0.015], arms: both([0.03, -0.26, 0.66], 34) })),
    flow(6, pressedDown),
    flow(6.8, pose(pressedDown, { rise: -0.026, arms: both([0.06, -0.68, 0.44], 28) })),
  ],
}

// The stepping forms start with both feet set back, so a forward bow stays centred on the spot.
const backFoot: Leg = { to: [0.02, -0.1], up: 0, turn: 10, pitch: 0 }
const feetTogether = pose(stand, {
  rise: level,
  shift: [0, -0.07],
  legs: { L: backFoot, R: backFoot },
})
const ballArms = both([-0.17, -0.42, 0.52], 48)
/** All the weight on R, the L heel already light. */
const onRight = pose(feetTogether, { shift: [0.085, -0.055], legs: { L: { pitch: 10 } } })
const ballAtRight: Pose['arms'] = {
  L: arm([-0.42, -0.56, 0.46], 34),
  R: arm([-0.16, -0.06, 0.5], 68),
}
const stepOut: Leg = { to: [0.07, 0.05], up: 0.045, turn: 12, pitch: -6 }
const heelAhead: Leg = { to: [0.1, 0.18], up: 0, turn: 14, pitch: -13 }
const frontFoot: Leg = { ...heelAhead, pitch: 0 }
const heelDown = pose(feetTogether, { shift: [0.054, -0.036], legs: { L: heelAhead } })
const rolling = pose(feetTogether, { shift: [0, 0.03], legs: { L: frontFoot } })
const bow = pose(feetTogether, { shift: [-0.075, 0.085], legs: { L: frontFoot } })
const stepBack = pose(feetTogether, { shift: [0.085, -0.055], legs: { L: stepOut } })
const footHome = pose(feetTogether, { shift: [0.035, -0.06] })

// 野马分鬃
const parted: Pose['arms'] = {
  L: arm([0.42, 0.14, 0.8], 24),
  R: arm([0.24, -0.76, 0.16], 38),
}

const horseMane: Move = {
  id: 'horse-mane',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    flow(
      0,
      pose(feetTogether, {
        shift: [0.045, -0.06],
        yaw: -7,
        head: [0, 0, -4],
        arms: { L: arm([-0.28, -0.5, 0.5], 40), R: arm([-0.16, -0.22, 0.54], 58) },
      }),
    ),
    flow(1, pose(onRight, { yaw: -14, head: [2, 0, -8], arms: ballAtRight })),
    flow(1.5, pose(stepBack, { yaw: -9, head: [2, 0, -4], arms: ballAtRight })),
    flow(
      2.1,
      pose(heelDown, {
        yaw: -2,
        arms: { L: arm([-0.34, -0.42, 0.54], 36), R: arm([-0.16, -0.14, 0.52], 60) },
      }),
    ),
    flow(
      3,
      pose(rolling, {
        yaw: 11,
        head: [0, 0, 6],
        arms: { L: arm([-0.06, -0.12, 0.76], 38), R: arm([0.06, -0.52, 0.42], 45) },
      }),
    ),
    flow(4.2, pose(bow, { yaw: 20, head: [0, 0, 14], arms: parted })),
    flow(
      5,
      pose(bow, {
        shift: [-0.08, 0.09],
        yaw: 22,
        head: [0, 0, 15],
        arms: { L: arm([0.45, 0.15, 0.8], 24), R: arm([0.26, -0.78, 0.14], 38) },
      }),
    ),
    flow(
      6,
      pose(heelDown, {
        yaw: 9,
        head: [0, 0, 8],
        arms: { L: arm([0.24, -0.04, 0.72], 40), R: arm([0.2, -0.7, 0.3], 38) },
      }),
    ),
    flow(
      6.5,
      pose(stepBack, {
        yaw: 4,
        head: [0, 0, 3],
        arms: { L: arm([0.08, -0.22, 0.64], 42), R: arm([0.02, -0.58, 0.44], 40) },
      }),
    ),
    flow(7, pose(footHome, { arms: ballArms })),
  ],
}

// 搂膝拗步
const brushKnee: Move = {
  id: 'brush-knee',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 28,
  keys: [
    flow(
      0,
      pose(feetTogether, {
        shift: [0.045, -0.06],
        yaw: -10,
        head: [0, 0, -12],
        arms: { L: arm([-0.24, -0.16, 0.58], 48), R: arm([0.3, -0.64, 0.36], 35) },
      }),
    ),
    flow(
      1,
      pose(onRight, {
        yaw: -18,
        head: [0, 0, -30],
        arms: { L: arm([-0.5, -0.12, 0.5], 50), R: arm([0.76, 0.16, 0.14], 30) },
      }),
    ),
    flow(
      1.5,
      pose(stepBack, {
        yaw: -13,
        head: [0, 0, -18],
        arms: { L: arm([-0.46, -0.3, 0.5], 46), R: arm([0.54, 0.24, 0.24], 45) },
      }),
    ),
    flow(
      2.1,
      pose(heelDown, {
        yaw: -6,
        head: [0, 0, -5],
        arms: { L: arm([-0.32, -0.54, 0.46], 40), R: arm([0.2, 0.18, 0.36], 50) },
      }),
    ),
    flow(
      3,
      pose(rolling, {
        yaw: 1,
        bend: [4, 0],
        arms: { L: arm([-0.02, -0.76, 0.42], 34), R: arm([0.1, 0.08, 0.64], 40) },
      }),
    ),
    flow(
      4.2,
      pose(bow, {
        yaw: 6,
        head: [0, 0, -4],
        arms: { L: arm([0.24, -0.77, 0.22], 38), R: arm([0.02, 0, 0.93], 28) },
      }),
    ),
    flow(
      5,
      pose(bow, {
        shift: [-0.08, 0.09],
        yaw: 8,
        head: [0, 0, -5],
        arms: { L: arm([0.26, -0.78, 0.2], 38), R: arm([0.02, 0.01, 0.95], 28) },
      }),
    ),
    flow(
      6,
      pose(heelDown, {
        yaw: 3,
        head: [0, 0, -2],
        arms: { L: arm([0.16, -0.7, 0.34], 40), R: arm([-0.06, -0.08, 0.78], 38) },
      }),
    ),
    flow(
      6.5,
      pose(stepBack, {
        yaw: 1,
        arms: { L: arm([0, -0.58, 0.44], 44), R: arm([-0.1, -0.24, 0.66], 42) },
      }),
    ),
    flow(7, pose(footHome, { arms: ballArms })),
  ],
}

// 倒卷肱. The feet start forward and one reaches back.
const monkeyFoot: Leg = { to: [0.02, 0.05], up: 0, turn: 8, pitch: 0 }
const monkeyFeet = pose(stand, {
  rise: level,
  shift: [0, 0.07],
  legs: { L: monkeyFoot, R: monkeyFoot },
})
const toeBehind: Leg = { to: [0.06, -0.17], up: 0, turn: 14, pitch: 17 }
const footBehind: Leg = { ...toeBehind, pitch: 0 }
const legPassing: Leg = { to: [0.05, -0.04], up: 0.045, turn: 10, pitch: 10 }

const repulseMonkey: Move = {
  id: 'repulse-monkey',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 28,
  keys: [
    flow(
      0,
      pose(monkeyFeet, {
        shift: [0.045, 0.08],
        twist: -10,
        head: [0, 0, -12],
        arms: { L: arm([-0.08, -0.12, 0.74], 38), R: arm([0.24, -0.66, 0.18], 36) },
      }),
    ),
    flow(
      1,
      pose(monkeyFeet, {
        shift: [0.08, 0.085],
        yaw: -4,
        twist: -20,
        head: [0, 0, -36],
        arms: { L: arm([0.04, -0.07, 0.92], 30), R: arm([0.8, -0.02, 0.06], 25) },
        legs: { L: { pitch: 10 } },
      }),
    ),
    flow(
      1.5,
      pose(monkeyFeet, {
        shift: [0.085, 0.085],
        yaw: -3,
        twist: -15,
        head: [0, 0, -20],
        arms: { L: arm([0.05, -0.08, 0.88], 32), R: arm([0.52, 0.2, 0.24], 45) },
        legs: { L: legPassing },
      }),
    ),
    flow(
      2.1,
      pose(monkeyFeet, {
        shift: [0.055, 0.035],
        twist: -8,
        head: [0, 0, -6],
        arms: { L: arm([0, -0.1, 0.78], 34), R: arm([0.18, 0.16, 0.38], 48) },
        legs: { L: toeBehind },
      }),
    ),
    flow(
      3,
      pose(monkeyFeet, {
        shift: [0, -0.05],
        twist: 3,
        arms: { L: arm([0.04, -0.36, 0.5], 28), R: arm([0, 0.1, 0.66], 40) },
        legs: { L: footBehind },
      }),
    ),
    flow(
      4.2,
      pose(monkeyFeet, {
        shift: [-0.06, -0.085],
        yaw: 4,
        twist: 8,
        head: [0, 0, -8],
        arms: { L: arm([0.12, -0.52, 0.14], 14), R: arm([0.03, 0, 0.92], 28) },
        legs: { L: footBehind },
      }),
    ),
    flow(
      5,
      pose(monkeyFeet, {
        shift: [-0.065, -0.09],
        yaw: 5,
        twist: 9,
        head: [0, 0, -9],
        arms: { L: arm([0.13, -0.53, 0.13], 14), R: arm([0.03, 0.01, 0.94], 28) },
        legs: { L: footBehind },
      }),
    ),
    flow(
      6,
      pose(monkeyFeet, {
        shift: [0.05, 0.03],
        twist: 2,
        arms: { L: arm([0, -0.5, 0.42], 36), R: arm([-0.08, -0.08, 0.78], 38) },
        legs: { L: toeBehind },
      }),
    ),
    flow(
      6.5,
      pose(monkeyFeet, {
        shift: [0.085, 0.08],
        arms: { L: arm([-0.12, -0.46, 0.5], 44), R: arm([-0.12, -0.26, 0.64], 42) },
        legs: { L: legPassing },
      }),
    ),
    flow(7, pose(monkeyFeet, { shift: [0.03, 0.08], arms: ballArms })),
  ],
}

// 揽雀尾: 掤, 捋, 挤, 按
const wardOff: Pose['arms'] = { L: arm([-0.28, -0.08, 0.66], 72), R: arm([0.24, -0.76, 0.16], 38) }
const pressing: Pose['arms'] = { L: arm([-0.3, -0.13, 0.76], 70), R: arm([-0.27, -0.16, 0.6], 58) }

const birdsTail: Move = {
  id: 'birds-tail',
  beats: 16,
  cycles: 2,
  alternate: true,
  view: 28,
  keys: [
    flow(
      0,
      pose(feetTogether, {
        shift: [0.045, -0.06],
        yaw: -7,
        head: [0, 0, -4],
        arms: { L: arm([-0.28, -0.5, 0.5], 40), R: arm([-0.16, -0.22, 0.54], 58) },
      }),
    ),
    flow(1, pose(onRight, { yaw: -14, head: [2, 0, -8], arms: ballAtRight })),
    flow(1.5, pose(stepBack, { yaw: -9, head: [2, 0, -4], arms: ballAtRight })),
    flow(
      2.1,
      pose(heelDown, {
        yaw: -2,
        arms: { L: arm([-0.38, -0.32, 0.54], 45), R: arm([-0.12, -0.2, 0.5], 58) },
      }),
    ),
    flow(3.2, pose(bow, { yaw: 13, head: [0, 0, 5], arms: wardOff })),
    flow(
      4.1,
      pose(bow, {
        shift: [-0.08, 0.09],
        yaw: 20,
        head: [0, 0, 10],
        arms: { L: arm([0.16, 0.08, 0.86], 36), R: arm([-0.34, -0.12, 0.72], 36) },
      }),
    ),
    flow(
      5,
      pose(heelDown, {
        shift: [0.042, -0.034],
        yaw: -8,
        head: [2, 0, -2],
        arms: { L: arm([-0.34, -0.42, 0.52], 40), R: arm([0.08, -0.62, 0.38], 36) },
        legs: { L: { pitch: 0 } },
      }),
    ),
    flow(
      5.8,
      pose(heelDown, {
        shift: [0.05, -0.036],
        yaw: -16,
        head: [0, 0, -16],
        arms: { L: arm([-0.42, -0.16, 0.5], 60), R: arm([0.5, -0.26, 0.42], 36) },
        legs: { L: { pitch: 0 } },
      }),
    ),
    flow(
      6.6,
      pose(rolling, {
        shift: [0.03, -0.02],
        yaw: -5,
        arms: { L: arm([-0.3, -0.04, 0.56], 70), R: arm([-0.12, -0.02, 0.42], 60) },
      }),
    ),
    flow(7.8, pose(bow, { yaw: 9, head: [0, 0, 3], arms: pressing })),
    flow(
      8.4,
      pose(bow, {
        shift: [-0.08, 0.09],
        yaw: 10,
        head: [0, 0, 3],
        arms: { L: arm([-0.3, -0.12, 0.79], 70), R: arm([-0.27, -0.15, 0.63], 58) },
      }),
    ),
    flow(9.1, pose(rolling, { yaw: 6, arms: both([0.05, -0.09, 0.8], 36) })),
    flow(10.3, pose(heelDown, { yaw: 1, bend: [-1, 0], arms: both([0.06, -0.3, 0.4], 32) })),
    flow(11.4, pose(rolling, { yaw: 3, arms: both([0.03, -0.24, 0.6], 34) })),
    flow(12.9, pose(bow, { yaw: 8, arms: both([0.07, -0.01, 0.92], 30) })),
    flow(13.6, pose(bow, { shift: [-0.08, 0.09], yaw: 9, arms: both([0.07, 0, 0.94], 30) })),
    flow(14.5, pose(heelDown, { yaw: 3, arms: both([-0.03, -0.14, 0.72], 40) })),
    flow(15, pose(stepBack, { yaw: 1, arms: both([-0.1, -0.3, 0.6], 45) })),
    flow(15.5, pose(footHome, { arms: ballArms })),
  ],
}

// 云手. The second half of the cycle is the first half mirrored.
const wideFoot: Leg = { to: [0.18, 0], up: 0, turn: 8, pitch: 0 }
const cloudStance = pose(stand, {
  rise: -0.034,
  shift: [0, -0.03],
  legs: { L: wideFoot, R: wideFoot },
})
const cloudToLeft: Key[] = [
  flow(
    0,
    pose(cloudStance, {
      shift: [0.045, -0.03],
      twist: -9,
      head: [0, 0, 0],
      arms: { L: arm([-0.4, 0.12, 0.56], 40), R: arm([0.5, -0.36, 0.44], 32) },
    }),
  ),
  flow(
    1,
    pose(cloudStance, {
      shift: [-0.03, -0.03],
      twist: 5,
      head: [0, 0, 3],
      arms: { L: arm([-0.16, 0.24, 0.64], 42), R: arm([0.12, -0.66, 0.42], 34) },
    }),
  ),
  flow(
    2,
    pose(cloudStance, {
      shift: [-0.072, -0.03],
      yaw: 3,
      twist: 16,
      head: [0, 0, 11],
      arms: { L: arm([0.24, 0.2, 0.7], 42), R: arm([-0.26, -0.58, 0.46], 34) },
    }),
  ),
  flow(
    3,
    pose(cloudStance, {
      shift: [-0.082, -0.03],
      yaw: 4,
      twist: 20,
      head: [0, 0, 14],
      arms: { L: arm([0.56, 0.08, 0.62], 40), R: arm([-0.42, -0.26, 0.52], 38) },
    }),
  ),
]

const cloudHands: Move = {
  id: 'cloud-hands',
  beats: 8,
  cycles: 6,
  alternate: false,
  keys: [...cloudToLeft, ...cloudToLeft.map((k) => flow(k.at + 4, mirror(k.pose)))],
}

// 十字手
const crossStance = pose(shoulderWidth, { rise: level, shift: [0, -0.025] })
const crossed: Pose['arms'] = { L: arm([-0.42, -0.08, 0.48], 45), R: arm([-0.42, -0.08, 0.61], 45) }

const crossHands: Move = {
  id: 'cross-hands',
  beats: 8,
  cycles: 2,
  alternate: false,
  keys: [
    flow(0, pose(crossStance, { rise: -0.02, arms: both([0.22, 0.02, 0.76], 45) })),
    flow(1.2, pose(crossStance, { rise: -0.018, bend: [-2, 0], arms: both([0.9, -0.14, 0.26], 45) })),
    flow(2.2, pose(crossStance, { rise: -0.028, bend: [1, 0], arms: both([0.56, -0.68, 0.3], 40) })),
    flow(
      3.2,
      pose(crossStance, {
        bend: [4, 0],
        head: [3, 0, 0],
        arms: { L: arm([-0.2, -0.68, 0.46], 36), R: arm([-0.2, -0.68, 0.54], 36) },
      }),
    ),
    flow(
      4.2,
      pose(crossStance, {
        rise: -0.025,
        bend: [2, 0],
        arms: { L: arm([-0.4, -0.4, 0.47], 40), R: arm([-0.4, -0.4, 0.6], 40) },
      }),
    ),
    flow(5.3, pose(crossStance, { rise: -0.018, arms: crossed })),
    flow(
      6.7,
      pose(crossStance, {
        rise: -0.015,
        bend: [-1.5, 0],
        arms: { L: arm([-0.42, -0.06, 0.52], 48), R: arm([-0.42, -0.06, 0.65], 48) },
      }),
    ),
  ],
}

// 收势. A cycle ends on its first pose, so each one starts and rests with the arms down.
const closing: Move = {
  id: 'close',
  beats: 8,
  cycles: 2,
  alternate: false,
  keys: [
    flow(0, stand),
    flow(
      0.9,
      pose(stand, {
        arms: { L: arm([-0.2, -0.66, 0.46], 34), R: arm([-0.2, -0.66, 0.56], 34) },
      }),
    ),
    flow(1.9, pose(stand, { rise: 0.004, arms: crossed })),
    flow(2.8, pose(stand, { rise: 0.004, bend: [-1, 0], arms: both([0, -0.04, 0.74], 36) })),
    flow(4.2, pose(stand, { rise: -0.008, bend: [2, 0], arms: both([0.03, -0.5, 0.56], 32) })),
    flow(5.6, pose(stand, { rise: -0.004, arms: both([0.14, -0.88, 0.26], 20) })),
    flow(6.6, pose(stand, { rise: 0.004 })),
  ],
}

export const taichi: Routine = {
  id: 'taichi',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [commence, horseMane, brushKnee, repulseMonkey, birdsTail, cloudHands, crossHands, closing],
}
