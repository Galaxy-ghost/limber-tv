import { copy } from '../copy.ts'
import type { Routine, RoutineId } from '../core/types.ts'
import { routines } from '../routines/index.ts'

export interface Film {
  id: string
  title: string
  seconds: number
  url: string
  cover?: string
  voice?: string
}

export type Programme = { kind: 'set'; routine: Routine } | { kind: 'film'; film: Film }
export type Shelves = Partial<Record<StopId, readonly Film[]>>

export interface Stand {
  id: StopId
  name: string
  set: Routine | null
  films: readonly Film[]
  items: readonly [Programme, ...Programme[]]
  dancer: ReturnType<typeof dancer>
}

export const routineIds = Object.keys(routines) as RoutineId[]

function dancer(routine: Routine, step?: string) {
  const move = step ? routine.moves.find((m) => m.id === step) : (routine.moves[1] ?? routine.moves[0])
  return move ? { move, bpm: routine.bpm } : null
}

function local(set: Routine) {
  return { id: set.id, name: copy.routines[set.id].name, set, dancer: dancer(set) }
}

const ring = [
  local(routines.jiamusi),
  local(routines.taichi),
  { id: 'dance', name: copy.ui.dance, set: null, dancer: dancer(routines.yangko, 'walk-sway') },
  local(routines.baduanjin),
  local(routines.yangko),
  { id: 'walk', name: copy.ui.walk, set: null, dancer: dancer(routines.jiamusi, 'trunk-turn') },
  local(routines.strength),
  { id: 'health', name: copy.ui.health, set: null, dancer: dancer(routines.clap, 'arm-pat') },
  local(routines.clap),
  local(routines.animals),
  local(routines.neck),
  local(routines.chair),
  { id: 'cinema', name: copy.ui.cinema, set: null, dancer: null },
] as const

export type StopId = (typeof ring)[number]['id']
export const stopIds = ring.map((stop) => stop.id)

export function squareStands(shelves: Shelves) {
  const stands: Stand[] = []
  for (const stop of ring) {
    const films = shelves[stop.id] ?? []
    const items: Programme[] = films.map((film) => ({ kind: 'film', film }))
    if (stop.set) items.push({ kind: 'set', routine: stop.set })
    const [first, ...rest] = items
    if (first) stands.push({ ...stop, films, items: [first, ...rest] })
  }
  return stands
}

export function programmeId(item: Programme) {
  return item.kind === 'set' ? `r-${item.routine.id}` : `f-${item.film.id}`
}

export function title(item: Programme) {
  return item.kind === 'set' ? copy.ui.coachSet : item.film.title
}

export function selected(stand: Stand, id: string | undefined): Programme {
  if (!id) return stand.items[0]
  return stand.items.find((item) => programmeId(item) === id) ?? stand.items[0]
}

export function resumeAt(time: number, duration: number) {
  return duration && duration - time <= 20 ? 0 : time
}
