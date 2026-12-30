import { pose, stand } from '../core/pose.ts'
import type { Arm, Hand, Key, Move, Reach, Routine } from '../core/types.ts'

function arm(to: Reach, elbow: number, hand: Hand): Arm {
  return { to, elbow, hand }
}
function both(to: Reach, elbow: number, hand: Hand) {
  return { L: arm(to, elbow, hand), R: arm(to, elbow, hand) }
}

const outside = both([0.5, -0.54, 0.36], 36, 'open')
const foot = { to: [0.055, 0] as const, turn: 6 }
const ready = pose(stand, { legs: { L: foot, R: foot }, arms: both([0.2, -0.95, 0.12], 14, 'open') })

const clawsLow = pose(ready, {
  rise: -0.014,
  bend: [4, 0],
  head: [16, 0, 0],
  arms: both([-0.08, -0.55, 0.46], 46, 'open'),
})
const clawsHigh = pose(ready, {
  rise: 0.006,
  bend: [-2, 0],
  head: [-8, 0, 0],
  arms: both([0.12, 0.94, 0.16], 68, 'open'),
})
const tigerLift: Move = {
  id: 'tiger-lift',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: [
    { at: 0, pose: clawsLow, ease: 'settle' },
    {
      at: 0.4,
      pose: pose(clawsLow, { rise: -0.018, arms: both([-0.1, -0.52, 0.44], 40, 'fist') }),
      ease: 'settle',
    },
    {
      at: 1.3,
      pose: pose(ready, { bend: [2, 0], head: [8, 0, 0], arms: both([-0.08, -0.22, 0.4], 30, 'fist') }),
      ease: 'flow',
    },
    {
      at: 2,
      pose: pose(ready, { head: [0, 0, 0], arms: both([0.02, 0.12, 0.42], 34, 'open') }),
      ease: 'flow',
    },
    { at: 3, pose: clawsHigh, ease: 'settle' },
    { at: 3.5, pose: clawsHigh, ease: 'settle' },
    { at: 4, pose: pose(clawsHigh, { arms: both([0.1, 0.86, 0.18], 72, 'fist') }), ease: 'settle' },
    {
      at: 5.4,
      pose: pose(ready, {
        rise: -0.008,
        bend: [2, 0],
        head: [2, 0, 0],
        arms: both([0.02, 0.06, 0.42], 26, 'fist'),
      }),
      ease: 'settle',
    },
    {
      at: 6.2,
      pose: pose(clawsLow, { rise: -0.022, head: [10, 0, 0], arms: both([-0.06, -0.28, 0.46], 58, 'open') }),
      ease: 'flow',
    },
    { at: 7, pose: clawsLow, ease: 'settle' },
    { at: 7.5, pose: clawsLow, ease: 'settle' },
  ],
}

const fistsAtShoulders = both([0.06, 0.04, 0.3], 26, 'fist')
const prowl = pose(ready, {
  rise: -0.026,
  shift: [0, -0.07],
  bend: [24, 0],
  head: [-6, 0, 0],
  arms: both([0.08, -0.93, 0.3], 34, 'open'),
})
const rearing = pose(ready, {
  shift: [0.075, 0.01],
  rise: -0.016,
  bend: [-2, 0],
  head: [-6, 0, 4],
  arms: both([0.1, 0.76, 0.5], 58, 'fist'),
  legs: { L: { to: [0.06, 0.2], pitch: -12 } },
})
const pounce = pose(rearing, {
  shift: [0.055, -0.04],
  rise: -0.034,
  bend: [25, 0],
  twist: 6,
  head: [-4, 0, 4],
  arms: { L: arm([0.1, -0.62, 0.74], 48, 'open'), R: arm([-0.16, -0.6, 0.74], 48, 'open') },
})
const tigerPounce: Move = {
  id: 'tiger-pounce',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 32,
  keys: [
    {
      at: 0,
      pose: pose(ready, { bend: [-3, 0], head: [-4, 0, 0], arms: fistsAtShoulders }),
      ease: 'settle',
    },
    {
      at: 1,
      pose: pose(ready, {
        shift: [0, -0.03],
        bend: [10, 0],
        head: [-8, 0, 0],
        arms: both([0.06, 0.72, 0.56], 56, 'open'),
      }),
      ease: 'flow',
    },
    {
      at: 2,
      pose: pose(ready, {
        shift: [0, -0.09],
        rise: -0.012,
        bend: [30, 0],
        head: [-10, 0, 0],
        arms: both([0.04, 0.24, 0.94], 50, 'open'),
      }),
      ease: 'settle',
    },
    { at: 3, pose: prowl, ease: 'settle' },
    {
      at: 3.6,
      pose: pose(ready, { rise: -0.016, bend: [8, 0], arms: both([0.14, -0.5, 0.18], 24, 'fist') }),
      ease: 'flow',
    },
    {
      at: 4,
      pose: pose(ready, {
        shift: [0.06, 0.01],
        bend: [-2, 0],
        head: [-6, 0, 0],
        arms: fistsAtShoulders,
      }),
      ease: 'flow',
    },
    {
      at: 4.5,
      pose: pose(ready, {
        shift: [0.1, 0],
        head: [-6, 0, 2],
        arms: both([0.1, 0.44, 0.46], 46, 'fist'),
        legs: { L: { to: [0.055, 0.1], up: 0.08, pitch: 4 } },
      }),
      ease: 'flow',
    },
    { at: 5, pose: rearing, ease: 'flow' },
    { at: 5.2, pose: rearing, ease: 'settle' },
    { at: 6, pose: pounce, ease: 'settle' },
    { at: 6.3, pose: pounce, ease: 'settle' },
    {
      at: 6.7,
      pose: pose(ready, {
        shift: [0.1, -0.01],
        rise: -0.014,
        bend: [8, 0],
        arms: both([0.5, -0.56, 0.46], 34, 'open'),
        legs: { L: { to: [0.055, 0.1], up: 0.045 } },
      }),
      ease: 'flow',
    },
    { at: 7, pose: pose(ready, { shift: [0.03, 0] }), ease: 'flow' },
    { at: 7.4, pose: pose(ready, { arms: both([0.3, -0.62, 0.24], 28, 'fist') }), ease: 'flow' },
  ],
}

const antlerStep = { to: [0.12, 0.22] as const, turn: 12 }
const deerWindUp = pose(ready, {
  shift: [0.075, 0.015],
  rise: -0.028,
  bend: [2, -3],
  twist: -14,
  head: [2, 0, -28],
  arms: { L: arm([-0.42, -0.12, 0.62], 45, 'fist'), R: arm([0.72, -0.04, 0.48], 40, 'fist') },
  legs: { L: { ...antlerStep, pitch: -12 } },
})
const antlers = pose(ready, {
  shift: [-0.12, 0.15],
  rise: -0.03,
  bend: [0, 8],
  twist: 25,
  head: [4, 4, 45],
  arms: { L: arm([0.38, -0.34, 0.08], 14, 'open'), R: arm([-0.36, 0.62, 0.42], 78, 'open') },
  legs: { L: { ...antlerStep, turn: 24 } },
})
const deerAntlers: Move = {
  id: 'deer-antlers',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    {
      at: 0,
      pose: pose(ready, {
        shift: [0.085, -0.01],
        rise: -0.012,
        twist: -5,
        head: [6, 0, -10],
        arms: { L: arm([-0.1, -0.5, 0.52], 30, 'fist'), R: arm([0.52, -0.58, 0.4], 26, 'fist') },
        legs: { L: { pitch: 12 } },
      }),
      ease: 'flow',
    },
    {
      at: 0.5,
      pose: pose(deerWindUp, {
        shift: [0.095, 0],
        rise: -0.024,
        twist: -10,
        head: [2, 0, -20],
        arms: { L: arm([-0.32, -0.36, 0.6], 38, 'fist'), R: arm([0.62, -0.36, 0.46], 34, 'fist') },
        legs: { L: { to: [0.08, 0.12], up: 0.055, pitch: 4 } },
      }),
      ease: 'flow',
    },
    { at: 1, pose: deerWindUp, ease: 'flow' },
    {
      at: 2.2,
      pose: pose(ready, {
        shift: [-0.02, 0.07],
        rise: -0.022,
        bend: [1, 2],
        twist: 4,
        head: [-2, 0, 6],
        arms: { L: arm([0.06, 0.02, 0.76], 44, 'open'), R: arm([0.42, 0.52, 0.56], 58, 'open') },
        legs: { L: { ...antlerStep, turn: 20 } },
      }),
      ease: 'flow',
    },
    {
      at: 3.2,
      pose: pose(antlers, {
        shift: [-0.1, 0.13],
        rise: -0.032,
        bend: [0, 6],
        twist: 18,
        head: [2, 3, 32],
        arms: { L: arm([0.5, -0.08, 0.36], 30, 'open'), R: arm([-0.1, 0.66, 0.5], 74, 'open') },
      }),
      ease: 'flow',
    },
    { at: 4, pose: antlers, ease: 'flow' },
    { at: 5, pose: pose(antlers, { shift: [-0.125, 0.155], twist: 26 }), ease: 'flow' },
    {
      at: 6,
      pose: pose(ready, {
        shift: [0.025, 0.06],
        rise: -0.039,
        twist: 0,
        head: [2, 0, 8],
        arms: { L: arm([0.14, 0.04, 0.72], 42, 'open'), R: arm([0.36, 0.4, 0.6], 54, 'fist') },
        legs: { L: { ...antlerStep, turn: 12 } },
      }),
      ease: 'flow',
    },
    {
      at: 6.5,
      pose: pose(ready, {
        shift: [0.1, -0.01],
        rise: -0.01,
        twist: -4,
        head: [6, 0, -4],
        arms: { L: arm([0.06, -0.42, 0.6], 34, 'fist'), R: arm([0.36, -0.36, 0.56], 34, 'fist') },
        legs: { L: { to: [0.08, 0.12], up: 0.05 } },
      }),
      ease: 'flow',
    },
    { at: 7, pose: pose(ready, { shift: [0.02, 0], head: [8, 0, 0] }), ease: 'flow' },
    { at: 7.5, pose: pose(ready, { shift: [-0.04, 0], arms: outside }), ease: 'flow' },
  ],
}

const runStep = { to: [0.05, 0.19] as const, turn: 4 }
const deerFists = pose(ready, {
  shift: [-0.04, 0.13],
  rise: -0.032,
  bend: [2, 0],
  arms: both([0.02, -0.04, 0.84], 24, 'fist'),
  legs: { L: runStep },
})
const deerBack = pose(ready, {
  shift: [0.04, -0.05],
  rise: -0.03,
  bend: [15, 0],
  head: [20, 0, 0],
  arms: both([-0.2, 0.06, 0.95], 72, 'open'),
  legs: { L: runStep },
})
const deerRun: Move = {
  id: 'deer-run',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 34,
  keys: [
    {
      at: 0,
      pose: pose(ready, {
        shift: [0.09, 0],
        rise: -0.008,
        arms: both([0.1, -0.76, 0.46], 24, 'fist'),
        legs: { L: { pitch: 12 } },
      }),
      ease: 'flow',
    },
    {
      at: 0.5,
      pose: pose(ready, {
        shift: [0.09, 0.02],
        rise: -0.01,
        arms: both([0.08, -0.42, 0.68], 26, 'fist'),
        legs: { L: { to: [0.055, 0.12], up: 0.055 } },
      }),
      ease: 'flow',
    },
    { at: 1, pose: pose(deerFists, { shift: [0.01, 0.09], rise: -0.024 }), ease: 'flow' },
    { at: 1.6, pose: deerFists, ease: 'flow' },
    {
      at: 2.8,
      pose: pose(deerBack, {
        shift: [0.015, 0.03],
        rise: -0.03,
        bend: [8, 0],
        head: [10, 0, 0],
        arms: both([-0.06, 0.06, 0.9], 50, 'open'),
      }),
      ease: 'flow',
    },
    { at: 4, pose: deerBack, ease: 'settle' },
    { at: 4.3, pose: deerBack, ease: 'settle' },
    { at: 5.2, pose: deerFists, ease: 'flow' },
    {
      at: 6,
      pose: pose(ready, {
        shift: [0.075, 0.03],
        rise: -0.022,
        arms: both([0.1, -0.32, 0.72], 24, 'fist'),
        legs: { L: runStep },
      }),
      ease: 'flow',
    },
    {
      at: 6.5,
      pose: pose(ready, {
        shift: [0.1, 0],
        rise: -0.006,
        arms: both([0.15, -0.72, 0.46], 20, 'open'),
        legs: { L: { to: [0.055, 0.11], up: 0.05 } },
      }),
      ease: 'flow',
    },
    { at: 7, pose: pose(ready, { shift: [0.02, 0] }), ease: 'flow' },
  ],
}

function bearCircle(at: number): Key {
  const turn = (at / 8) * 2 * Math.PI
  const right = Math.sin(turn),
    low = Math.cos(turn)
  const across = right * 0.16,
    up = -0.42 - 0.16 * low
  return {
    at,
    ease: 'flow',
    pose: pose(ready, {
      shift: [-0.02 * right, -0.02 - 0.015 * low],
      rise: -0.02 - 0.008 * low,
      bend: [5 + 5 * low, -10 * right],
      head: [8 + 6 * low, 0, -14 * right],
      arms: { L: arm([-0.2 - across, up, 0.4], 42, 'fist'), R: arm([-0.2 + across, up, 0.4], 42, 'fist') },
    }),
  }
}
const bearTurn: Move = {
  id: 'bear-turn',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [0, 1, 2, 3, 4, 5, 6, 7].map(bearCircle),
}

const bearStep = { to: [0.12, 0.18] as const, turn: 4 }
const bearFront = arm([-0.12, -0.46, 0.66], 40, 'fist')
const bearBehind = arm([0.28, -0.72, -0.36], 22, 'fist')
const bearLean = pose(ready, {
  shift: [-0.1, 0.1],
  rise: -0.028,
  yaw: 6,
  bend: [8, 4],
  twist: -18,
  head: [0, 0, 30],
  arms: { L: bearFront, R: bearBehind },
  legs: { L: bearStep },
})
const bearBack = pose(bearLean, {
  shift: [0.06, 0],
  rise: -0.029,
  bend: [6, -4],
  twist: 18,
  head: [0, 0, 6],
  arms: { L: bearBehind, R: arm([-0.32, -0.5, 0.62], 40, 'fist') },
})
const bearThrough = pose(bearLean, {
  shift: [-0.02, 0.05],
  rise: -0.04,
  bend: [8, 0],
  twist: 0,
  head: [0, 0, 18],
  arms: both([0.42, -0.66, 0.26], 28, 'fist'),
})
const bearSway: Move = {
  id: 'bear-sway',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 28,
  keys: [
    {
      at: 0,
      pose: pose(ready, {
        shift: [0.11, 0],
        rise: -0.004,
        bend: [4, 9],
        head: [0, -5, 16],
        arms: both([0.2, -0.86, 0.22], 26, 'fist'),
        legs: { L: { to: [0.06, 0.04], up: 0.065, pitch: 4 } },
      }),
      ease: 'settle',
    },
    {
      at: 0.4,
      pose: pose(ready, {
        shift: [0.1, 0.02],
        rise: -0.008,
        bend: [4, 8],
        twist: 2,
        head: [0, -4, 20],
        arms: both([0.2, -0.86, 0.2], 26, 'fist'),
        legs: { L: { to: [0.08, 0.1], up: 0.07, pitch: 0 } },
      }),
      ease: 'flow',
    },
    {
      at: 0.95,
      pose: pose(bearLean, {
        shift: [-0.02, 0.07],
        rise: -0.026,
        twist: -8,
        head: [0, 0, 24],
        arms: { L: arm([0.26, -0.66, 0.42], 34, 'fist'), R: arm([0.34, -0.8, -0.1], 24, 'fist') },
      }),
      ease: 'flow',
    },
    { at: 1.4, pose: bearLean, ease: 'flow' },
    { at: 2.2, pose: bearThrough, ease: 'flow' },
    { at: 3, pose: bearBack, ease: 'flow' },
    { at: 4, pose: bearThrough, ease: 'flow' },
    { at: 5, pose: bearLean, ease: 'flow' },
    { at: 5.5, pose: pose(bearThrough, { shift: [0.01, 0.06] }), ease: 'flow' },
    {
      at: 6,
      pose: pose(ready, {
        shift: [0.075, 0.035],
        rise: -0.034,
        bend: [4, 2],
        arms: both([0.2, -0.86, 0.18], 24, 'fist'),
        legs: { L: bearStep },
      }),
      ease: 'flow',
    },
    {
      at: 6.5,
      pose: pose(ready, {
        shift: [0.105, 0],
        rise: -0.006,
        bend: [3, 5],
        legs: { L: { to: [0.08, 0.08], up: 0.05 } },
      }),
      ease: 'flow',
    },
    { at: 7, pose: pose(ready, { shift: [0.02, 0], rise: -0.012 }), ease: 'flow' },
    { at: 7.5, pose: pose(ready, { shift: [-0.08, 0], bend: [2, -4] }), ease: 'flow' },
  ],
}

const paws = pose(ready, {
  rise: 0.045,
  head: [-2, 0, 0],
  arms: both([-0.2, -0.12, 0.38], 22, 'hook'),
  legs: { L: { pitch: 20 }, R: { pitch: 20 } },
})
const pawsLow = pose(ready, { rise: -0.012, bend: [4, 0], head: [14, 0, 0] })
const monkeyLift: Move = {
  id: 'monkey-lift',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    { at: 0, pose: pose(pawsLow, { arms: both([-0.08, -0.55, 0.44], 44, 'open') }), ease: 'settle' },
    { at: 0.4, pose: pose(pawsLow, { arms: both([-0.05, -0.55, 0.46], 52, 'open') }), ease: 'settle' },
    { at: 0.7, pose: pose(pawsLow, { arms: both([-0.18, -0.53, 0.42], 28, 'hook') }), ease: 'snap' },
    { at: 2, pose: paws, ease: 'settle' },
    { at: 2.4, pose: paws, ease: 'snap' },
    { at: 3, pose: pose(paws, { head: [-3, -3, 45] }), ease: 'snap' },
    { at: 3.5, pose: pose(paws, { head: [-3, -3, 45] }), ease: 'snap' },
    { at: 4.2, pose: paws, ease: 'snap' },
    {
      at: 5,
      pose: pose(ready, { rise: -0.006, arms: both([-0.14, -0.3, 0.42], 52, 'open') }),
      ease: 'settle',
    },
    { at: 6, pose: pose(ready, { rise: -0.012, arms: both([0.12, -0.56, 0.46], 46, 'open') }), ease: 'flow' },
    { at: 6.5, pose: pose(ready, { rise: -0.01, arms: outside }), ease: 'flow' },
    { at: 7, pose: ready, ease: 'flow' },
    { at: 7.5, pose: pose(ready, { arms: outside }), ease: 'flow' },
  ],
}

const backFoot = { to: [0.08, -0.15] as const, turn: 12 }
const peachStep = { to: [0.12, 0.17] as const, turn: 10 }
const hookAtWaist = arm([0.1, -0.52, 0.12], 50, 'hook')
const spying = pose(ready, {
  shift: [-0.105, -0.11],
  rise: -0.026,
  bend: [4, 2],
  twist: 12,
  head: [-6, -4, -42],
  arms: { L: hookAtWaist, R: arm([-0.58, 0.26, 0.5], 46, 'open') },
  legs: { L: backFoot, R: { to: [-0.03, -0.04], pitch: 28 } },
})
const picking = pose(ready, {
  shift: [0.12, 0.13],
  rise: -0.002,
  bend: [4, -3],
  twist: -12,
  head: [-8, 0, 4],
  arms: { L: arm([0.12, 0.56, 0.7], 52, 'hook'), R: arm([0.66, 0.24, 0.36], 48, 'hook') },
  legs: { L: { ...backFoot, pitch: 30 }, R: peachStep },
})
const peach = pose(ready, {
  shift: [-0.1, -0.09],
  rise: -0.026,
  bend: [3, 1],
  twist: 8,
  head: [2, 6, 32],
  arms: { L: arm([0.16, 0.3, 0.24], 36, 'open'), R: arm([-0.62, -0.2, 0.62], 30, 'open') },
  legs: { L: backFoot, R: { ...foot, pitch: 26 } },
})
const monkeyPick: Move = {
  id: 'monkey-pick',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    {
      at: 0,
      pose: pose(ready, {
        shift: [0.075, -0.01],
        rise: -0.02,
        twist: -8,
        head: [0, 0, -18],
        arms: { L: hookAtWaist, R: arm([0.52, -0.22, 0.62], 34, 'open') },
        legs: { L: { ...backFoot, pitch: 32 } },
      }),
      ease: 'flow',
    },
    {
      at: 0.4,
      pose: pose(spying, {
        shift: [-0.075, -0.09],
        twist: 4,
        head: [2, 0, 6],
        arms: { R: arm([-0.06, -0.38, 0.66], 34, 'open') },
        legs: { R: { ...foot, pitch: 14 } },
      }),
      ease: 'flow',
    },
    {
      at: 0.75,
      pose: pose(spying, {
        shift: [-0.105, -0.11],
        head: [0, 0, 14],
        arms: { R: arm([-0.48, -0.08, 0.62], 38, 'open') },
        legs: { R: { to: [0.01, -0.02], up: 0.075, pitch: 20 } },
      }),
      ease: 'flow',
    },
    { at: 1.1, pose: pose(spying, { head: [0, 0, 10] }), ease: 'snap' },
    { at: 1.5, pose: spying, ease: 'snap' },
    {
      at: 2.2,
      pose: pose(spying, {
        shift: [-0.115, -0.11],
        head: [14, 0, 14],
        arms: { R: arm([-0.5, -0.5, 0.52], 40, 'open') },
      }),
      ease: 'flow',
    },
    {
      at: 2.65,
      pose: pose(spying, {
        shift: [-0.09, -0.07],
        rise: -0.016,
        twist: 2,
        head: [6, 0, -14],
        arms: { R: arm([-0.14, -0.36, 0.66], 36, 'open') },
        legs: { R: { to: [0.07, 0.08], up: 0.06, pitch: 4 } },
      }),
      ease: 'flow',
    },
    {
      at: 3.1,
      pose: pose(spying, {
        shift: [0.03, 0.05],
        rise: -0.018,
        twist: -6,
        head: [-2, 0, -14],
        arms: { L: arm([0.06, -0.28, 0.44], 40, 'open'), R: arm([0.44, -0.04, 0.6], 40, 'open') },
        legs: { R: peachStep, L: { pitch: 10 } },
      }),
      ease: 'flow',
    },
    { at: 3.8, pose: picking, ease: 'flow' },
    { at: 4.3, pose: picking, ease: 'settle' },
    {
      at: 4.6,
      pose: pose(picking, { arms: { L: arm([0.14, 0.48, 0.6], 44, 'fist') } }),
      ease: 'snap',
    },
    {
      at: 5.2,
      pose: pose(picking, {
        shift: [-0.05, -0.02],
        rise: -0.026,
        twist: 0,
        head: [0, 2, 16],
        arms: { L: arm([0.16, 0.36, 0.44], 40, 'fist'), R: arm([0.2, -0.2, 0.64], 34, 'open') },
        legs: { L: { pitch: 0 }, R: { pitch: 8 } },
      }),
      ease: 'flow',
    },
    {
      at: 5.6,
      pose: pose(peach, {
        shift: [-0.1, -0.09],
        twist: 4,
        arms: { L: arm([0.16, 0.32, 0.32], 38, 'open'), R: arm([-0.3, -0.26, 0.6], 28, 'open') },
        legs: { R: { to: [0.06, 0.08], up: 0.055, pitch: 16 } },
      }),
      ease: 'flow',
    },
    { at: 6, pose: peach, ease: 'flow' },
    { at: 6.3, pose: pose(peach, { shift: [-0.07, -0.07] }), ease: 'settle' },
    {
      at: 6.6,
      pose: pose(ready, {
        shift: [0.075, -0.02],
        rise: -0.016,
        head: [4, 0, 10],
        arms: { L: arm([0.24, -0.34, 0.56], 32, 'open'), R: arm([-0.1, -0.56, 0.56], 30, 'open') },
        legs: { L: { ...backFoot, pitch: 16 } },
      }),
      ease: 'flow',
    },
    {
      at: 6.85,
      pose: pose(ready, {
        shift: [0.09, -0.01],
        arms: outside,
        legs: { L: { to: [0.06, -0.07], up: 0.045 } },
      }),
      ease: 'flow',
    },
    { at: 7.15, pose: pose(ready, { shift: [-0.05, 0] }), ease: 'flow' },
    {
      at: 7.5,
      pose: pose(ready, {
        shift: [-0.095, 0],
        rise: -0.012,
        arms: { L: arm([0.46, -0.56, 0.4], 34, 'open'), R: arm([0.36, -0.64, 0.14], 40, 'open') },
        legs: { R: { to: [0.07, -0.08], up: 0.05, pitch: 14 } },
      }),
      ease: 'flow',
    },
  ],
}

const stacked = { L: arm([-0.28, -0.55, 0.44], 44, 'open'), R: arm([-0.28, -0.44, 0.48], 44, 'open') }
const wingsBack = pose(ready, {
  shift: [0.095, 0.03],
  rise: 0.002,
  bend: [7, 0],
  head: [-10, 0, 0],
  arms: both([0.52, -0.6, -0.46], 20, 'open'),
  legs: { L: { to: [0.03, -0.2], pitch: 40 } },
})
const craneStretch: Move = {
  id: 'crane-stretch',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 28,
  keys: [
    {
      at: 0,
      pose: pose(ready, { rise: -0.022, bend: [4, 0], head: [12, 0, 0], arms: stacked }),
      ease: 'flow',
    },
    {
      at: 1,
      pose: pose(ready, {
        rise: -0.01,
        bend: [3, 0],
        head: [4, 0, 0],
        arms: { L: arm([-0.28, 0.0, 0.68], 50, 'open'), R: arm([-0.28, 0.11, 0.7], 50, 'open') },
      }),
      ease: 'flow',
    },
    {
      at: 2,
      pose: pose(ready, {
        rise: 0.006,
        bend: [5, 0],
        head: [2, 0, 0],
        arms: { L: arm([-0.28, 0.72, 0.52], 66, 'open'), R: arm([-0.28, 0.82, 0.48], 66, 'open') },
      }),
      ease: 'settle',
    },
    {
      at: 3,
      pose: pose(ready, {
        rise: -0.008,
        bend: [3, 0],
        head: [6, 0, 0],
        arms: { L: arm([-0.28, 0.02, 0.62], 54, 'open'), R: arm([-0.28, 0.13, 0.64], 54, 'open') },
      }),
      ease: 'flow',
    },
    {
      at: 4,
      pose: pose(ready, { rise: -0.024, bend: [5, 0], head: [14, 0, 0], arms: stacked }),
      ease: 'settle',
    },
    {
      at: 5,
      pose: pose(ready, {
        shift: [0.09, 0.01],
        rise: -0.012,
        bend: [4, 0],
        head: [2, 0, 0],
        arms: both([0.34, -0.62, 0.42], 38, 'open'),
        legs: { L: { pitch: 14 } },
      }),
      ease: 'flow',
    },
    {
      at: 5.45,
      pose: pose(ready, {
        shift: [0.1, 0.02],
        rise: -0.004,
        bend: [5, 0],
        head: [-4, 0, 0],
        arms: both([0.56, -0.7, -0.05], 26, 'open'),
        legs: { L: { to: [0.045, -0.1], up: 0.1, pitch: 30 } },
      }),
      ease: 'flow',
    },
    { at: 6, pose: wingsBack, ease: 'flow' },
    { at: 6.4, pose: wingsBack, ease: 'settle' },
    {
      at: 6.75,
      pose: pose(ready, {
        shift: [0.1, 0.01],
        rise: -0.004,
        bend: [3, 0],
        arms: both([0.36, -0.85, -0.08], 18, 'open'),
        legs: { L: { to: [0.045, -0.1], up: 0.1, pitch: 26 } },
      }),
      ease: 'flow',
    },
    { at: 7.1, pose: pose(ready, { shift: [0.02, 0] }), ease: 'flow' },
    { at: 7.55, pose: pose(ready, { rise: -0.01, arms: outside }), ease: 'flow' },
  ],
}

const wingsIn = both([-0.2, -0.53, 0.46], 40, 'open')
const toeBeside = { to: [0, 0.02] as const, pitch: 45 }
const perched = pose(ready, { shift: [0.1, 0], rise: 0.004, legs: { L: toeBeside } })
const craneFly: Move = {
  id: 'crane-fly',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    {
      at: 0,
      pose: pose(ready, { rise: -0.022, bend: [4, 0], head: [12, 0, 0], arms: wingsIn }),
      ease: 'flow',
    },
    {
      at: 0.8,
      pose: pose(ready, {
        shift: [0.085, 0],
        rise: -0.012,
        bend: [3, 0],
        head: [4, 0, 0],
        arms: both([0.46, -0.44, 0.38], 48, 'open'),
        legs: { L: { pitch: 16 } },
      }),
      ease: 'flow',
    },
    {
      at: 1.3,
      pose: pose(perched, {
        rise: -0.004,
        arms: both([0.78, -0.12, 0.28], 60, 'open'),
        legs: { L: { to: [0.025, 0.02], up: 0.115, pitch: 34 } },
      }),
      ease: 'flow',
    },
    {
      at: 2,
      pose: pose(perched, { head: [-5, 0, 0], arms: both([0.93, 0.18, 0.1], 52, 'open') }),
      ease: 'settle',
    },
    {
      at: 2.4,
      pose: pose(perched, { head: [-5, 0, 0], arms: both([0.95, 0.15, 0.1], 48, 'open') }),
      ease: 'settle',
    },
    {
      at: 3.7,
      pose: pose(perched, {
        shift: [0.09, 0],
        rise: -0.02,
        bend: [4, 0],
        head: [10, 0, 0],
        arms: wingsIn,
        legs: { L: { pitch: 30 } },
      }),
      ease: 'flow',
    },
    {
      at: 4.5,
      pose: pose(perched, { rise: -0.004, arms: both([0.86, 0.02, 0.26], 58, 'open') }),
      ease: 'flow',
    },
    {
      at: 5.3,
      pose: pose(perched, { rise: 0.008, head: [-8, 0, 0], arms: both([-0.18, 0.94, 0.14], 72, 'open') }),
      ease: 'flow',
    },
    {
      at: 5.6,
      pose: pose(perched, { rise: 0.008, head: [-8, 0, 0], arms: both([-0.16, 0.95, 0.14], 72, 'open') }),
      ease: 'settle',
    },
    {
      at: 6.4,
      pose: pose(perched, {
        rise: -0.004,
        arms: both([0.9, 0.08, 0.2], 50, 'open'),
        legs: { L: { to: [0.03, 0.01], up: 0.1, pitch: 26 } },
      }),
      ease: 'flow',
    },
    {
      at: 7,
      pose: pose(ready, {
        shift: [0.03, 0],
        rise: -0.012,
        head: [6, 0, 0],
        arms: both([0.46, -0.72, 0.26], 32, 'open'),
      }),
      ease: 'flow',
    },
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
