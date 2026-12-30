import type { RoutineId } from '../core/types.ts'

export type Lang = 'zh-Hans' | 'zh-Hant' | 'en' | 'ja'

export interface MoveCopy {
  name: string
  /** What the coach says one bar ahead. */
  cue: string
}

export interface RoutineCopy {
  name: string
  moves: Readonly<Record<string, MoveCopy>>
}

/** `{n}` marks a number. */
export interface UiCopy {
  app: string
  /** The language's name for itself. */
  language: string
  start: string
  sit: string
  stand: string
  care: string
  careOff: string
  talk: string
  days: string
  noDays: string
  ready: string
  next: string
  rest: string
  resume: string
  again: string
  home: string
  slow: string
  normal: string
  lively: string
  safety: string
  done: string
  minutes: string
  more: string
  enough: string
  cinema: string
  thinking: string
  offline: string
  source: string
}

export interface Copy {
  ui: UiCopy
  routines: Readonly<Record<RoutineId, RoutineCopy>>
}
