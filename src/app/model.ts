import type { Move, Pose, RoutineId } from '../core/types.ts'
import type { StopId } from './programmes.ts'

export type { StopId }

/**
 * The whole screen as plain data. The app turns key presses, music and time
 * into one Model per frame. The view turns a Model into pixels and words and
 * holds no state of its own beyond animation.
 */
export type Model = SquareModel | PlayModel | TalkModel | DoneModel | CinemaModel

export interface Look {
  care: boolean
  seated: boolean
}

export interface Choice {
  id: string
  text: string
}

export interface Menu {
  choices: readonly Choice[]
  detail?: string
  /** Index of the lit choice, or -1 while the focus is elsewhere. */
  focus: number
}

export interface Stop {
  id: StopId
  name: string
  move: Move | null
  beat: number
  seated: boolean
}

/** How far a film or a routine has come. The view draws it the same way for both. */
export interface Progress {
  /** Seconds of a film, or moves with a fraction. `of` is 0 while the length is unknown. */
  at: number
  of: number
  /** Buds on the way: the moves of a routine, or the eighths of a film. */
  parts: number
  words: { at: string; of: string } | null
}

export interface SquareModel extends Look {
  at: 'square'
  stops: readonly Stop[]
  center: number
  start: string
  /** Index of the person in the middle. Fractional while walking. The square is a ring. */
  position: number
  menu: Menu
  days: number
  daysText: string
}

export interface PlayModel extends Look {
  at: 'play'
  routine: RoutineId
  phase: 'ready' | 'moving' | 'resting' | 'paused'
  pose: Pose
  /** Camera yaw in degrees, from the timeline. */
  view: number
  /** 0 shows the whole coach, 1 the coach from the hips up. Eased between moves. */
  near: number
  /** 1 to 8. */
  count: number
  /** How far the current beat has run, 0 to 1. */
  beat: number
  move: string
  cue: string
  next: { label: string; name: string; pose: Pose; view: number } | null
  progress: Progress
  /** A short answer to the last key press, such as the new pace. */
  note: string | null
  /** Present only while paused. */
  menu: Menu | null
}

export interface TalkModel extends Look {
  at: 'talk'
  pose: Pose
  say: string
  waiting: boolean
  /** The legal notice that the words come from a model. */
  source: string
  menu: Menu
}

export interface DoneModel extends Look {
  at: 'done'
  routine: StopId
  pose: Pose
  title: string
  detail: string
  /** Seconds since the finish; today's flower opens with it. */
  since: number
  menu: Menu
}

export interface CinemaModel extends Look {
  at: 'cinema'
  title: string
  stand: StopId
  ready: boolean
  page: 'list' | 'loading' | 'paused' | 'playing'
  preview: { id: RoutineId; pose: Pose; view: number } | null
  cover?: string
  nearby: readonly string[]
  note: string | null
  /** Null while the bar is away. */
  progress: Progress | null
  /** The film list before a film starts, the pause menu while it is stopped, null while it runs. */
  menu: Menu | null
}

/** What a finger or a mouse hit. Keys never pass through the view. */
export type Tap = { on: 'choice'; index: number } | { on: 'stop'; index: number } | { on: 'stage' }

export interface View {
  render(model: Model, now: number): void
  /** Lives behind the words. The app drives it. */
  film: HTMLVideoElement
}

export type CreateView = (root: HTMLElement, tap: (tap: Tap) => void) => View
