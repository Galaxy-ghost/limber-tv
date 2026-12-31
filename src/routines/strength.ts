import { blend, pose, stand } from '../core/pose.ts'
import type { Arm, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

const inward: Reach = [-1, 0, 0]
const forward: Reach = [0, 0, 1]

function grip(to: Reach, elbow: number, palm: Reach): Arm {
  return { to, elbow, palm, hand: 'fist' }
}

function both(arm: Arm) {
  return { L: arm, R: arm }
}

const foot = { to: [0.065, 0] as const, turn: 18 }
const low = grip([0.28, -0.937, 0.12], 19, [-0.94, 0, 0.34])
const ready = pose(stand, { legs: { L: foot, R: foot }, arms: both(low) })

function lift(start: Pose, top: Pose): Key[] {
  return [
    { at: 0, pose: start, ease: 'settle' },
    { at: 2.25, pose: top, ease: 'settle' },
    { at: 3, pose: top, ease: 'settle' },
    { at: 7, pose: start, ease: 'settle' },
  ]
}

function lower(start: Pose, bottom: Pose): Key[] {
  return [
    { at: 0, pose: start, ease: 'settle' },
    { at: 4, pose: bottom, ease: 'settle' },
    { at: 4.5, pose: bottom, ease: 'settle' },
    { at: 7, pose: start, ease: 'settle' },
  ]
}

const transfer = pose(ready, { shift: [0.11, 0], rise: -0.022 })
const out = pose(transfer, {
  rise: -0.055,
  arms: { L: grip([0.27, -0.89, -0.23], 22, inward), R: grip([0.22, -0.59, 0.59], 12, inward) },
  legs: { L: { to: [0.255, 0], pitch: 15 } },
})
const passing = pose(transfer, {
  rise: -0.04,
  arms: { L: grip([0.3, -0.927, -0.04], 19, inward), R: grip([0.25, -0.81, 0.39], 13, inward) },
  legs: { L: { to: [0.16, 0], up: 0.055, pitch: 8 } },
})
const seatedStep = pose(out, { legs: { L: { to: [0.56, 0], turn: 47, pitch: 0 } } })
const seatedPass = pose(passing, { legs: { L: { up: 0.13, turn: 24 } } })
const warm: Move = {
  id: 'warm-swing',
  beats: 8,
  cycles: 8,
  alternate: true,
  view: 12,
  keys: [
    { at: 0, pose: ready, ease: 'settle' },
    { at: 1, pose: transfer, ease: 'settle' },
    { at: 2, pose: passing, ease: 'flow' },
    { at: 3, pose: out, ease: 'flow' },
    { at: 4, pose: out, ease: 'settle' },
    { at: 5.5, pose: passing, ease: 'flow' },
    { at: 7, pose: transfer, ease: 'flow' },
  ],
  seated: [
    { at: 0, pose: ready, ease: 'settle' },
    { at: 1.5, pose: seatedPass, ease: 'flow' },
    { at: 3, pose: seatedStep, ease: 'flow' },
    { at: 4, pose: seatedStep, ease: 'settle' },
    { at: 6, pose: seatedPass, ease: 'flow' },
    { at: 7.75, pose: ready, ease: 'flow' },
  ],
}

// Three points on the forearm's arc keep the elbow beside the ribs as the palm turns up.
const curlStart = pose(ready, { arms: both(grip([0.16, -0.96, 0.19], 10, [-0.35, 0, 0.94])) })
const curlHalf = pose(ready, { arms: both(grip([0.14, -0.5, 0.5], 6, [0, 1, 0])) })
const curlTop = pose(ready, { arms: both(grip([0.12, -0.12, 0.33], 7, [0, 0.66, -0.75])) })
function curlKeys(start: Pose): Key[] {
  return [
    { at: 0, pose: start, ease: 'settle' },
    { at: 1.3, pose: curlHalf, ease: 'flow' },
    { at: 2.5, pose: curlTop, ease: 'flow' },
    { at: 3, pose: curlTop, ease: 'settle' },
    { at: 4.7, pose: curlHalf, ease: 'flow' },
    { at: 7, pose: start, ease: 'flow' },
  ]
}
const curl: Move = {
  id: 'biceps-curl',
  beats: 8,
  cycles: 8,
  alternate: false,
  view: 32,
  near: true,
  keys: curlKeys(curlStart),
  seated: curlKeys(pose(ready, { arms: both(grip([0.335, -0.9, 0.22], 21, inward)) })),
}

const squat = pose(ready, {
  shift: [0, -0.27],
  // A high chair. Below -0.35 the view switches to sitting and draws a stool.
  rise: -0.345,
  bend: [35, 0],
  head: [-14, 0, 0],
  arms: both(grip([0.23, -0.79, 0.55], 12, inward)),
})
// Send the hips back early so the knees stay over the feet through the descent.
const halfSquat = pose(blend(ready, squat, 0.5), { shift: [0, -0.195] })
const stretchLeg = pose(ready, { legs: { L: { to: [0.065, 1], up: 0.66, pitch: -56 } } })
const sitSquat: Move = {
  id: 'sit-squat',
  beats: 8,
  cycles: 8,
  alternate: true,
  view: 22,
  keys: [
    { at: 0, pose: ready, ease: 'settle' },
    { at: 2, pose: halfSquat, ease: 'flow' },
    { at: 4, pose: squat, ease: 'flow' },
    { at: 4.5, pose: squat, ease: 'settle' },
    { at: 5.75, pose: halfSquat, ease: 'flow' },
    { at: 7, pose: ready, ease: 'flow' },
  ],
  seated: lift(ready, stretchLeg),
}

const rack = pose(ready, { arms: both(grip([0.405, 0.235, 0.145], 24, forward)) })
const overhead = pose(ready, { arms: both({ ...grip([0.1, 0.975, 0.12], 77, forward), shrug: 0.03 }) })
const press: Move = {
  id: 'overhead-press',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: lift(rack, overhead),
}

const hinged = pose(ready, {
  shift: [0, -0.205],
  rise: -0.056,
  bend: [43, 0],
  head: [-6, 0, 0],
  arms: both(grip([0.18, -0.72, 0.66], 12, inward)),
})
// The seat limits a forward bend to 18 degrees. Let the bells hang beside the stool.
const underKnee = { to: [0, -0.42] as const, turn: 0 }
const seatedReady = pose(ready, { legs: { L: underKnee, R: underKnee } })
const sittingForward = pose(hinged, {
  legs: seatedReady.legs,
  arms: both(grip([0.33, -0.89, 0.3], 20, inward)),
})
const hinge: Move = {
  id: 'hip-hinge',
  beats: 8,
  cycles: 8,
  alternate: false,
  view: 36,
  keys: lower(ready, hinged),
  seated: lower(seatedReady, sittingForward),
}

const pulled = pose(hinged, { arms: both(grip([0.165, -0.575, 0.215], 12, inward)) })
const seatedPull = pose(sittingForward, { arms: both(grip([0.32, -0.57, 0.2], 21, inward)) })
const row: Move = {
  id: 'bent-row',
  beats: 8,
  cycles: 8,
  alternate: false,
  view: 36,
  keys: lift(hinged, pulled),
  seated: lift(sittingForward, seatedPull),
}

const shoulderHigh = pose(ready, { arms: both(grip([0.895, 0, 0.398], 90, [0, -1, 0])) })
const sideRaise: Move = {
  id: 'side-raise',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: lift(ready, shoulderHigh),
}

const tucked = pose(hinged, { arms: both(grip([0.14, -0.66, 0.21], 9, inward)) })
// A point halfway along the forearm's arc keeps the elbow at the ribs.
const halfBack = pose(hinged, { arms: both(grip([0.161, -0.897, -0.058], 8, inward)) })
const back = pose(hinged, { arms: both(grip([0.135, -0.898, -0.415], 25, inward)) })
const seatedTuck = pose(sittingForward, { arms: both(grip([0.32, -0.64, 0.2], 21, inward)) })
const seatedHalfBack = pose(sittingForward, { arms: both(grip([0.378, -0.841, -0.061], 18, inward)) })
const seatedBack = pose(sittingForward, { arms: both(grip([0.341, -0.853, -0.393], 31, inward)) })
function extendKeys(start: Pose, half: Pose, top: Pose): Key[] {
  return [
    { at: 0, pose: start, ease: 'settle' },
    { at: 1.2, pose: half, ease: 'flow' },
    { at: 2.25, pose: top, ease: 'flow' },
    { at: 3, pose: top, ease: 'settle' },
    { at: 5, pose: half, ease: 'flow' },
    { at: 7, pose: start, ease: 'flow' },
  ]
}
const extend: Move = {
  id: 'arm-extend',
  beats: 8,
  cycles: 8,
  alternate: false,
  view: 36,
  keys: extendKeys(tucked, halfBack, back),
  seated: extendKeys(seatedTuck, seatedHalfBack, seatedBack),
}

// The weights are down, and the hands lie on the back of a chair.
const onChair: Arm = { to: [0.14, -0.64, 0.62], elbow: 18, palm: [0, -1, 0], hand: 'open' }
const holding = pose(ready, { arms: both(onChair) })
const pointed = { pitch: 32 }
const heels = pose(holding, { rise: 0.083, shift: [0, 0.108], legs: { L: pointed, R: pointed } })
const resting = pose(stand, { legs: seatedReady.legs })
const calfRaise: Move = {
  id: 'calf-raise',
  beats: 8,
  cycles: 8,
  alternate: false,
  view: 34,
  keys: lift(holding, heels),
  seated: lift(resting, pose(resting, { legs: { L: { pitch: 80 }, R: { pitch: 80 } } })),
}

const empty: Arm = { ...low, hand: 'open' }
const loose = pose(ready, { arms: both(empty) })
const letGo: Move = {
  id: 'let-go',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: [
    { at: 0, pose: loose, ease: 'settle' },
    { at: 2, pose: pose(loose, { round: 4, arms: both({ ...empty, shrug: 0.055 }) }), ease: 'flow' },
    { at: 4, pose: pose(loose, { round: -7, arms: both({ ...empty, shrug: 0.025 }) }), ease: 'flow' },
    { at: 7, pose: loose, ease: 'flow' },
  ],
}

export const strength: Routine = {
  id: 'strength',
  bpm: 100,
  posture: 'stand',
  prop: 'dumbbell',
  // An upright move after every bent one rests the back.
  moves: [warm, sitSquat, curl, hinge, press, row, sideRaise, extend, calfRaise, letGo],
}
