import { mirror, pose, stand } from '../core/pose.ts'
import type { Arm, Key, Leg, Move, Pose, Reach, Routine } from '../core/types.ts'

const up: Reach = [0, 1, 0]
const down: Reach = [0, -1, 0]
const ahead: Reach = [0, 0, 1]
const inward: Reach = [0, 0, -1]

function direction([x, y, z]: Reach): Reach {
  const length = Math.hypot(x, y, z)
  return [x / length, y / length, z / length]
}

function arm(to: Reach, elbow: number, point: Reach, palm: Reach): Arm {
  return { to, elbow, hand: 'open', point: direction(point), palm: direction(palm) }
}

function flow(at: number, p: Pose): Key {
  return { at, pose: p, ease: 'flow' }
}

// Turn and gaze are both measured from the TV. Keep the knees facing the feet
// while the waist carries the arms and the eyes pick up the next hand.
function move(at: number, base: Pose, turn: number, gaze: number, L: Arm, R: Arm): Key {
  return flow(
    at,
    pose(base, {
      yaw: turn / 4,
      twist: turn * 0.75,
      head: [-1, 0, gaze - turn],
      arms: { L, R },
    }),
  )
}

const foot: Leg = { to: [0.055, 0], up: 0, turn: 7, pitch: 0 }
const ready = pose(stand, { legs: { L: foot, R: foot } })
const level = -0.016
const stance = pose(ready, { rise: level, round: 2 })

function sink(at: number, rise: number, hand: Arm): Key {
  return flow(
    at,
    pose(ready, {
      rise,
      shift: [0, rise * 1.6],
      arms: { L: hand, R: hand },
    }),
  )
}

// 起势: the wrists float first, the fingers catch up, then the elbows sink.
const commence: Move = {
  id: 'commence',
  beats: 8,
  cycles: 2,
  alternate: false,
  view: 26,
  keys: [
    flow(0, ready),
    sink(0.8, 0.001, arm([0.205, -0.852, 0.39], 20, [0.085, -0.83, 0.55], [-0.36, -0.4, -0.8])),
    sink(1.8, 0.002, arm([0.065, -0.48, 0.82], 24, [-0.1, -0.57, 0.82], [0, -0.82, -0.57])),
    sink(2.95, 0.001, arm([0.02, 0.005, 0.955], 28, [-0.08, -0.15, 1], down)),
    sink(3.65, -0.003, arm([0.01, -0.035, 0.87], 31, [-0.12, 0.15, 1], down)),
    sink(4.7, -0.011, arm([0, -0.32, 0.7], 32, [-0.15, 0.22, 1], down)),
    sink(6.1, level, arm([0, -0.6, 0.53], 26, [-0.12, 0.05, 1], down)),
    sink(6.7, -0.015, arm([0.065, -0.59, 0.475], 24, [0.025, -0.04, 1], down)),
    sink(7.1, -0.011, arm([0.22, -0.625, 0.375], 22, [0.26, -0.06, 0.95], [-0.35, -0.93, -0.1])),
    sink(7.36, -0.006, arm([0.29, -0.695, 0.25], 18, [0.39, -0.25, 0.88], [-0.65, -0.55, -0.5])),
  ],
}

// The travelling forms share the same footprint. Unload before stepping,
// settle the sole before advancing, and rock back before recovering the foot.
function step(x: number, z: number, L: Leg): Pose {
  return pose(stance, { shift: [x, z], legs: { L } })
}

// Match solveLeg's ankle height at toe-off and heel strike. Otherwise the
// ankle travels for part of the step while the toe or heel still touches.
function roll(leg: Leg, pitch: number): Leg {
  const pivot = pitch > 0 ? 0.165 : -0.055
  return { ...leg, pitch, up: pivot * Math.sin((pitch * Math.PI) / 180) }
}

const gathering = step(0.048, -0.012, foot)
const onRight = step(0.119, -0.012, roll(foot, 5))
const passing = step(0.124, 0, { to: [0.039, 0.078], up: 0.018, pitch: -2, turn: 9 })
const front: Leg = { to: [0.066, 0.18], up: 0, turn: 10, pitch: 0 }
const heel = step(0.099, 0.02, roll(front, -12))
const rolling = step(0.016, 0.065, front)
const bow = step(-0.083, 0.113, front)
const back = step(0.065, 0.022, front)
const home = step(0.095, -0.008, foot)

const hip = arm([0.22, -0.75, 0.145], 26, [0.07, -0.1, 1], down)
const gatherLow = arm([0.055, -0.55, 0.485], 29, [-0.53, 0.04, 0.85], [-0.85, 0.45, -0.26])
const gatherHigh = arm([0.1, -0.105, 0.775], 46, [-0.67, 0.16, 0.73], [-0.7, -0.64, -0.35])
const lowerBall = arm([-0.24, -0.56, 0.49], 43, [-0.92, 0.03, 0.4], up)
const upperBall = arm([-0.185, -0.055, 0.56], 72, [-0.98, 0, 0.2], down)
const holdBall = [
  move(0, gathering, -14, -27, gatherLow, gatherHigh),
  move(1.35, onRight, -29, -33, lowerBall, upperBall),
  move(
    1.85,
    passing,
    -25,
    -14,
    arm([-0.29, -0.55, 0.54], 44, [-0.88, 0.09, 0.45], up),
    arm([-0.225, -0.07, 0.56], 70, [-0.98, 0, 0.22], down),
  ),
  move(
    2.35,
    heel,
    -16,
    7,
    arm([-0.27, -0.48, 0.65], 47, [-0.76, 0.23, 0.62], up),
    arm([-0.18, -0.12, 0.475], 68, [-0.95, 0, 0.31], down),
  ),
]

// 野马分鬃: split from the ball, leading with the lower forearm.
// The high palm finishes obliquely up, the low one presses beside the hip.
const horseMane: Move = {
  id: 'horse-mane',
  beats: 8,
  cycles: 4,
  alternate: true,
  keys: [
    ...holdBall,
    move(
      2.9,
      rolling,
      -5,
      14,
      arm([-0.155, -0.265, 0.815], 47, [-0.47, 0.41, 0.78], [-0.28, 0.94, -0.2]),
      arm([0.04, -0.385, 0.375], 53, [-0.74, -0.05, 0.67], down),
    ),
    move(
      3.7,
      step(-0.052, 0.097, front),
      7,
      24,
      arm([0.03, -0.02, 0.89], 32, [-0.08, 0.44, 0.9], [-0.52, 0.77, -0.43]),
      arm([0.185, -0.605, 0.285], 32, [-0.15, -0.05, 0.99], down),
    ),
    move(4.8, bow, 15, 27, arm([0.12, 0.09, 0.82], 32, [0.02, 0.42, 0.91], [-0.66, 0.68, -0.31]), hip),
    move(
      5.4,
      step(-0.044, 0.09, front),
      17,
      29,
      arm([0.15, 0.1, 0.79], 34, [0, 0.42, 0.91], [-0.79, 0.55, -0.26]),
      arm([0.235, -0.75, 0.18], 27, [-0.015, -0.09, 0.99], down),
    ),
    move(
      6.06,
      heel,
      11,
      26,
      arm([0.17, 0.08, 0.77], 37, [-0.05, 0.4, 0.92], [-0.99, 0.08, 0]),
      arm([0.25, -0.73, 0.24], 28, [-0.08, -0.19, 0.97], [-0.38, -0.9, -0.24]),
    ),
    move(
      6.5,
      passing,
      7,
      24,
      arm([0.18, 0.06, 0.75], 41, [-0.2, 0.39, 0.9], [-0.87, -0.45, 0]),
      arm([0.26, -0.71, 0.27], 30, [-0.16, -0.14, 0.98], [-0.67, -0.72, -0.31]),
    ),
    move(
      7,
      home,
      6,
      24,
      arm([0.195, 0.03, 0.75], 43, [-0.43, 0.29, 0.86], [-0.58, -0.8, -0.07]),
      arm([0.245, -0.6, 0.36], 30, [-0.22, 0.02, 0.98], [-0.91, -0.26, -0.32]),
    ),
  ],
}

// Fold at the elbow beside the ear. The heel of the palm leads the last
// part of the push, leaving the fingers at nose height and the elbow soft.
const sweepBack = arm([0.57, -0.57, -0.14], 22, [0.86, -0.49, -0.1], [0.38, 0.81, 0.48])
const sweepUp = arm([0.86, 0.15, -0.04], 20, [0.84, 0.44, -0.3], [-0.38, 0.9, 0.2])
const folding = arm([0.46, 0.25, 0.1], 30, [0.12, 0.81, 0.57], [-0.72, 0.47, -0.51])
const ear = arm([0.035, 0.205, 0.15], 17, [-0.14, 0.93, 0.33], [-0.93, -0.23, 0.31])
const pushing = arm([-0.035, 0.085, 0.51], 20, [-0.16, 0.96, 0.22], [-0.52, -0.27, 0.82])
const push = arm([-0.09, 0.005, 0.925], 20, [-0.08, 1, 0.08], [-0.07, -0.085, 1])
const softPush = arm([-0.075, 0.02, 0.88], 23, [-0.12, 0.94, 0.32], [-0.24, -0.34, 0.91])

// 搂膝拗步: the brushing hand travels past the opposite chest and
// across the advancing knee before turning out alongside the thigh.
const brushKnee: Move = {
  id: 'brush-knee',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 16,
  keys: [
    move(
      0,
      gathering,
      -9,
      -17,
      arm([-0.2, -0.055, 0.785], 39, [-0.56, 0.42, 0.71], [-0.24, -0.9, 0.36]),
      arm([0.245, -0.78, 0.17], 24, [0.42, -0.55, 0.72], [-0.65, -0.12, 0.69]),
    ),
    move(
      0.43,
      step(0.075, -0.012, foot),
      -15,
      -30,
      arm([-0.285, -0.05, 0.75], 42, [-0.72, 0.28, 0.64], [-0.14, -0.98, 0.16]),
      arm([0.38, -0.715, 0.08], 23, [0.71, -0.62, 0.33], [-0.08, 0.38, 0.92]),
    ),
    move(
      0.85,
      step(0.103, -0.01, foot),
      -22,
      -45,
      arm([-0.365, -0.065, 0.695], 46, [-0.83, 0.16, 0.54], down),
      sweepBack,
    ),
    move(1.6, onRight, -28, -67, arm([-0.425, -0.195, 0.535], 50, [-0.865, 0.04, 0.5], down), sweepUp),
    move(2.1, passing, -23, -40, arm([-0.43, -0.285, 0.54], 47, [-0.85, 0, 0.53], down), folding),
    move(2.6, heel, -21, -6, arm([-0.405, -0.455, 0.57], 40, [-0.7, -0.04, 0.72], down), ear),
    move(3.3, rolling, -8, 4, arm([-0.165, -0.565, 0.595], 33, [-0.49, -0.09, 0.87], down), pushing),
    move(
      4,
      step(-0.055, 0.099, front),
      2,
      5,
      arm([0.145, -0.62, 0.39], 29, [-0.16, -0.04, 0.99], down),
      arm([-0.075, 0.01, 0.81], 21, [-0.1, 0.97, 0.21], [-0.18, -0.23, 0.95]),
    ),
    move(4.95, bow, 9, 4, hip, push),
    move(
      5.55,
      step(-0.032, 0.087, front),
      10,
      4,
      arm([0.215, -0.77, 0.175], 24, [-0.03, -0.13, 0.99], down),
      softPush,
    ),
    move(
      6.06,
      heel,
      5,
      3,
      arm([0.19, -0.81, 0.205], 24, [0.02, -0.32, 0.95], [-0.2, -0.97, -0.32]),
      arm([-0.06, 0.035, 0.83], 27, [-0.17, 0.85, 0.5], [-0.31, -0.54, 0.78]),
    ),
    move(
      6.5,
      passing,
      0,
      1,
      arm([0.195, -0.82, 0.225], 24, [0.12, -0.42, 0.9], [-0.45, -0.84, -0.31]),
      arm([-0.085, 0.025, 0.815], 30, [-0.27, 0.71, 0.65], [-0.32, -0.71, 0.65]),
    ),
    move(
      7,
      home,
      1,
      4,
      arm([0.215, -0.81, 0.23], 24, [0.23, -0.5, 0.84], [-0.84, -0.52, 0.08]),
      arm([-0.13, 0, 0.805], 34, [-0.39, 0.57, 0.72], [-0.28, -0.82, 0.51]),
    ),
  ],
}

// 倒卷肱: present both palms upward, then exchange them front to back.
// The empty foot reaches behind toe first. The retreating palm stays up
// all the way to the waist and continues around into the next repetition.
const behind: Leg = { to: [0.06, -0.14], up: 0, turn: 14, pitch: 0 }
const toe = step(0.112, -0.032, roll(behind, 5))
const retreat = step(0.123, -0.01, { to: [0.043, -0.036], up: 0.018, turn: 10, pitch: 4 })
const offered = arm([0.41, -0.03, 0.84], 20, [0.41, 0.27, 0.87], [-0.13, 0.96, -0.22])
const atWaist = arm([0.035, -0.5, 0.25], 14, [-0.14, 0.09, 0.99], up)
const repulseMonkey: Move = {
  id: 'repulse-monkey',
  beats: 8,
  cycles: 4,
  alternate: true,
  view: 16,
  keys: [
    move(
      0,
      gathering,
      -12,
      -24,
      arm([0.07, 0.01, 0.9], 21, [0.24, 0.42, 0.88], [-0.96, 0.18, 0.18]),
      arm([0.28, -0.68, 0.035], 20, [0.61, -0.23, 0.76], [-0.48, 0.83, 0.4]),
    ),
    move(
      0.85,
      step(0.103, -0.008, foot),
      -25,
      -51,
      arm([0.21, 0.015, 0.89], 21, [0.41, 0.29, 0.86], [-0.63, 0.78, 0.04]),
      arm([0.65, -0.42, -0.18], 20, [0.95, -0.05, -0.1], up),
    ),
    move(
      1.7,
      onRight,
      -27,
      -68,
      offered,
      arm([0.86, 0.14, -0.06], 20, [0.87, 0.38, -0.3], [-0.35, 0.92, 0.15]),
    ),
    move(2.2, retreat, -22, -40, arm([0.285, 0, 0.87], 22, [0.38, 0.27, 0.88], up), folding),
    move(2.7, toe, -20, -6, arm([0.15, -0.035, 0.875], 23, [0.21, 0.23, 0.95], up), ear),
    move(
      3.35,
      step(0.036, -0.064, behind),
      -8,
      0,
      arm([-0.07, -0.12, 0.705], 22, [-0.06, 0.18, 0.98], up),
      pushing,
    ),
    move(
      4.1,
      step(-0.055, -0.093, behind),
      6,
      2,
      arm([-0.045, -0.335, 0.46], 17, [-0.16, 0.12, 0.98], up),
      arm([-0.065, 0.025, 0.81], 22, [-0.1, 0.97, 0.2], [-0.24, -0.24, 0.94]),
    ),
    move(4.95, step(-0.09, -0.108, behind), 14, 3, atWaist, push),
    move(
      5.55,
      step(-0.038, -0.081, behind),
      16,
      4,
      arm([0.055, -0.54, 0.205], 15, [-0.1, 0.06, 1], up),
      softPush,
    ),
    move(
      6.08,
      toe,
      12,
      5,
      arm([0.08, -0.58, 0.165], 15, [-0.05, 0, 1], up),
      arm([-0.035, 0.035, 0.86], 24, [0.01, 0.88, 0.48], [-0.62, -0.38, 0.69]),
    ),
    move(
      6.54,
      retreat,
      7,
      7,
      arm([0.115, -0.625, 0.12], 16, [0.07, -0.06, 1], up),
      arm([0, 0.035, 0.865], 24, [0.06, 0.74, 0.67], [-0.89, -0.27, 0.41]),
    ),
    move(
      7,
      home,
      6,
      11,
      arm([0.16, -0.66, 0.08], 17, [0.2, -0.15, 0.97], up),
      arm([0.025, 0.03, 0.88], 23, [0.12, 0.59, 0.8], [-0.97, -0.09, 0.23]),
    ),
  ],
}

// 揽雀尾. In 挤 the rear palm rests against the inside of the lead
// wrist. Keep their depth difference while advancing both forearms.
function press(at: number, base: Pose, turn: number, depth: number): Key {
  return move(
    at,
    base,
    turn,
    10,
    arm([-0.31, -0.085, depth], 71, [-0.95, 0.29, 0.09], inward),
    arm([-0.18, -0.11, depth - 0.155], 62, [-0.86, 0.5, 0.11], ahead),
  )
}

function doublePush(at: number, base: Pose, turn: number, gaze: number, hand: Arm): Key {
  return move(at, base, turn, gaze, hand, hand)
}

const birdsTail: Move = {
  id: 'birds-tail',
  beats: 16,
  cycles: 2,
  alternate: true,
  view: 24,
  keys: [
    ...holdBall,
    // 掤: the front forearm rounds across the chest, palm toward the body.
    move(
      2.85,
      rolling,
      -5,
      9,
      arm([-0.22, -0.27, 0.735], 62, [-0.88, 0.42, 0.21], [-0.16, 0.48, -0.86]),
      arm([0.065, -0.465, 0.325], 43, [-0.68, -0.09, 0.73], down),
    ),
    move(3.55, bow, 12, 16, arm([-0.195, -0.065, 0.725], 70, [-0.95, 0.3, 0.09], inward), hip),
    // 捋: turn the palms toward one another, sink through centre and
    // continue the arc out to the right with the weight back.
    move(
      4.1,
      step(-0.08, 0.11, front),
      22,
      27,
      arm([-0.04, 0.01, 0.805], 52, [-0.61, 0.65, 0.45], [-0.4, 0.36, -0.84]),
      arm([0.095, -0.43, 0.5], 30, [-0.54, 0.25, 0.8], [-0.865, -0.08, -0.5]),
    ),
    move(
      4.7,
      step(-0.067, 0.1, front),
      31,
      39,
      arm([0.08, 0.135, 0.88], 32, [-0.04, 0.68, 0.73], [-0.81, -0.44, 0.36]),
      arm([-0.37, -0.15, 0.715], 32, [-0.62, 0.21, 0.76], [-0.38, 0.91, -0.14]),
    ),
    move(
      5.4,
      rolling,
      10,
      17,
      arm([-0.16, -0.225, 0.795], 39, [-0.42, 0.17, 0.9], [-0.41, -0.89, -0.06]),
      arm([-0.17, -0.49, 0.595], 29, [-0.27, -0.08, 0.96], up),
    ),
    move(
      6,
      back,
      -14,
      -14,
      arm([-0.39, -0.53, 0.535], 40, [-0.78, -0.2, 0.6], down),
      arm([0.225, -0.485, 0.535], 27, [0.45, 0.29, 0.84], [-0.22, 0.93, -0.25]),
    ),
    move(
      6.6,
      step(0.079, 0.02, front),
      -33,
      -54,
      arm([-0.47, -0.49, 0.465], 42, [-0.88, 0, 0.47], down),
      arm([0.615, 0.065, 0.525], 21, [0.45, 0.59, 0.67], [-0.64, 0.76, -0.23]),
    ),
    move(
      7.15,
      back,
      -20,
      -17,
      arm([-0.415, -0.255, 0.465], 54, [-0.91, 0.32, 0.26], [-0.21, -0.36, -0.91]),
      arm([0.285, 0.08, 0.465], 37, [-0.21, 0.93, 0.29], [-0.94, -0.25, 0.26]),
    ),
    press(7.8, step(0.047, 0.033, front), -3, 0.565),
    press(8.4, rolling, 4, 0.66),
    press(9.15, bow, 9, 0.79),
    // 按: separate over the wrists, draw back to the ribs, then push
    // forward and up as the sole settles and the weight returns.
    move(
      9.65,
      step(-0.07, 0.11, front),
      10,
      10,
      arm([-0.18, -0.06, 0.835], 54, [-0.68, 0.16, 0.72], [-0.46, -0.81, -0.35]),
      arm([-0.07, 0.11, 0.72], 48, [-0.63, 0.31, 0.71], [-0.17, -0.8, 0.57]),
    ),
    move(
      10.2,
      step(-0.028, 0.085, front),
      9,
      9,
      arm([0.05, -0.04, 0.845], 32, [-0.07, 0.22, 0.97], down),
      arm([0.05, -0.025, 0.845], 32, [-0.07, 0.24, 0.97], down),
    ),
    doublePush(10.95, back, 7, 8, arm([0.075, -0.225, 0.5], 30, [-0.14, 0.6, 0.79], [0, -0.8, 0.6])),
    doublePush(11.55, heel, 6, 8, arm([0.015, -0.45, 0.315], 22, [-0.14, 0.77, 0.62], [0, -0.62, 0.78])),
    doublePush(12.25, rolling, 7, 8, arm([0, -0.345, 0.58], 24, [-0.1, 0.88, 0.46], [0, -0.46, 0.88])),
    doublePush(13.35, bow, 9, 9, arm([0.01, -0.07, 0.91], 25, [-0.07, 0.99, 0.13], ahead)),
    move(
      13.72,
      step(-0.045, 0.09, front),
      10,
      12,
      softPush,
      arm([0.04, -0.115, 0.85], 28, [-0.09, 0.83, 0.55], [-0.06, -0.55, 0.83]),
    ),
    move(
      14.08,
      heel,
      13,
      19,
      arm([0.01, 0.03, 0.83], 31, [-0.18, 0.77, 0.62], [-0.22, -0.61, 0.76]),
      arm([0.14, -0.31, 0.73], 31, [-0.11, 0.42, 0.9], [-0.25, -0.88, 0.4]),
    ),
    move(
      14.44,
      step(0.124, 0, { to: [0.05, 0.052], up: 0.015, pitch: -2, turn: 8 }),
      16,
      26,
      arm([0.085, 0.005, 0.81], 37, [-0.36, 0.56, 0.75], [-0.31, -0.79, 0.52]),
      arm([0.235, -0.575, 0.5], 32, [-0.09, -0.19, 0.98], [-0.72, -0.68, -0.18]),
    ),
    move(
      15.08,
      home,
      17,
      29,
      arm([0.115, -0.05, 0.79], 42, [-0.53, 0.35, 0.77], [-0.32, -0.93, 0.2]),
      arm([0.21, -0.58, 0.395], 31, [-0.19, 0.03, 0.98], [-0.91, -0.08, -0.41]),
    ),
  ],
}

// 云手: turn first, then let one hand pass the eyes as the other draws
// the low arc. Exchange palms at the edge without rising between sides.
const cloudFoot: Leg = { ...foot, to: [0.09, 0] }
const cloudStance = pose(stance, { legs: { L: cloudFoot, R: cloudFoot } })
function cloud(at: number, x: number, turn: number, gaze: number, L: Arm, R: Arm): Key {
  return move(at, pose(cloudStance, { shift: [x, -0.018] }), turn, gaze, L, R)
}

const cloudToLeft = [
  cloud(
    0,
    0.099,
    -30,
    -44,
    arm([-0.45, -0.175, 0.525], 51, [-0.77, 0.58, 0.27], [-0.13, 0.28, -0.94]),
    arm([0.39, 0.01, 0.725], 29, [0.29, 0.67, 0.68], [0.31, -0.74, 0.6]),
  ),
  cloud(
    0.65,
    0.056,
    -15,
    -23,
    arm([-0.42, 0, 0.62], 51, [-0.84, 0.53, 0.11], inward),
    arm([0.52, -0.225, 0.605], 28, [0.53, 0.21, 0.82], [0.04, -0.97, 0.23]),
  ),
  cloud(
    1.4,
    -0.008,
    3,
    5,
    arm([-0.245, 0.08, 0.69], 44, [-0.88, 0.47, 0.08], inward),
    arm([0.44, -0.535, 0.425], 26, [0.32, -0.29, 0.9], [-0.4, -0.91, -0.16]),
  ),
  cloud(
    2,
    -0.061,
    19,
    34,
    arm([0.02, 0.09, 0.74], 39, [-0.66, 0.69, 0.3], [0.4, 0.68, -0.62]),
    arm([0.18, -0.57, 0.475], 24, [-0.34, -0.17, 0.92], [-0.91, -0.29, -0.35]),
  ),
  cloud(
    2.6,
    -0.096,
    31,
    53,
    arm([0.225, 0.06, 0.78], 32, [-0.2, 0.79, 0.58], [0.94, 0.3, -0.16]),
    arm([-0.145, -0.55, 0.52], 30, [-0.65, 0.04, 0.76], [-0.63, 0.67, -0.38]),
  ),
  cloud(
    3.2,
    -0.109,
    36,
    58,
    arm([0.32, 0.03, 0.79], 28, [0.17, 0.82, 0.55], [0.75, -0.46, 0.55]),
    arm([-0.335, -0.54, 0.54], 38, [-0.85, 0.22, 0.47], [-0.18, 0.82, -0.53]),
  ),
  cloud(
    3.65,
    -0.106,
    35,
    55,
    arm([0.35, 0.01, 0.76], 28, [0.24, 0.78, 0.58], [0.47, -0.59, 0.67]),
    arm([-0.415, -0.34, 0.54], 46, [-0.82, 0.44, 0.36], [-0.07, 0.57, -0.82]),
  ),
]

const cloudHands: Move = {
  id: 'cloud-hands',
  beats: 8,
  cycles: 6,
  alternate: false,
  keys: [...cloudToLeft, ...cloudToLeft.map((k) => flow(k.at + 4, mirror(k.pose)))],
}

// 十字手: open to the right with the eyes, gather low and rise with
// the right wrist outside. The elbows remain lower than the wrists.
const crossLow = arm([-0.17, -0.55, 0.46], 42, [-0.96, -0.05, 0.27], [-0.53, 0.15, -0.85])
const crossLeft = arm([-0.298, -0.07, 0.57], 58, [-0.81, 0.58, 0.02], inward)
const crossRight = arm([-0.298, -0.04, 0.775], 55, [-0.82, 0.57, 0.04], inward)
const crossHands: Move = {
  id: 'cross-hands',
  beats: 8,
  cycles: 2,
  alternate: false,
  keys: [
    move(
      0,
      step(-0.044, 0, foot),
      13,
      6,
      arm([0.11, -0.04, 0.84], 34, [0.05, 0.87, 0.49], [-0.89, -0.29, 0.34]),
      arm([0.16, -0.03, 0.855], 32, [0.11, 0.91, 0.4], ahead),
    ),
    move(
      0.85,
      step(0.027, -0.012, foot),
      -8,
      -29,
      arm([0.58, -0.04, 0.68], 29, [0.47, 0.78, 0.41], [0.4, -0.6, 0.7]),
      arm([0.66, 0.01, 0.59], 27, [0.6, 0.74, 0.28], [0.41, -0.61, 0.68]),
    ),
    move(
      1.6,
      step(0.089, -0.018, foot),
      -18,
      -55,
      arm([0.86, -0.085, 0.355], 26, [0.91, 0.32, 0.27], [0.16, -0.83, 0.54]),
      arm([0.92, 0.035, 0.205], 22, [0.91, 0.4, 0.09], [0.29, -0.81, 0.51]),
    ),
    move(
      2.25,
      step(0.069, -0.018, foot),
      -12,
      -37,
      arm([0.765, -0.39, 0.31], 24, [0.92, -0.24, 0.31], [-0.35, -0.91, 0.18]),
      arm([0.815, -0.315, 0.275], 23, [0.94, -0.18, 0.29], [-0.23, -0.95, 0.2]),
    ),
    move(
      2.95,
      step(-0.019, -0.016, foot),
      2,
      -5,
      arm([0.39, -0.66, 0.375], 26, [0.24, -0.25, 0.92], [-0.92, -0.43, -0.18]),
      arm([0.42, -0.645, 0.41], 26, [0.31, -0.25, 0.9], [-0.91, -0.42, -0.07]),
    ),
    move(
      3.55,
      step(-0.077, -0.011, foot),
      9,
      7,
      arm([-0.07, -0.55, 0.465], 33, [-0.67, -0.1, 0.72], [-0.8, 0, -0.59]),
      arm([-0.07, -0.535, 0.58], 32, [-0.66, -0.1, 0.73], [-0.87, 0, -0.5]),
    ),
    move(
      4.05,
      step(-0.085, -0.009, foot),
      8,
      5,
      crossLow,
      arm([-0.17, -0.495, 0.75], 42, [-0.87, -0.04, 0.42], [-0.59, 0.14, -0.8]),
    ),
    move(
      4.85,
      pose(stance, { rise: -0.008, shift: [-0.04, 0] }),
      3,
      1,
      arm([-0.24, -0.33, 0.495], 50, [-0.9, 0.42, -0.085], inward),
      arm([-0.24, -0.29, 0.785], 50, [-0.94, 0.33, 0.06], inward),
    ),
    move(5.9, ready, 0, 0, crossLeft, crossRight),
    move(
      6.65,
      ready,
      0,
      0,
      arm([-0.295, -0.035, 0.6], 60, [-0.76, 0.62, 0.21], [-0.28, 0, -0.96]),
      arm([-0.295, 0, 0.8], 57, [-0.76, 0.62, 0.21], [-0.28, 0, -0.96]),
    ),
    move(
      7.3,
      pose(stance, { rise: -0.006, shift: [-0.017, 0] }),
      6,
      4,
      arm([-0.125, -0.04, 0.69], 46, [-0.38, 0.86, 0.34], [-0.88, -0.45, 0.22]),
      arm([-0.115, 0.02, 0.89], 43, [-0.23, 0.86, 0.45], [-0.88, -0.45, 0.22]),
    ),
  ],
}

// 收势: gather from below once, roll the crossed palms down, separate them
// close to the chest, let the arms fall, and stand still to the end.
const closing: Move = {
  id: 'close',
  beats: 16,
  cycles: 1,
  alternate: false,
  keys: [
    flow(0, ready),
    move(
      0.85,
      pose(stance, { rise: -0.003 }),
      0,
      0,
      arm([0.28, -0.73, 0.305], 22, [0.19, -0.38, 0.9], [-0.97, -0.1, -0.12]),
      arm([0.31, -0.68, 0.38], 22, [0.19, -0.38, 0.9], [-0.97, -0.1, -0.12]),
    ),
    move(
      1.55,
      pose(stance, { rise: -0.005 }),
      0,
      0,
      arm([0.115, -0.555, 0.41], 29, [-0.3, 0.01, 0.94], [-0.93, 0.14, -0.33]),
      arm([0.12, -0.54, 0.53], 29, [-0.3, 0.01, 0.94], [-0.93, 0.14, -0.33]),
    ),
    move(
      2.2,
      pose(stance, { rise: -0.007 }),
      0,
      0,
      arm([-0.075, -0.545, 0.455], 34, [-0.86, 0, 0.5], [-0.76, 0, -0.65]),
      arm([-0.075, -0.53, 0.68], 34, [-0.86, 0, 0.5], [-0.76, 0, -0.65]),
    ),
    move(
      3.1,
      pose(stance, { rise: -0.005 }),
      0,
      0,
      arm([-0.23, -0.395, 0.45], 49, [-0.94, 0.34, -0.06], inward),
      arm([-0.23, -0.35, 0.755], 49, [-0.94, 0.34, -0.06], inward),
    ),
    move(4.4, ready, 0, 0, crossLeft, crossRight),
    move(
      5.6,
      ready,
      0,
      0,
      arm([-0.26, -0.03, 0.6], 55, [-0.86, 0.35, 0.15], [-0.51, -0.7, -0.5]),
      arm([-0.24, 0.01, 0.78], 52, [-0.66, 0.41, 0.63], [-0.51, -0.7, -0.5]),
    ),
    move(
      6.7,
      ready,
      0,
      0,
      arm([-0.05, -0.02, 0.66], 42, [-0.19, 0.22, 0.96], down),
      arm([-0.03, 0.01, 0.76], 40, [-0.31, 0.21, 0.93], down),
    ),
    sink(7.8, 0, arm([0.06, -0.05, 0.69], 38, [-0.08, 0.14, 0.99], down)),
    sink(9, 0, arm([0.06, -0.22, 0.62], 36, [-0.11, 0.28, 0.95], down)),
    sink(10.6, 0, arm([0.035, -0.55, 0.52], 28, [-0.05, 0, 0.99], down)),
    sink(12, 0, arm([0.25, -0.8, 0.255], 20, [0.17, -0.56, 0.84], [-0.6, -0.7, -0.49])),
    sink(13.1, 0, arm([0.175, -0.945, 0.125], 14, [0, -0.97, 0.24], [-0.98, -0.05, -0.16])),
    flow(14, ready),
  ],
}

export const taichi: Routine = {
  id: 'taichi',
  stop: 'taichi',
  bpm: 50,
  posture: 'stand',
  prop: 'none',
  moves: [commence, horseMane, brushKnee, repulseMonkey, birdsTail, cloudHands, crossHands, closing],
}
