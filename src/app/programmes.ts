import { copy } from '../copy.ts'
import type { Move, Routine, RoutineId, StopId } from '../core/types.ts'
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
  sets: readonly Routine[]
  films: readonly Film[]
  items: readonly [Programme, ...Programme[]]
  dancer: { move: Move; bpm: number } | null
}

export const stopIds = Object.keys(copy.stands) as StopId[]
export const routineIds = Object.keys(routines) as RoutineId[]

function dancer(routine: Routine | undefined, step?: string) {
  if (!routine) return null
  const move = step ? routine.moves.find((m) => m.id === step) : (routine.moves[1] ?? routine.moves[0])
  return move ? { move, bpm: routine.bpm } : null
}

export function squareStands(shelves: Shelves) {
  const ring: Stand[] = []
  for (const id of stopIds) {
    const sets = routineIds.map((key) => routines[key]).filter((r) => r.stop === id)
    const films = shelves[id] ?? []
    const [first, ...rest] = [
      ...sets.map((routine) => ({ kind: 'set' as const, routine })),
      ...films.map((film) => ({ kind: 'film' as const, film })),
    ]
    if (!first) continue
    const steps =
      id === 'dance'
        ? dancer(routines.yangko, 'walk-sway')
        : id === 'health'
          ? dancer(routines.clap, 'arm-pat')
          : dancer(sets[0])
    ring.push({ id, name: copy.stands[id], sets, films, items: [first, ...rest], dancer: steps })
  }
  return ring
}

export function programmeId(item: Programme) {
  return item.kind === 'set' ? `r-${item.routine.id}` : `f-${item.film.id}`
}

export function title(item: Programme) {
  return item.kind === 'set' ? copy.routines[item.routine.id].name : item.film.title
}

export function selected(stand: Stand, id: string | undefined): Programme {
  return stand.items.find((item) => programmeId(item) === id) ?? stand.items[0]
}

export function resumeAt(time: number, duration: number) {
  return duration && duration - time <= 20 ? 0 : time
}
