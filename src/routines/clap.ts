import { joints, solve } from '../core/body.ts'
import { blend, mirror, pose, stand } from '../core/pose.ts'
import { seat } from '../core/seat.ts'
import type { Arm, Key, Move, Pose, Reach, Routine } from '../core/types.ts'
import { add, chestSpot, palmAt, type Spot, type Strike, strike } from './touch.ts'

/** Joins the keys of repeated phrases. The ES2017 library we target has no flatMap. */
function expand<T>(items: readonly T[], phrase: (item: T, index: number) => Key[]) {
  return ([] as Key[]).concat(...items.map(phrase))
}

type Patted = Partial<Arm>

function same(arm: Patted) {
  return { L: arm, R: arm }
}

/** One arm for the left hand and one for the right, or the other way round. */
function pair(leftFirst: boolean, one: Patted, other: Patted) {
  return leftFirst ? { L: one, R: other } : { L: other, R: one }
}

/** How far the hands are back 0.18 beats before a strike, for a short clap and for a long way round. */
const crisp = 0.4
const gentle = 0.62

/** Two palms touch when the middle of each hand stops this far from the midline. */
const touching = 0.036
const inward: Reach = [-1, 0, 0]

/** Palm toward palm, `apart` metres from the midline to the middle of each hand. */
function facing(apart: number, up: number, front: number, point: Reach, elbow: number) {
  return same({ ...palmAt([apart, up, front], point, inward), elbow })
}

const planted = { to: [0.075, 0] as const, turn: 10 }
const base = pose(stand, { rise: -0.014, legs: { L: planted, R: planted } })
const beats = [0, 1, 2, 3, 4, 5, 6, 7] as const

/** Side sway in metres, two beats to each side. */
function sway(beat: number, width: number): Pose['shift'] {
  return [beat % 4 < 2 ? -width : width, 0]
}

const prayer: Reach = [0, 0.8, 0.6]

function rub(beat: number): Key {
  const left = beat % 2 === 0
  const hand = (up: number, elbow: number): Patted => ({
    ...palmAt([touching, up, 0.29], prayer, inward),
    elbow,
  })
  return {
    at: beat,
    ease: 'flow',
    pose: pose(base, {
      rise: left ? -0.01 : -0.018,
      shift: sway(beat, 0.018),
      head: [10, 0, 0],
      arms: pair(left, hand(-0.09, 66), hand(-0.19, 56)),
    }),
  }
}

const rubHands: Move = {
  id: 'rub-hands',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: beats.map(rub),
}

/** One marching step on the beat: the foot is down, the weight follows, then the other knee lifts. */
function step(beat: number, arms: Strike, closed: number): Key[] {
  const left = beat % 2 === 0
  const x = left ? -1 : 1
  const knee = { up: 0.095, to: [0.035, 0.06] as const, pitch: 8 }
  const falling = { up: 0.042, to: [0.035, 0.03] as const, pitch: 4 }
  const [hit, leaving, open, closing] = strike(beat, arms, closed)
  if (!hit || !leaving || !open || !closing) return []
  const lifted = (leg: typeof knee | typeof falling) => (left ? { R: leg } : { L: leg })
  return [
    { ...hit, pose: pose(hit.pose, { rise: -0.024, shift: [0.02 * x, 0] }) },
    { ...leaving, pose: pose(leaving.pose, { rise: -0.014, shift: [0.062 * x, 0] }) },
    { ...open, pose: pose(open.pose, { rise: -0.014, shift: [0.088 * x, 0], legs: lifted(knee) }) },
    { ...closing, pose: pose(closing.pose, { rise: -0.016, shift: [0.045 * x, 0], legs: lifted(falling) }) },
  ]
}

const clapHeights = [-0.13, -0.13, -0.13, -0.13, -0.1, -0.07, -0.04, -0.08] as const

/** Full palms meet, fingers up. Between claps the same palms stay turned to each other. */
function palms(beat: number) {
  const up = clapHeights[beat % 8] ?? 0
  const head: Pose['head'] = [2 - 40 * up, 0, 0]
  return {
    hit: pose(stand, { head, arms: facing(touching, up, 0.3, prayer, 32) }),
    open: pose(stand, { head, arms: facing(0.2, up, 0.29, [0.16, 0.85, 0.5], 26) }),
  }
}

const palmClap: Move = {
  id: 'palm-clap',
  joinBeats: { body: 1 },
  beats: 8,
  cycles: 8,
  alternate: false,
  near: true,
  keys: expand(beats, (beat) => step(beat, [palms(beat).hit, palms(beat).open, palms(beat + 1).hit], crisp)),
}

/** Beats 1 to 4 belong to the left hand, 5 to 8 to the right. */
function leftHalf(beat: number) {
  return beat % 8 < 4
}

interface Struck {
  hit: Pose
  open: Pose
}

/** Strikes on every beat, with the hands in `change` on the way from one half to the other. */
function striking(phrase: (left: boolean, beat: number) => Struck, change: Pose) {
  return expand(beats, (beat) => {
    const now = phrase(leftHalf(beat), beat)
    const next = phrase(leftHalf(beat + 1), beat + 1)
    return leftHalf(beat) === leftHalf(beat + 1)
      ? strike(beat, [now.hit, now.open, next.hit], crisp)
      : strike(beat, [now.hit, change, next.hit], gentle)
  })
}

// The top hand lies palm down and the lower one palm up, both slanting forward, so the two open
// webs knock into each other and the pale palm tells them apart.
function web(apart: number) {
  const over: Patted = {
    ...palmAt([0.04 + apart, -0.26 + apart * 0.45, 0.34], [-0.72, -0.2, 0.66], [0, -0.88, -0.48]),
    elbow: 64,
  }
  const under: Patted = {
    ...palmAt([0.04 + apart, -0.29 - apart * 0.45, 0.3], [-0.72, -0.15, 0.68], [0, 0.88, 0.48]),
    elbow: 34,
  }
  return { over, under }
}

const thumbWeb: Move = {
  id: 'thumb-web',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: striking(
    (left, beat) => {
      const hit = pose(base, {
        rise: -0.022,
        shift: sway(beat, 0.025),
        head: [14, 0, 0],
        arms: pair(left, web(0).over, web(0).under),
      })
      return {
        hit,
        open: pose(hit, { rise: -0.01, head: [12, 0, 0], arms: pair(left, web(0.12).over, web(0.12).under) }),
      }
    },
    pose(base, {
      rise: -0.01,
      head: [12, 0, 0],
      arms: same({ ...palmAt([0.17, -0.27, 0.32], [-0.75, -0.2, 0.5], [0, -0.5, -0.8]), elbow: 56 }),
    }),
  ),
}

/** Out of the back of the resting hand, which slopes toward the viewer. */
const backOfHand: Reach = [0, 0.75, 0.66]
const intoBack: Reach = [0, -0.75, -0.66]
const resting: Spot = [0.01, -0.35, 0.27]

function handBack(left: boolean, beat: number): Struck {
  const still: Patted = { ...palmAt(resting, [-0.85, -0.3, 0.34], intoBack), elbow: 48 }
  const pat = (lift: number): Patted => ({
    ...palmAt(add([-0.01, resting[1], resting[2]], backOfHand, 0.066 + lift), [-0.85, 0.3, -0.34], intoBack),
    elbow: 72,
  })
  const hit = pose(base, {
    rise: -0.022,
    shift: sway(beat, 0.02),
    head: [15, 0, left ? 4 : -4],
    arms: pair(left, still, pat(0)),
  })
  return { hit, open: pose(hit, { rise: -0.012, arms: pair(left, still, pat(0.17)) }) }
}

const handBacks: Move = {
  id: 'hand-backs',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  // Both hands draw apart to trade roles, so neither one passes through the other.
  keys: striking(
    handBack,
    pose(base, {
      rise: -0.012,
      head: [12, 0, 0],
      arms: same({ ...palmAt([0.15, -0.27, 0.34], [-0.8, 0, 0.3], intoBack), elbow: 60 }),
    }),
  ),
}

// Fingers cross each other down to the roots, 9 cm from each wrist, with the thumbs up.
function lace(apart: number) {
  return same({ ...palmAt([0.02 + apart, -0.2, 0.32], [-0.88, -0.12, 0.42], [-0.3, 0, -1]), elbow: 72 })
}

const laced = pose(base, { rise: -0.022, head: [10, 0, 0], arms: lace(0) })
const unlaced = pose(base, { rise: -0.01, head: [9, 0, 0], arms: lace(0.14) })

const fingerLace: Move = {
  id: 'finger-lace',
  beats: 8,
  cycles: 4,
  alternate: false,
  near: true,
  keys: expand(beats, (beat) => {
    const at = (p: Pose, b: number) => pose(p, { shift: sway(b, 0.03) })
    return strike(beat, [at(laced, beat), at(unlaced, beat), at(laced, beat + 1)], crisp)
  }),
}

interface Pat {
  /** 0 shoulder, 1 elbow, 2 wrist, 3 fingertips of the arm that is patted. */
  along: number
  outer: boolean
}

const pats: readonly Pat[] = [
  ...[0.1, 0.4, 0.72, 1, 1.3, 1.6, 1.92, 2.3].map((along) => ({ along, outer: false })),
  ...[2.3, 1.95, 1.65, 1.35, 1, 0.7, 0.38, 0.08].map((along) => ({ along, outer: true })),
]

/** The arm that is patted: long, elbow soft, inside up for the way down and outside up for the way back. */
function offered(outer: boolean): Patted {
  return outer
    ? { to: [-0.16, -0.24, 0.8], elbow: 40, palm: [0, -1, 0], point: [-0.1, -0.1, 1] }
    : { to: [-0.16, -0.24, 0.8], elbow: 6, palm: [0, 1, 0.1], point: [-0.1, -0.1, 1] }
}

function armPat({ along, outer }: Pat): Struck {
  const arm = offered(outer)
  const body = solve(pose(stand, { arms: { L: arm } }), joints())
  const line = [body.L.shoulder, body.L.elbow, body.L.hand, body.L.tip].map((p) => chestSpot(body, p, 1))
  const i = Math.min(2, Math.floor(along))
  const from = line[i] ?? line[0],
    to = line[i + 1] ?? from
  if (!from || !to) throw new Error('An arm has four points')
  const t = along - i
  const spot: Spot = [
    from[0] + (to[0] - from[0]) * t,
    from[1] + (to[1] - from[1]) * t,
    from[2] + (to[2] - from[2]) * t,
  ]
  // The patting hand comes from the front at the shoulder and from above along the forearm.
  const upper = Math.max(0, 1 - along)
  const away: Reach = outer
    ? [-0.35 * upper, 0.9 - 0.3 * upper, 0.3 + 0.55 * upper]
    : [0.1, 0.95 - 0.55 * upper, 0.25 + 0.6 * upper]
  const into: Reach = [-away[0], -away[1], -away[2]]
  const point: Reach = [-0.85, 0.35 * upper, (outer ? 0.1 : 0.3) - upper]
  const thick = 0.072 + 0.018 * upper
  const patting = (lift: number): Patted => ({
    ...palmAt(add(spot, away, thick + lift), point, into),
    elbow: 58 - 10 * Math.max(0, along - 1.5),
  })
  const hit = pose(base, {
    rise: -0.022,
    shift: [-0.02, 0],
    head: [12 + 4 * Math.min(1, along), 0, 24 - 8 * along],
    arms: { L: arm, R: patting(0) },
  })
  return { hit, open: pose(hit, { rise: -0.013, arms: { L: arm, R: patting(0.09) } }) }
}

const apart = pose(base, {
  rise: -0.013,
  head: [6, 0, 0],
  arms: same({ to: [-0.02, -0.14, 0.66], elbow: 40, palm: [-0.4, -0.9, 0] }),
})

const armPatting: Move = {
  id: 'arm-pat',
  view: 28,
  beats: 16,
  cycles: 4,
  alternate: true,
  keys: expand(pats, (pat, beat) => {
    const now = armPat(pat)
    const following = pats[beat + 1]
    if (following) return strike(beat, [now.hit, now.open, armPat(following).hit], crisp)
    // The arms pass each other side by side on the way to the mirrored half.
    const first = armPat(pats[0] ?? pat).hit
    return strike(beat, [now.hit, apart, mirror(first)], gentle)
  }),
}

function shoulderPat(left: boolean, beat: number): Struck {
  const x = left ? 1 : -1
  const pat = (lift: number): Patted => ({
    ...palmAt(
      [-0.165 - lift * 0.15, 0.075 + lift * 0.65, 0.07 + lift * 1.1],
      [-0.68, -0.15 + lift * 1.5, -0.72],
      [-0.1, -1, 0.2],
    ),
    elbow: 30,
  })
  // The other hand carries the elbow from below, wherever the pat takes it.
  const supported = (arm: Patted): Patted => {
    const body = solve(pose(stand, { arms: { R: arm } }), joints())
    const [out, up, front] = chestSpot(body, body.R.elbow, -1)
    return { ...palmAt([out, up - 0.085, front], [-0.75, 0.1, 0.6], [0, 1, -0.1]), elbow: 14 }
  }
  const at = (lift: number, rise: number) =>
    pose(base, {
      rise,
      shift: sway(beat, 0.02),
      twist: 6 * x,
      head: [4, 0, 14 * x],
      arms: pair(left, supported(pat(lift)), pat(lift)),
    })
  return { hit: at(0, -0.022), open: at(0.065, -0.013) }
}

const shoulderPatting: Move = {
  id: 'shoulder-pat',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: striking(
    shoulderPat,
    pose(base, {
      rise: -0.012,
      arms: same({ to: [-0.1, -0.12, 0.5], elbow: 40, point: [-0.6, 0.5, 0.5], palm: [-0.6, -0.4, -0.4] }),
    }),
  ),
}

const inFront = pose(stand, { head: [4, 0, 0], arms: facing(touching, -0.09, 0.5, [0, 0.35, 0.94], 40) })
const slopingDown = pose(stand, {
  arms: same({ to: [0.16, -0.66, 0.5], elbow: 34, point: [0, -0.5, 0.85], palm: inward }),
})
const beside = pose(stand, {
  arms: same({ to: [0.34, -0.9, 0.06], elbow: 38, point: [0, -1, 0.1], palm: inward }),
})
const around = pose(stand, {
  arms: same({ to: [0.16, -0.78, -0.42], elbow: 48, point: [-0.2, -0.9, -0.35], palm: inward }),
})
// Straight arms, fingers down: the palms meet behind the hips without the trunk leaning forward.
const behind = pose(stand, { arms: facing(touching, -0.5, -0.27, [0, -0.93, -0.36], 46) })

const frontAndBack: Move = {
  id: 'front-back',
  beats: 8,
  cycles: 8,
  alternate: false,
  keys: expand([0, 4], (start) => [
    ...step(start, [inFront, slopingDown, beside], gentle),
    ...step(start + 1, [beside, around, behind], gentle),
    ...step(start + 2, [behind, around, beside], gentle),
    ...step(start + 3, [beside, slopingDown, inFront], gentle),
  ]),
}

// Down the outside of the thighs, then up the front, hip crease to a hand above the knee.
const thighs = [
  { along: 0.2, outer: true, lean: 12 },
  { along: 0.32, outer: true, lean: 15 },
  { along: 0.42, outer: true, lean: 18 },
  { along: 0.5, outer: true, lean: 20 },
  { along: 0.56, outer: false, lean: 20 },
  { along: 0.52, outer: false, lean: 18 },
  { along: 0.44, outer: false, lean: 15 },
  { along: 0.32, outer: false, lean: 12 },
] as const

function thighPat(beat: number, seated: boolean): Struck {
  const { along, outer, lean } = thighs[(beat % 8) as (typeof beats)[number]]
  const stance = pose(base, {
    rise: -0.03,
    shift: [0, -0.035],
    bend: [lean, 0],
    head: [2, 0, 0],
  })
  const body = solve(seated ? seat(stance) : stance, joints())
  const hip = chestSpot(body, body.R.hip, 1),
    knee = chestSpot(body, body.R.knee, 1)
  const thigh: Reach = [knee[0] - hip[0], knee[1] - hip[1], knee[2] - hip[2]]
  // The lap hides the upper half of a level thigh.
  const spot = add(hip, thigh, seated ? 0.3 + 0.6 * along : along)
  const top: Reach = seated ? [0, 0.98, 0.2] : [-0.15, 0.25, 0.95]
  const away: Reach = outer ? [1, 0, 0.1] : top
  // Rising a little as it leaves keeps the elbow soft.
  const leave: Reach = outer ? [0.75, 0.65, 0.1] : seated ? top : [0, 0.6, 0.8]
  const down: Reach = outer ? [0, -0.97, 0.25] : [-0.1, -0.97, 0.22]
  const point = seated ? thigh : down
  const at = (lift: number, rise: number) =>
    pose(stance, {
      rise,
      arms: same({
        ...palmAt(add(add(spot, away, 0.115 - 0.02 * along), leave, lift), point, [
          -away[0],
          -away[1],
          -away[2],
        ]),
        elbow: outer ? 60 : 52,
      }),
    })
  return { hit: at(0, -0.03), open: at(0.1, -0.022) }
}

function thighPats(seated: boolean) {
  return expand(beats, (beat) => {
    const now = thighPat(beat, seated)
    const next = thighPat(beat + 1, seated)
    return strike(beat, [now.hit, blend(now.open, next.open, 0.5), next.hit], gentle)
  })
}

const thighPatting: Move = {
  id: 'thigh-pat',
  beats: 8,
  cycles: 4,
  alternate: false,
  keys: thighPats(false),
  seated: thighPats(true),
}

const shakes = Array.from({ length: 32 }, (_, quarter): Key => {
  const beat = quarter / 4
  const sink = Math.max(0, beat < 6 ? (beat - 3) / 3 : (8 - beat) / 2)
  const flick = quarter % 2 === 0 ? 1 : -1
  // Loose wrists: the hand trails behind the forearm, up when it drops and down when it rises.
  const flop = -0.55 - 0.5 * flick - 0.3 * sink
  const breath = beat < 4 ? beat / 4 : (8 - beat) / 4
  const arm = same({
    to: [0.08 + 0.12 * sink, -0.68 - 0.22 * sink + 0.035 * flick, 0.5 - 0.34 * sink],
    elbow: 32,
    point: [0, flop, 0.6 - 0.35 * sink],
    palm: [-0.3 - 0.6 * sink, -0.6 + 0.5 * sink, -0.6 + 0.3 * sink],
  })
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
