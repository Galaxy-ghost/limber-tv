/**
 * Space: metres. x grows to the right of the screen, y up, z toward the viewer.
 * The coach faces the viewer and moves like a mirror, so L always means the
 * left of the screen and the left hand of the person following along.
 */
export type Side = 'L' | 'R'

/** Arm-length units from the shoulder, in the frame of the chest: [out, up, front]. A straight arm has length 1. */
export type Reach = readonly [out: number, up: number, front: number]

export type Hand =
  | 'open'
  | 'fist'
  /** Fingertips gathered, wrist bent: the tai chi hook, the monkey's paw. */
  | 'hook'
  /** Fingers spread and curled: the tiger. */
  | 'claw'
  /** Thumb and forefinger open, the rest curled: the archer's front hand. */
  | 'archer'
  /** Thumb, forefinger and little finger out, the middle two curled: the deer. */
  | 'antler'
  /** Fingers straight, the middle two pressed down: the crane. */
  | 'wing'
  /** Fingers curled round a hollow, thumb on top: the bear. */
  | 'paw'

export interface Arm {
  to: Reach
  /** Degrees the elbow swings from hanging down (0) to straight out (90). */
  elbow: number
  hand: Hand
  /** Shoulder elevation in metres, relative to the chest. 0 when absent. */
  shrug?: number
  /** Where the fingers point, in the axes of `to`. Along the forearm when absent. */
  point?: Reach
  /** Where the palm faces, in the axes of `to`. When absent: in for a hanging or raised hand, down for a level one. */
  palm?: Reach
}

export interface Leg {
  /** Metres from the point under the hip: [out, front]. */
  to: readonly [out: number, front: number]
  /** Metres the ankle rises from the floor. */
  up: number
  /** Degrees the toes turn out. */
  turn: number
  /** Degrees of foot pitch: heel up is positive, toes up is negative. */
  pitch: number
}

export interface Pose {
  /** Metres the pelvis travels over the floor from the home spot. Planted feet stay where `legs` puts them relative to the home spot. */
  shift: readonly [x: number, z: number]
  /** Metres the pelvis rises (tiptoe) or sinks (squat, negative). */
  rise: number
  /** Degrees the whole body turns; positive faces screen left. */
  yaw: number
  /** Degrees the trunk bends: forward, then toward screen left. */
  bend: readonly [forward: number, left: number]
  /** Degrees the spine curves over its length: rounded back positive, arched back negative. 0 when absent. */
  round?: number
  /** Degrees the shoulders turn past the hips; positive toward screen left. */
  twist: number
  /** Degrees: nod down, tilt toward screen left, look toward screen left. */
  head: readonly [nod: number, tilt: number, look: number]
  arms: Readonly<Record<Side, Arm>>
  legs: Readonly<Record<Side, Leg>>
}

/** How the body travels from the previous key to this one. */
export type Ease =
  /** Arrives early and holds: marching, clapping, dance steps. */
  | 'snap'
  /** Slows into the pose and out of it: stretches. */
  | 'settle'
  /** Never stops: tai chi, waving. */
  | 'flow'

export interface Key {
  /** Beat inside the cycle, 0 <= at < beats. The last key eases back into the first. */
  at: number
  pose: Pose
  ease: Ease
}

export interface Move {
  id: string
  /** Beats in one cycle. */
  beats: number
  cycles: number
  /** Odd cycles are played mirrored. */
  alternate: boolean
  /**
   * Degrees the viewer walks round the coach, 0 when absent. From straight ahead a leg or
   * fist that comes forward hides behind itself. Positive turns the coach toward the right
   * of the screen. Stay within 40, or left and right stop being a mirror.
   */
  view?: number
  /** The work is in the neck, shoulders or hands, so the coach is shown from the hips up and larger. */
  near?: boolean
  keys: readonly Key[]
  /** Keys for a seated body, where the hands of the standing ones would miss the level thighs. */
  seated?: readonly Key[]
}

export type RoutineId = 'jiamusi' | 'baduanjin' | 'taichi' | 'yangko' | 'animals' | 'clap' | 'neck' | 'chair'

export type StopId =
  | 'jiamusi'
  | 'taichi'
  | 'dance'
  | 'baduanjin'
  | 'yangko'
  | 'health'
  | 'clap'
  | 'animals'
  | 'neck'
  | 'chair'
  | 'cinema'

export type Prop = 'none' | 'fan' | 'kerchief'

export interface Routine {
  id: RoutineId
  stop: StopId
  /** Beats per minute at normal pace. */
  bpm: number
  /** 'chair' routines are always seated; the others can be done either way. */
  posture: 'stand' | 'chair'
  prop: Prop
  moves: readonly Move[]
}
