import type { RoutineId } from '../core/types.ts'
import type { Lang } from '../i18n/types.ts'

export const order: readonly RoutineId[] = [
  'jiamusi',
  'baduanjin',
  'taichi',
  'yangko',
  'animals',
  'clap',
  'neck',
  'chair',
]
export const languages: readonly Lang[] = ['zh-Hans', 'zh-Hant', 'en', 'ja']
export const speeds = { slow: 0.8, normal: 1, lively: 1.1 }
export type Pace = keyof typeof speeds

export interface Records {
  lang: Lang
  care: boolean
  last: RoutineId
  seated: Partial<Record<RoutineId, boolean>>
  pace: Partial<Record<RoutineId, Pace>>
  flowers: readonly string[]
  pending: boolean
  day: string
  seconds: number
  films: Record<string, number>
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
    flowers: add ? [...records.flowers, day] : records.flowers,
  }
}

function isFlower(value: unknown): value is string {
  return typeof value === 'string' && /^\d{4}-\d{1,2}-\d{1,2}$/.test(value)
}

export function fields(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

export function parseRecords(value: unknown): Records {
  const raw = fields(value)
  const seated: Records['seated'] = {}
  const pace: Records['pace'] = {}
  const films: Records['films'] = {}
  for (const id of order) {
    if (fields(raw.seated)[id] === true) seated[id] = true
    const p = fields(raw.pace)[id]
    if (p === 'slow' || p === 'lively' || p === 'normal') pace[id] = p
  }
  const positions = fields(raw.films)
  for (const url of Object.keys(positions)) {
    const time = positions[url]
    if (url.startsWith('/') && typeof time === 'number' && Number.isFinite(time) && time > 0)
      films[url] = time
  }
  return {
    lang: languages.find((lang) => raw.lang === lang) ?? 'zh-Hans',
    care: raw.care === true,
    last: order.find((id) => raw.last === id) ?? 'jiamusi',
    seated,
    pace,
    films,
    day: isFlower(raw.day) ? raw.day : '',
    seconds:
      typeof raw.seconds === 'number' && Number.isFinite(raw.seconds) && raw.seconds > 0 ? raw.seconds : 0,
    pending: raw.pending === true,
    flowers: Array.isArray(raw.flowers) ? Array.from(new Set(raw.flowers.filter(isFlower))) : [],
  }
}
