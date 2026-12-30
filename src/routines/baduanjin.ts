import { pose, stand } from '../core/pose.ts'
import type { Arm, Hand, Key, Leg, Move, Pose, Reach, Routine } from '../core/types.ts'

function arm(to: Reach, elbow: number, hand: Hand = 'open'): Arm {
  return { to, elbow, hand }
}

function both(to: Reach, elbow: number, hand: Hand = 'open') {
  return { L: arm(to, elbow, hand), R: arm(to, elbow, hand) }
}

/** Passes through without stopping. */
function flow(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'flow' }
}

/** Slows into the pose and out of it. */
function settle(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'settle' }
}

const shoulderFoot: Leg = { to: [0.07, 0], up: 0, turn: 4, pitch: 0 }
const shoulderWidth = pose(stand, { legs: { L: shoulderFoot, R: shoulderFoot } })
const tall = pose(shoulderWidth, { rise: 0.007, bend: [-1, 0] })
const soft = pose(shoulderWidth, { rise: -0.02, shift: [0, -0.02], bend: [3, 0] })

const cupped = both([-0.2, -0.62, 0.44], 38)
const cup = pose(soft, { arms: cupped, head: [3, 0, 0] })
const slantedArms = both([0.69, -0.7, 0.05], 55)

// 预备势. The feet start together off centre, so the step to the left ends centred.
const together = pose(stand, {
  shift: [0.11, 0],
  legs: { L: { to: [-0.15, 0], turn: 4 }, R: { to: [0.07, 0], turn: 4 } },
})
const pushOff = pose(together, { shift: [0.155, 0], rise: -0.006, legs: { L: { pitch: 13 } } })
const stepping = pose(together, {
  shift: [0.16, 0],
  rise: -0.016,
  legs: { L: { to: [-0.03, 0.01], up: 0.045, pitch: 6 } },
})
const landed = pose(shoulderWidth, { shift: [0.07, 0], rise: -0.012 })
const ball = pose(soft, { rise: -0.022, arms: both([-0.17, -0.55, 0.52], 48) })

const opening: Move = {
  id: 'opening',
  beats: 16,
  cycles: 1,
  alternate: false,
  keys: [
    settle(0, together),
    settle(1, pose(together, { rise: 0.004, bend: [-1, 0] })),
    flow(2, pushOff),
    flow(2.6, stepping),
    flow(3.3, landed),
    flow(5, shoulderWidth),
    flow(7, pose(tall, { arms: both([0.38, -0.89, 0.02], 20) })),
    flow(9, pose(tall, { arms: slantedArms })),
    flow(11, pose(shoulderWidth, { rise: -0.006, arms: both([0.34, -0.72, 0.5], 40) })),
    settle(13, ball),
    settle(14, pose(ball, { rise: -0.017, arms: both([-0.155, -0.54, 0.535], 51) })),
    flow(
      14.6,
      pose(landed, { shift: [0.15, 0], arms: both([0.02, -0.75, 0.4], 32), legs: { L: { pitch: 18 } } }),
    ),
    flow(15.1, pose(stepping, { arms: both([0.16, -0.9, 0.2], 18) })),
    flow(15.6, pose(together, { shift: [0.13, 0] })),
  ],
}

// 两手托天理三焦
const interlaced = pose(cup, { arms: both([-0.235, -0.62, 0.44], 40) })
const skyPress = pose(tall, { arms: both([-0.24, 0.945, 0.05], 55) })

const holdSky: Move = {
  id: 'hold-sky',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    settle(0, interlaced),
    flow(1, pose(shoulderWidth, { rise: -0.008, arms: both([-0.235, -0.12, 0.43], 55) })),
    flow(1.6, pose(shoulderWidth, { arms: both([-0.235, 0.27, 0.45], 72), head: [-3, 0, 0] })),
    flow(2.2, pose(tall, { arms: both([-0.24, 0.64, 0.36], 72), head: [-8, 0, 0] })),
    flow(3, skyPress),
    settle(4.6, pose(tall, { rise: 0.009, bend: [-2, 0], arms: both([-0.24, 0.965, 0.03], 50) })),
    flow(5.4, pose(tall, { arms: both([0.44, 0.86, 0.1], 65) })),
    flow(6, pose(shoulderWidth, { rise: -0.014, arms: both([0.95, 0.04, 0.16], 70) })),
    flow(6.5, pose(shoulderWidth, { rise: -0.01, arms: both([0.72, -0.6, 0.2], 50) })),
    settle(7.4, cup),
  ],
}

// 左右开弓似射雕
const homeFoot: Leg = { to: [0.02, 0], up: 0, turn: 8, pitch: 0 }
const home = pose(stand, { legs: { L: homeFoot, R: homeFoot } })
const bowStance = pose(home, {
  rise: -0.038,
  shift: [-0.145, -0.045],
  legs: { L: { to: [0.31, 0], turn: 14 } },
})
const crossed = pose(bowStance, {
  rise: -0.046,
  shift: [-0.005, -0.02],
  arms: { L: arm([-0.42, -0.14, 0.53], 42), R: arm([-0.42, -0.14, 0.4], 42) },
})
const nocked = pose(bowStance, {
  rise: -0.034,
  shift: [-0.085, -0.03],
  head: [0, 0, 22],
  arms: { L: arm([-0.12, -0.09, 0.56], 40), R: arm([-0.4, -0.1, 0.42], 60, 'fist') },
})
const drawing = pose(bowStance, {
  shift: [-0.13, -0.04],
  head: [0, 0, 45],
  arms: { L: arm([0.62, 0, 0.5], 30), R: arm([-0.12, -0.03, 0.42], 82, 'fist') },
})
const drawn = pose(bowStance, {
  head: [0, 0, 55],
  arms: { L: arm([0.97, 0.03, 0.12], 25), R: arm([0.13, 0, 0.32], 88, 'fist') },
})
const opened = pose(bowStance, {
  rise: -0.044,
  shift: [-0.05, -0.02],
  head: [0, 0, -30],
  arms: { L: arm([0.93, 0, 0.2], 25), R: arm([0.92, 0.06, 0.24], 30) },
})
const homeCup = pose(home, { rise: -0.012, bend: [2, 0], arms: cupped, head: [3, 0, 0] })

const archer: Move = {
  id: 'archer',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    settle(0, homeCup),
    flow(
      0.4,
      pose(homeCup, { shift: [0.08, 0], arms: both([-0.27, -0.46, 0.48], 40), legs: { L: { pitch: 13 } } }),
    ),
    flow(
      0.75,
      pose(home, {
        rise: -0.03,
        shift: [0.085, 0],
        arms: { L: arm([-0.36, -0.28, 0.53], 42), R: arm([-0.36, -0.28, 0.42], 42) },
        legs: { L: { to: [0.18, 0.01], up: 0.05, pitch: 4 } },
      }),
    ),
    flow(1.1, crossed),
    flow(1.7, nocked),
    flow(2.1, drawing),
    settle(2.8, drawn),
    settle(
      4.1,
      pose(drawn, {
        rise: -0.034,
        bend: [-1.5, 0],
        arms: { L: { to: [0.985, 0.04, 0.09] }, R: { to: [0.17, 0.01, 0.3] } },
      }),
    ),
    flow(
      4.6,
      pose(drawn, {
        rise: -0.042,
        shift: [-0.1, -0.03],
        head: [0, 0, 10],
        arms: { R: arm([0.42, 0.3, 0.52], 55) },
      }),
    ),
    flow(5.1, opened),
    flow(
      5.5,
      pose(opened, {
        rise: -0.038,
        shift: [0.06, 0],
        head: [0, 0, -20],
        arms: { L: { to: [0.84, -0.34, 0.24] }, R: { to: [0.84, -0.28, 0.28] } },
        legs: { L: { pitch: 13 } },
      }),
    ),
    flow(
      5.85,
      pose(home, {
        rise: -0.024,
        shift: [0.095, 0],
        head: [0, 0, -6],
        arms: both([0.66, -0.58, 0.32], 30),
        legs: { L: { to: [0.15, 0.01], up: 0.05, pitch: 6 } },
      }),
    ),
    flow(6.3, pose(home, { rise: -0.012, shift: [0.05, 0], arms: both([0.25, -0.72, 0.42], 32) })),
    settle(7.3, homeCup),
  ],
}

// 调理脾胃须单举
const lifted = pose(tall, {
  arms: { L: arm([0.02, 0.92, 0.08], 65), R: arm([0.22, -0.86, 0.14], 42) },
})

const singleLift: Move = {
  id: 'single-lift',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    settle(0, cup),
    flow(
      1,
      pose(shoulderWidth, {
        rise: -0.008,
        arms: { L: arm([-0.24, -0.08, 0.45], 50), R: arm([-0.2, -0.52, 0.42], 45) },
      }),
    ),
    flow(
      1.8,
      pose(shoulderWidth, { arms: { L: arm([-0.17, 0.42, 0.46], 68), R: arm([0.02, -0.7, 0.38], 48) } }),
    ),
    flow(3, lifted),
    settle(
      4.9,
      pose(lifted, {
        rise: 0.009,
        bend: [-2, 0],
        arms: { L: { to: [0.02, 0.95, 0.06] }, R: { to: [0.22, -0.89, 0.12] } },
      }),
    ),
    flow(
      5.7,
      pose(shoulderWidth, { arms: { L: arm([-0.15, 0.44, 0.46], 66), R: arm([0.06, -0.76, 0.34], 45) } }),
    ),
    flow(
      6.3,
      pose(shoulderWidth, {
        rise: -0.01,
        arms: { L: arm([-0.23, -0.04, 0.45], 50), R: arm([-0.17, -0.6, 0.42], 40) },
      }),
    ),
    settle(7.2, cup),
  ],
}

// 五劳七伤往后瞧
const pressing = pose(soft, { arms: both([0.22, -0.74, 0.2], 40) })
const lookedBack = pose(tall, {
  bend: [-2, 0],
  head: [0, 0, 55],
  arms: both([0.68, -0.7, -0.16], 50),
})

const lookBack: Move = {
  id: 'look-back',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    settle(0, pressing),
    flow(1, pose(tall, { arms: both([0.2, -0.96, 0.03], 12) })),
    flow(2, pose(tall, { head: [0, 0, 27], arms: both([0.45, -0.86, -0.06], 15) })),
    flow(3.2, lookedBack),
    settle(5, pose(lookedBack, { rise: 0.009, bend: [-3, 0], arms: both([0.7, -0.68, -0.2], 50) })),
    flow(6, pose(shoulderWidth, { rise: -0.013, head: [0, 0, 18], arms: both([0.48, -0.82, 0.04], 45) })),
    settle(7.2, pressing),
  ],
}

// 摇头摆尾去心火. The hands stay on the thighs while the trunk sways over the planted feet.
const wideFoot: Leg = { to: [0.27, 0], up: 0, turn: 16, pitch: 0 }
const horse = pose(stand, { rise: -0.066, shift: [0, -0.05], legs: { L: wideFoot, R: wideFoot } })
const onThighs = arm([0.055, -0.895, 0.302], 62)
const seatedHorse = pose(horse, { bend: [15, 0], arms: { L: onThighs, R: onThighs } })
const upright = pose(horse, {
  rise: -0.062,
  bend: [10, 0],
  arms: both([0.043, -0.895, 0.27], 62),
})

const sway: Move = {
  id: 'sway',
  beats: 16,
  cycles: 2,
  alternate: true,
  keys: [
    flow(0, pose(horse, { rise: -0.062, arms: both([-0.21, -0.2, 0.46], 50) })),
    flow(0.7, pose(horse, { rise: -0.044, shift: [0, -0.03], arms: both([-0.1, 0.5, 0.5], 70) })),
    settle(1.6, pose(horse, { rise: -0.04, shift: [0, -0.02], arms: both([0.3, 0.82, 0.16], 72) })),
    flow(2.4, pose(horse, { rise: -0.052, bend: [4, 0], arms: both([0.86, 0.02, 0.28], 45) })),
    settle(3.6, seatedHorse),
    settle(
      5.4,
      pose(horse, {
        rise: -0.064,
        shift: [0.065, -0.05],
        bend: [8, -18],
        head: [2, 0, 0],
        arms: { L: arm([-0.011, -0.931, 0.203], 60), R: arm([0.084, -0.842, 0.321], 72) },
      }),
    ),
    flow(
      7.2,
      pose(horse, {
        shift: [0.065, -0.05],
        bend: [12, -12],
        twist: -12,
        head: [12, 0, -14],
        arms: { L: arm([0.056, -0.922, 0.155], 60), R: arm([-0.007, -0.857, 0.403], 72) },
      }),
    ),
    flow(
      9,
      pose(horse, {
        bend: [14, 0],
        head: [12, 0, 0],
        arms: both([0.055, -0.9, 0.299], 64),
      }),
    ),
    flow(
      11,
      pose(horse, {
        shift: [-0.065, -0.05],
        bend: [8, 14],
        twist: 8,
        head: [8, 0, 10],
        arms: { L: arm([0.03, -0.867, 0.372], 72), R: arm([0.027, -0.916, 0.165], 60) },
      }),
    ),
    flow(
      12,
      pose(upright, {
        shift: [0.01, -0.05],
        bend: [10, 7],
        arms: { L: arm([0.058, -0.852, 0.27], 66), R: arm([0.018, -0.909, 0.265], 62) },
      }),
    ),
    flow(13.2, upright),
    settle(14.6, pose(seatedHorse, { bend: [13, 0], head: [4, 0, 0] })),
  ],
}

// 两手攀足固肾腰
const overhead = pose(tall, { arms: both([0.03, 0.965, 0.06], 35) })
const folded = pose(shoulderWidth, {
  rise: -0.045,
  shift: [0, -0.1],
  bend: [38, 0],
  head: [6, 0, 0],
  arms: both([-0.08, -0.79, 0.57], 40),
})

const slideDown: Move = {
  id: 'slide-down',
  beats: 16,
  cycles: 2,
  alternate: false,
  view: 30,
  keys: [
    flow(0, pose(shoulderWidth, { arms: both([0.06, 0.02, 0.96], 20) })),
    settle(1.2, overhead),
    flow(2, pose(tall, { arms: both([-0.02, 0.56, 0.46], 75) })),
    flow(2.6, pose(shoulderWidth, { arms: both([-0.14, 0.18, 0.44], 80) })),
    flow(3.4, pose(shoulderWidth, { rise: -0.006, arms: both([-0.16, -0.2, 0.4], 80) })),
    flow(4.2, pose(tall, { arms: both([0.2, -0.24, 0.1], 82) })),
    flow(5, pose(tall, { bend: [-2, 0], arms: both([0.02, -0.42, -0.36], 70) })),
    flow(6.6, pose(shoulderWidth, { arms: both([-0.05, -0.75, -0.3], 45) })),
    flow(
      7.7,
      pose(shoulderWidth, {
        rise: -0.02,
        shift: [0, -0.05],
        bend: [14, 0],
        arms: both([0.02, -0.92, -0.14], 25),
      }),
    ),
    flow(
      8.5,
      pose(folded, { rise: -0.036, shift: [0, -0.08], bend: [29, 0], arms: both([0.16, -0.94, 0.16], 25) }),
    ),
    settle(9.4, folded),
    settle(10.2, pose(folded, { bend: [35, 0], head: [0, 0, 0], arms: both([-0.08, -0.85, 0.47], 40) })),
    flow(
      11.2,
      pose(folded, {
        rise: -0.034,
        shift: [0, -0.085],
        bend: [32, 0],
        head: [0, 0, 0],
        arms: both([0.02, 0.15, 0.95], 25),
      }),
    ),
    flow(
      12.3,
      pose(shoulderWidth, {
        rise: -0.016,
        shift: [0, -0.05],
        bend: [18, 0],
        arms: both([0.03, 0.74, 0.6], 30),
      }),
    ),
    settle(13.5, overhead),
    flow(14.4, pose(tall, { arms: both([0.05, 0.7, 0.66], 30) })),
    flow(15.2, pose(shoulderWidth, { arms: both([0.06, 0.24, 0.93], 25) })),
  ],
}

// 攒拳怒目增气力
const horseFoot: Leg = { to: [0.195, 0], up: 0, turn: 14, pitch: 0 }
const fistStance = pose(stand, {
  rise: -0.044,
  shift: [0, -0.05],
  bend: [3, 0],
  legs: { L: horseFoot, R: horseFoot },
  arms: both([0.05, -0.47, 0.14], 14, 'fist'),
})

function thrust(to: Reach, hand: Hand, twist: number) {
  return pose(fistStance, { twist, head: [6, 0, 14], arms: { L: arm(to, 24, hand) } })
}

const slowFist: Move = {
  id: 'slow-fist',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 30,
  keys: [
    settle(0, fistStance),
    flow(1, thrust([0.04, -0.3, 0.6], 'fist', 2)),
    flow(2.2, thrust([0.04, -0.04, 0.92], 'fist', -3)),
    flow(3.2, thrust([0.08, -0.03, 0.97], 'fist', -12)),
    flow(3.9, thrust([0.1, -0.03, 0.97], 'open', -14)),
    flow(4.4, thrust([0.1, -0.2, 0.93], 'open', -14)),
    flow(4.75, thrust([-0.05, -0.05, 0.95], 'open', -14)),
    flow(5.1, thrust([0.1, 0.1, 0.94], 'open', -14)),
    flow(5.45, thrust([0.25, -0.05, 0.92], 'open', -13)),
    flow(5.8, thrust([0.1, -0.14, 0.92], 'fist', -11)),
    flow(6.3, thrust([0.05, -0.22, 0.76], 'fist', -4)),
    settle(7.3, pose(fistStance, { rise: -0.04 })),
  ],
}

// 背后七颠. The weight moves over the balls of the feet before the heels leave the floor.
const forefoot = pose(stand, {
  shift: [0, 0.055],
  rise: 0.062,
  bend: [-1, 0],
  arms: both([0.19, -0.97, 0.05], 10),
  legs: { L: { pitch: 21 }, R: { pitch: 21 } },
})

const heelDrop: Move = {
  id: 'heel-drop',
  beats: 4,
  cycles: 7,
  alternate: false,
  keys: [
    settle(0, stand),
    flow(1, forefoot),
    flow(1.8, pose(forefoot, { rise: 0.063 })),
    settle(3, pose(stand, { rise: -0.012, arms: both([0.22, -0.94, 0.1], 16) })),
  ],
}

// 收势
const bellyHands = pose(stand, {
  rise: -0.004,
  head: [4, 0, 0],
  arms: { L: arm([-0.28, -0.62, 0.38], 40), R: arm([-0.3, -0.59, 0.47], 42) },
})
const breathIn = pose(bellyHands, {
  rise: 0.004,
  bend: [-1.5, 0],
  arms: { L: { to: [-0.28, -0.61, 0.4] }, R: { to: [-0.3, -0.58, 0.49] } },
})

const closing: Move = {
  id: 'closing',
  beats: 16,
  cycles: 1,
  alternate: false,
  keys: [
    settle(0, stand),
    flow(3.2, pose(stand, { rise: 0.005, bend: [-1, 0], arms: slantedArms })),
    flow(5, pose(stand, { arms: both([0.32, -0.72, 0.5], 40) })),
    settle(7, bellyHands),
    settle(8.7, breathIn),
    settle(10.4, bellyHands),
    settle(11.6, breathIn),
    flow(13, pose(stand, { arms: both([0.04, -0.84, 0.32], 24) })),
    settle(14.4, stand),
  ],
}

export const baduanjin: Routine = {
  id: 'baduanjin',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [opening, holdSky, archer, singleLift, lookBack, sway, slideDown, slowFist, heelDrop, closing],
}
