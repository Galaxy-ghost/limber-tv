import { copy } from '../copy.ts'
import { stand } from '../core/pose.ts'
import { sampleMove } from '../core/sample.ts'
import { seat } from '../core/seat.ts'
import type { Pose } from '../core/types.ts'
import { countIn, current, tempo } from './dance.ts'
import { actions, chosen, focus, here, type Playback, position, type State, seated } from './machine.ts'
import type { Menu, Model, Progress, Stop } from './model.ts'
import { type Programme, programmeId, resumeAt, title } from './programmes.ts'

function posture(pose: Pose, sit: boolean) {
  return sit ? seat(pose) : pose
}

function continuation(state: State, item: Programme) {
  if (item.kind !== 'set') return ''
  const move = state.records.moves[item.routine.id]
  if (!move) return ''
  const index = item.routine.moves.findIndex((m) => m.id === move)
  return copy.ui.continueSet.replace('{n}', String(index + 1))
}

function dancers(state: State, now: number): Stop[] {
  return state.stands.map((standInfo, index) => {
    const { id, name, dancer, set } = standInfo
    return {
      id,
      name,
      move: dancer?.move ?? null,
      beat: dancer ? (now * dancer.bpm) / 60000 + index : 0,
      seated: !!set && seated(state, set) && chosen(state, standInfo).kind === 'set',
    }
  })
}

function description(state: State, item: Programme) {
  const { ui } = copy
  if (item.kind === 'set') {
    const resume = continuation(state, item)
    if (resume) return resume
    const { moves, bpm } = item.routine
    const minutes = moves.reduce((n, m) => n + m.cycles * m.beats, 0) / bpm
    return `${ui.coach} ${ui.minutes.replace('{n}', String(Math.round(minutes)))}，${ui.canSit}`
  }
  const { seconds, url } = item.film
  const time = resumeAt(state.records.films[url] ?? 0, seconds)
  const minutes = seconds < 60 ? ui.short : ui.minutes.replace('{n}', String(Math.round(seconds / 60)))
  const duration = seconds ? `${ui.real} ${minutes}` : ''
  const left =
    time >= 60
      ? ui.leftAt.replace('{n}', String(Math.floor(time / 60)))
      : time >= 1
        ? ui.leftSeconds.replace('{n}', String(Math.floor(time)))
        : ''
  return [duration, left].filter(Boolean).join(' · ')
}

function menu(state: State): Menu {
  const { screen } = state
  const at = focus(state)
  if (screen.at === 'list') {
    const { items } = here(state)
    const item = items[at]
    return {
      focus: at,
      choices: items.map((row) => ({ id: programmeId(row), text: title(row) })),
      detail: item && description(state, item),
    }
  }
  if (screen.at === 'talk' && screen.answer) {
    const choices =
      screen.answer === 'waiting'
        ? []
        : screen.answer.choices.map((reply, i) => ({ id: String(i), text: reply.text }))
    return { focus: at, choices }
  }
  const choices = actions(state).map((id) => {
    const count =
      id === 'change' && screen.at === 'square'
        ? copy.ui.countFilms.replace('{n}', String(here(state).films.length))
        : ''
    return { id, text: count ? `${copy.ui[id]} ${count}` : copy.ui[id] }
  })
  return { focus: at, choices }
}

function clock(seconds: number) {
  const two = (n: number) => (n < 10 ? `0${n}` : String(n))
  const all = Math.floor(seconds),
    minutes = Math.floor(all / 60),
    hours = Math.floor(minutes / 60)
  const tail = two(all % 60)
  return hours ? `${hours}:${two(minutes % 60)}:${tail}` : `${minutes}:${tail}`
}

function filmProgress(film: Playback, now: number): Progress | null {
  const { ready, waiting, focus, barUntil, time, length } = film
  if (!ready || (focus < 0 && !waiting && now >= barUntil)) return null
  return { at: time, of: length, parts: 8, words: { at: clock(time), of: clock(length) } }
}

export function present(state: State, now: number): Model {
  const { screen, records } = state
  const { care } = records
  const item = chosen(state)
  const programme = screen.at === 'done' ? screen.programme : item
  const sit =
    screen.at === 'play'
      ? seated(state, screen.routine)
      : programme.kind === 'set' && seated(state, programme.routine)
  const look = { care, seated: sit }
  const { ui } = copy
  switch (screen.at) {
    case 'square': {
      const days = records.flowers.length
      return {
        ...look,
        at: 'square',
        stops: dancers(state, now),
        center: state.center,
        start: continuation(state, item) || (here(state).items.length > 1 ? title(item) : ui.start),
        position: position(state, now),
        menu: menu(state),
        days,
        daysText: days ? ui.days.replace('{n}', String(days)) : ui.noDays,
      }
    }
    case 'play': {
      const frame = current(screen)
      const ready = screen.beat < screen.firstBeat
      const paused = screen.focus >= 0
      const id = screen.routine.id
      const words = copy.routines[id]
      const move = words.moves[frame.move.id]
      const next = ready ? frame.move : frame.next
      const { cycles, beats } = frame.move
      const through = frame.resting ? 1 : (frame.cycle * beats + frame.beatInCycle) / (cycles * beats)
      const total = screen.routine.moves.length
      return {
        ...look,
        at: 'play',
        routine: id,
        phase: paused ? 'paused' : ready ? 'ready' : frame.resting ? 'resting' : 'moving',
        pose: posture(frame.pose, sit),
        view: frame.view,
        near: frame.near,
        count: ready ? Math.floor(screen.beat - screen.firstBeat) + countIn + 1 : frame.count,
        beat: screen.beat - Math.floor(screen.beat),
        move: ready ? ui.ready : frame.resting ? ui.rest : (move?.name ?? words.name),
        cue: ready
          ? screen.routine.prop === 'dumbbell'
            ? ui.weights
            : ui.safety
          : frame.resting
            ? ''
            : (move?.cue ?? ''),
        next: next
          ? {
              label: ui.next,
              name: words.moves[next.id]?.name ?? words.name,
              pose: posture(sampleMove(next, next.beats / 4), sit),
              view: next.view ?? 0,
            }
          : null,
        progress: { at: frame.index + through, of: total, parts: total, words: null },
        note: now < screen.noteUntil ? ui[screen.pace] : null,
        menu: paused ? menu(state) : null,
      }
    }
    case 'done': {
      const sitting = screen.rest || sit
      const minutes = Math.round(screen.seconds / 60)
      const time = minutes > 0 ? ui.minutes.replace('{n}', String(minutes)) : ''
      return {
        ...look,
        seated: sitting,
        at: 'done',
        routine: screen.programme.kind === 'set' ? screen.programme.routine.id : here(state).id,
        pose: posture(stand, sitting),
        title: ui.done,
        detail: screen.rest ? ui.enough : time,
        since: (now - screen.since) / 1000,
        menu: menu(state),
      }
    }
    case 'talk': {
      const waiting = screen.answer === 'waiting'
      return {
        ...look,
        at: 'talk',
        pose: posture(stand, sit),
        waiting,
        say: screen.answer === 'waiting' ? ui.thinking : (screen.answer?.say ?? ui.offline),
        source: ui.source,
        menu: menu(state),
      }
    }
    case 'list': {
      const { items } = here(state)
      const { focus, preview } = screen
      const nearby: string[] = []
      for (const offset of [-1, 1]) {
        const other = items[(focus + offset + items.length) % items.length]
        if (other?.kind === 'film' && other.film.cover) nearby.push(other.film.cover)
      }
      const row = items[focus]
      const sitting = preview ? seated(state, preview.routine) : false
      const frame = preview?.track.at(
        (((now - state.lastInput) * tempo(preview)) / 60000 + (preview.track.starts[1] ?? 0)) %
          preview.track.totalBeats,
      )
      return {
        at: 'cinema',
        care,
        seated: sitting,
        stand: here(state).id,
        page: 'list',
        ready: false,
        title: here(state).name,
        preview:
          preview && frame
            ? { id: preview.routine.id, pose: posture(frame.pose, sitting), view: frame.view }
            : null,
        cover: row?.kind === 'film' ? row.film.cover : undefined,
        nearby,
        note: screen.failed ? ui.unavailable : null,
        progress: null,
        menu: menu(state),
      }
    }
    case 'film':
      return {
        ...look,
        at: 'cinema',
        stand: here(state).id,
        title: screen.video.title,
        ready: screen.ready,
        page: screen.focus >= 0 ? 'paused' : screen.ready ? 'playing' : 'loading',
        preview: null,
        cover: screen.ready ? undefined : screen.video.cover,
        nearby: [],
        note: screen.waiting && screen.focus < 0 ? ui.fetching : null,
        progress: filmProgress(screen, now),
        menu: screen.focus < 0 ? null : menu(state),
      }
  }
}
