import type { RoutineId } from '../core/types.ts'
import { routines } from '../routines/index.ts'
import { routineIds, type StopId, stopIds } from './programmes.ts'

export const speeds = { slow: 0.8, normal: 1, lively: 1.1 }
export type Pace = keyof typeof speeds

export interface Records {
  care: boolean
  last: StopId
  selected: Partial<Record<StopId, string>>
  seated: Partial<Record<RoutineId, boolean>>
  pace: Partial<Record<RoutineId, Pace>>
  flowers: readonly string[]
  pending: boolean
  day: string
  seconds: number
  films: Record<string, number>
  practiceBeats: Partial<Record<RoutineId, number>>
  watchSeconds: Record<string, number>
  moves: Partial<Record<RoutineId, string>>
}

export function localDay(date: Date) {
  if (!(date.getFullYear() >= 2000)) return ''
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
}

export function recordDay(records: Records, day: string, earned: boolean): Records {
  if (!day) return earned && !records.pending ? { ...records, pending: true } : records
  const add = (earned || records.pending) && !records.flowers.includes(day)
  if (!add && !records.pending && records.day === day) return records
  return {
    ...records,
    day,
    pending: false,
    seconds: records.day === day ? records.seconds : 0,
    practiceBeats: records.day === day ? records.practiceBeats : {},
    watchSeconds: records.day === day ? records.watchSeconds : {},
    flowers: add ? [...records.flowers, day] : records.flowers,
  }
}

function isFlower(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(value)
}

export function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function positive(value: unknown) {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0
}

function filmTimes(value: unknown) {
  const result: Record<string, number> = {}
  const times = fields(value)
  for (const url of Object.keys(times)) {
    const time = positive(times[url])
    if (url.startsWith('/') && time) result[url] = time
  }
  return result
}

export function parseRecords(value: unknown): Records {
  const raw = fields(value)
  const seated: Records['seated'] = {}
  const pace: Records['pace'] = {}
  const moves: Records['moves'] = {}
  const practiceBeats: Records['practiceBeats'] = {}
  for (const id of routineIds) {
    if (fields(raw.seated)[id] === true) seated[id] = true
    const beats = positive(fields(raw.practiceBeats)[id])
    if (beats) practiceBeats[id] = beats
    const move = fields(raw.moves)[id]
    if (typeof move === 'string' && routines[id].moves.some((m, i) => i > 0 && m.id === move))
      moves[id] = move
    const p = fields(raw.pace)[id]
    if (p === 'slow' || p === 'lively' || p === 'normal') pace[id] = p
  }
  const selected: Records['selected'] = {}
  const saved = fields(raw.selected)
  for (const id of stopIds) {
    const key = saved[id]
    if (typeof key === 'string' && /^[rf]-./.test(key)) selected[id] = key
  }
  return {
    care: raw.care === true,
    selected,
    last: stopIds.find((id) => raw.last === id) ?? 'jiamusi',
    seated,
    pace,
    films: filmTimes(raw.films),
    watchSeconds: filmTimes(raw.watchSeconds),
    practiceBeats,
    moves,
    day: isFlower(raw.day) ? raw.day : '',
    seconds: positive(raw.seconds),
    pending: raw.pending === true,
    flowers: Array.isArray(raw.flowers) ? Array.from(new Set(raw.flowers.filter(isFlower))) : [],
  }
}
