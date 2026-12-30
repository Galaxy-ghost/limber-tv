import { pose, stand } from '../core/pose.ts'
import type { Arm, Key, Move, Pose, Reach, Routine } from '../core/types.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

function both(to: Reach, elbow: number) {
  return { L: { to, elbow }, R: { to, elbow } }
}

// The midline is at out -0.294. Two palms touch when each centre stops 4.5 cm short of it.
const palm = -0.224

const planted = { to: [0.075, 0] as const, turn: 10 }
const base = pose(stand, { rise: -0.014, legs: { L: planted, R: planted } })
const beats = [0, 1, 2, 3, 4, 5, 6, 7] as const

/** Side sway in metres, two beats to each side. */
function sway(beat: number, width: number): Pose['shift'] {
  return [beat % 4 < 2 ? -width : width, 0]
}

function rub(beat: number): Key {
  const left = beat % 2 === 0
  const high: Arm = { to: [palm, -0.04, 0.5], elbow: 74, hand: 'open' }
  const low: Arm = { to: [palm, -0.24, 0.48], elbow: 58, hand: 'open' }
  return {
    at: beat,
    ease: 'flow',
    pose: pose(base, {
      rise: left ? -0.01 : -0.024,
      shift: sway(beat, 0.022),
      twist: left ? 4 : -4,
      bend: [2, left ? -2 : 2],
      head: [9, left ? -3 : 3, 0],
      arms: left ? { L: high, R: low } : { L: low, R: high },
    }),
  }
}

const rubHands: Move = { id: 'rub-hands', beats: 8, cycles: 4, alternate: false, keys: beats.map(rub) }

/** One marching step: the foot lands on the beat, the weight follows, then the other knee lifts. */
function step(beat: number, land: Pose, gather: Pose, lift: Pose): Key[] {
  const left = beat % 2 === 0
  const x = left ? -1 : 1
  const knee = { up: 0.095, to: [0.035, 0.06] as const, pitch: 8 }
  return [
    { at: beat, ease: 'settle', pose: pose(land, { rise: -0.024, shift: [0.02 * x, 0], twist: -3 * x }) },
    { at: beat + 0.2, ease: 'flow', pose: pose(gather, { rise: -0.012, shift: [0.062 * x, 0] }) },
    {
      at: beat + 0.55,
      ease: 'flow',
      pose: pose(lift, {
        rise: -0.014,
        shift: [0.088 * x, 0],
        twist: 3 * x,
        bend: [lift.bend[0], x],
        legs: left ? { R: knee } : { L: knee },
      }),
    },
  ]
}

const clapHeights = [-0.24, -0.24, -0.24, -0.24, -0.18, -0.1, -0.02, -0.12] as const

const palmClap: Move = {
  id: 'palm-clap',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand(clapHeights, (up, beat) => {
    const nod = -up * 20
    return step(
      beat,
      pose(stand, { head: [nod, 0, 0], arms: both([palm, up, 0.55], 55) }),
      pose(stand, { head: [nod, 0, 0], arms: both([palm + 0.05, up, 0.54], 58) }),
      pose(stand, { head: [nod, 0, 0], bend: [-1, 0], arms: both([-0.02, up - 0.02, 0.5], 62) }),
    )
  }),
}

function web(beat: number): Key[] {
  const leftOnTop = beat < 4
  const top: Arm = { to: [-0.245, -0.45, 0.44], elbow: 68, hand: 'open' }
  const under: Arm = { to: [-0.245, -0.575, 0.41], elbow: 52, hand: 'open' }
  const above: Arm = { to: [-0.03, -0.32, 0.44], elbow: 78, hand: 'open' }
  const below: Arm = { to: [-0.03, -0.64, 0.38], elbow: 46, hand: 'open' }
  const tilt = leftOnTop ? -2 : 2
  const meet = pose(base, {
    rise: -0.026,
    shift: sway(beat, 0.03),
    bend: [4, tilt],
    head: [14, 0, 0],
    arms: leftOnTop ? { L: top, R: under } : { L: under, R: top },
  })
  // The hands trade places while they are apart before beats 1 and 5.
  const nextLeftOnTop = beat % 4 === 3 ? !leftOnTop : leftOnTop
  const part = pose(meet, {
    rise: -0.008,
    bend: [2, tilt],
    head: [10, 0, 0],
    arms: nextLeftOnTop ? { L: above, R: below } : { L: below, R: above },
  })
  return [
    { at: beat, pose: meet, ease: 'settle' },
    { at: beat + 0.5, pose: part, ease: 'settle' },
  ]
}

const thumbWeb: Move = {
  id: 'thumb-web',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand(beats, web),
}

function handBack(beat: number): Key[] {
  const leftIsStill = beat < 4
  const x = leftIsStill ? -1 : 1
  const still: Arm = { to: [-0.27, -0.56, 0.43], elbow: 42, hand: 'open' }
  const pat: Arm = { to: [-0.3, -0.42, 0.45], elbow: 72, hand: 'open' }
  const raised: Arm = { to: [-0.22, -0.18, 0.47], elbow: 80, hand: 'open' }
  const contact = pose(base, {
    rise: -0.026,
    shift: [0.03 * x, 0],
    twist: -5 * x,
    bend: [4, 0],
    head: [16, 0, 0],
    arms: leftIsStill ? { L: still, R: pat } : { L: pat, R: still },
  })
  const up = pose(contact, {
    rise: -0.01,
    bend: [2, 0],
    head: [11, 0, 0],
    arms: leftIsStill ? { R: raised } : { L: raised },
  })
  // Both hands rise apart to trade roles, so neither one passes through the other.
  const change = pose(up, {
    shift: [0, 0],
    twist: 0,
    arms: both([-0.1, -0.36, 0.48], 64),
  })
  return [
    { at: beat, pose: contact, ease: 'settle' },
    { at: beat + 0.5, pose: beat % 4 === 3 ? change : up, ease: 'settle' },
  ]
}

const handBacks: Move = {
  id: 'hand-backs',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand(beats, handBack),
}

function lace(beat: number): Key[] {
  const x = beat % 4 < 2 ? -1 : 1
  const laced = pose(base, {
    rise: -0.026,
    shift: [0.035 * x, 0],
    bend: [2, 0],
    head: [8, 0, 0],
    // Fingers slide between each other, so the hands overlap more than flat palms do.
    arms: both([-0.255, -0.2, 0.46], 84),
  })
  return [
    { at: beat, pose: laced, ease: 'settle' },
    { at: beat + 0.25, pose: pose(laced, { rise: -0.022 }), ease: 'settle' },
    {
      at: beat + 0.62,
      pose: pose(laced, { rise: -0.008, bend: [-1, 0], arms: both([-0.138, -0.2, 0.46], 88) }),
      ease: 'settle',
    },
  ]
}

const fingerLace: Move = {
  id: 'finger-lace',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand(beats, lace),
}

// Each contact sits on the surface of the outstretched arm, which has the same place in both halves.
const patted = [
  [[-0.556, 0.07, 0.18], 52],
  [[-0.553, -0.07, 0.24], 60],
  [[-0.55, -0.17, 0.29], 66],
  [[-0.533, -0.25, 0.33], 73],
  [[-0.514, -0.253, 0.376], 69],
  [[-0.486, -0.227, 0.495], 61],
  [[-0.458, -0.201, 0.614], 54],
  [[-0.436, -0.175, 0.708], 48],
  [[-0.436, -0.172, 0.732], 47],
  [[-0.492, -0.181, 0.649], 52],
  [[-0.562, -0.187, 0.546], 57],
  [[-0.632, -0.193, 0.442], 60],
  [[-0.7, -0.19, 0.36], 63],
  [[-0.66, -0.115, 0.32], 60],
  [[-0.62, -0.03, 0.255], 56],
  [[-0.556, 0.07, 0.18], 52],
] as const satisfies readonly (readonly [Reach, number])[]

function armPat([to, elbow]: readonly [Reach, number], beat: number): Key[] {
  const palmUp = beat < 8
  const contact = pose(base, {
    rise: -0.026,
    shift: [-0.03, 0],
    twist: -9,
    bend: [3, 0],
    head: [12, 0, 16 - 14 * to[2]],
    arms: { L: { to: [-0.12, -0.32, 0.74], elbow: palmUp ? 8 : 48 }, R: { to, elbow } },
  })
  const lift = pose(contact, {
    rise: -0.012,
    arms: { R: { to: [to[0] - 0.02, to[1] + 0.12, to[2] + 0.09], elbow: elbow + 6 } },
  })
  // After the last pat the arms pass each other side by side, on the way to the mirrored half.
  const change = pose(base, { rise: -0.012, head: [6, 0, 0], arms: both([-0.02, -0.12, 0.6], 40) })
  return [
    { at: beat, pose: contact, ease: 'settle' },
    { at: beat + 0.5, pose: beat === 15 ? change : lift, ease: 'settle' },
  ]
}

const armPatting: Move = {
  id: 'arm-pat',
  view: 28,
  beats: 16,
  cycles: 4,
  alternate: true,
  keys: expand(patted, armPat),
}

function shoulderPat(beat: number): Key[] {
  const right = beat < 4
  const x = right ? -1 : 1
  const pat: Arm = { to: [-0.556, 0.078, 0.195], elbow: 56, hand: 'open' }
  const lifted: Arm = { to: [-0.634, 0.242, 0.273], elbow: 54, hand: 'open' }
  const support: Arm = { to: [-0.312, -0.24, 0.426], elbow: 40, hand: 'open' }
  const contact = pose(base, {
    rise: -0.026,
    shift: [0.035 * x, 0],
    twist: -8 * x,
    bend: [2, 0],
    head: [4, 0, -8 * x],
    arms: right ? { R: pat, L: support } : { L: pat, R: support },
  })
  const up = pose(contact, { rise: -0.012, arms: right ? { R: lifted } : { L: lifted } })
  const change = pose(base, { rise: -0.01, arms: both([-0.12, -0.12, 0.5], 50) })
  return [
    { at: beat, pose: contact, ease: 'settle' },
    { at: beat + 0.5, pose: beat % 4 === 3 ? change : up, ease: 'settle' },
  ]
}

const shoulderPatting: Move = {
  id: 'shoulder-pat',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand(beats, shoulderPat),
}

const inFront = pose(stand, { bend: [2, 0], arms: both([palm, -0.14, 0.76], 36) })
const leavingFront = pose(stand, { arms: both([-0.13, -0.32, 0.7], 36) })
const slopingDown = pose(stand, { arms: both([0.14, -0.62, 0.58], 34) })
const beside = pose(stand, { arms: both([0.34, -0.9, 0.08], 38) })
const passing = pose(stand, { arms: both([0.36, -0.88, -0.1], 42) })
const passingForward = pose(stand, { arms: both([0.3, -0.84, 0.3], 36) })
const around = pose(stand, { bend: [-1, 0], arms: both([0.16, -0.78, -0.42], 48) })
const behind = pose(stand, { bend: [-2, 0], arms: both([-0.224, -0.72, -0.37], 46) })
const leavingBehind = pose(stand, { bend: [-2, 0], arms: both([-0.1, -0.74, -0.42], 48) })

function frontBack(start: number): Key[] {
  return [
    ...step(start, inFront, leavingFront, slopingDown),
    ...step(start + 1, beside, passing, around),
    ...step(start + 2, behind, leavingBehind, around),
    ...step(start + 3, beside, passingForward, slopingDown),
  ]
}

const frontAndBack: Move = {
  id: 'front-back',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: [...frontBack(0), ...frontBack(4)],
}

const thigh = [
  [[0.07, -0.824, 0.068], 73, 14],
  [[0.06, -0.911, 0.132], 72, 16],
  [[0.069, -0.95, 0.18], 72, 18],
  [[0.076, -0.955, 0.23], 70, 20],
  [[-0.107, -0.89, 0.4], 57, 20],
  [[-0.123, -0.9, 0.36], 58, 18],
  [[-0.13, -0.855, 0.33], 57, 16],
  [[-0.13, -0.78, 0.29], 55, 14],
] as const satisfies readonly (readonly [Reach, number, number])[]

function thighPat([to, elbow, lean]: readonly [Reach, number, number], beat: number): Key[] {
  const contact = pose(base, {
    rise: -0.026,
    shift: [0, -0.03],
    bend: [lean, 0],
    head: [8, 0, 0],
    arms: both(to, elbow),
  })
  const outer = beat < 3 || beat === 7
  const away: Reach = outer
    ? [to[0] + 0.2, to[1] + 0.1, to[2] + 0.06]
    : [to[0] + 0.05, to[1] + 0.12, to[2] + 0.14]
  return [
    { at: beat, pose: contact, ease: 'settle' },
    {
      at: beat + 0.5,
      pose: pose(contact, { rise: -0.012, bend: [lean - 2, 0], arms: both(away, elbow) }),
      ease: 'settle',
    },
  ]
}

const thighPatting: Move = {
  id: 'thigh-pat',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: expand(thigh, thighPat),
}

const shakes = Array.from({ length: 32 }, (_, quarter): Key => {
  const beat = quarter / 4
  const sink = Math.max(0, beat - 3) / 5
  const flick = quarter % 2 === 0 ? 1 : -1
  const breath = beat < 4 ? beat / 4 : (8 - beat) / 4
  const arm = both(
    [0.1 + 0.1 * sink + 0.03 * flick, -0.68 - 0.2 * sink + 0.06 * flick, 0.5 - 0.34 * sink],
    34 + 7 * flick,
  )
  return {
    at: beat,
    ease: 'flow',
    pose: pose(base, {
      rise: -0.026 + 0.018 * breath,
      shift: [0.03 * Math.sin((beat * Math.PI) / 4), 0],
      bend: [3 - 4 * breath, 0],
      head: [7 - 5 * breath, 0, 0],
      arms: arm,
    }),
  }
})

const shakeOut: Move = { id: 'shake-out', beats: 8, cycles: 4, alternate: false, keys: shakes }

export const clap: Routine = {
  id: 'clap',
  bpm: 96,
  posture: 'stand',
  prop: 'none',
  moves: [
    rubHands,
    palmClap,
    thumbWeb,
    handBacks,
    fingerLace,
    armPatting,
    shoulderPatting,
    frontAndBack,
    thighPatting,
    shakeOut,
  ],
}
