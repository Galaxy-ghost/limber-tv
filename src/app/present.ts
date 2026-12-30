import { stand } from '../core/pose.ts'
import { sampleMove } from '../core/sample.ts'
import { seat } from '../core/seat.ts'
import type { Pose } from '../core/types.ts'
import type { Copy } from '../i18n/types.ts'
import { body, countIn, current } from './dance.ts'
import { actions, focus, position, type State, seated } from './machine.ts'
import type { Menu, Model, Stop } from './model.ts'

function posture(pose: Pose, sit: boolean) {
  return sit ? seat(pose) : pose
}

function dancers(state: State, copy: Copy, now: number): Stop[] {
  const stops: Stop[] = state.routines.map((r, index) => {
    const move = r.moves[1] ?? r.moves[0]
    const pose = move ? sampleMove(move, (now * r.bpm) / 60000 + index) : stand
    return { id: r.id, name: copy.routines[r.id].name, pose: posture(pose, seated(state, r)) }
  })
  if (state.videos.length) stops.push({ id: 'cinema', name: copy.ui.cinema, pose: stand })
  return stops
}

function menu(state: State, copy: Copy): Menu {
  const { screen } = state
  const at = focus(state)
  if (screen.at === 'list')
    return { focus: at, choices: state.videos.map((v) => ({ id: v.url, text: v.title })) }
  if (screen.at === 'talk' && screen.answer) {
    const choices =
      screen.answer === 'waiting'
        ? []
        : screen.answer.choices.map((reply, i) => ({ id: String(i), text: reply.text }))
    return { focus: at, choices }
  }
  return { focus: at, choices: actions(state).map((id) => ({ id, text: copy.ui[id] })) }
}

export function present(state: State, copy: Copy, now: number): Model {
  const { screen, records } = state
  const { lang, care } = records
  const routine = state.routines[state.center]
  const sit = routine ? seated(state, routine) : false
  const look = { lang, care, seated: sit }
  const { ui } = copy
  switch (screen.at) {
    case 'square': {
      const days = records.flowers.length
      return {
        ...look,
        at: 'square',
        stops: dancers(state, copy, now),
        position: position(state, now),
        start: ui.start,
        menu: menu(state, copy),
        days,
        daysText: days ? ui.days.replace('{n}', String(days)) : ui.noDays,
      }
    }
    case 'play': {
      const frame = current(screen)
      const ready = screen.beat < 0
      const paused = screen.focus >= 0
      const id = screen.routine.id
      const words = copy.routines[id]
      const move = words.moves[frame.move.id]
      const next = ready ? frame.move : frame.next
      return {
        ...look,
        at: 'play',
        routine: id,
        phase: paused ? 'paused' : ready ? 'ready' : frame.resting ? 'resting' : 'moving',
        pose: posture(body(screen, frame.pose), sit),
        view: frame.view,
        near: frame.near,
        count: ready ? Math.floor(screen.beat) + countIn + 1 : frame.count,
        beat: screen.beat - Math.floor(screen.beat),
        move: ready ? ui.ready : frame.resting ? ui.rest : (move?.name ?? words.name),
        cue: ready ? ui.safety : frame.resting ? '' : (move?.cue ?? ''),
        next: next
          ? {
              label: ui.next,
              name: words.moves[next.id]?.name ?? words.name,
              pose: posture(sampleMove(next, next.beats / 4), sit),
            }
          : null,
        done: frame.index + Number(frame.resting),
        total: screen.routine.moves.length,
        note: now < screen.noteUntil ? ui[screen.pace] : null,
        menu: paused ? menu(state, copy) : null,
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
        routine: screen.routine.id,
        pose: posture(stand, sitting),
        title: ui.done,
        detail: screen.rest ? ui.enough : time,
        since: (now - screen.since) / 1000,
        menu: menu(state, copy),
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
        menu: menu(state, copy),
      }
    }
    case 'list':
      return {
        ...look,
        at: 'cinema',
        title: ui.cinema,
        playing: false,
        time: 0,
        length: 0,
        menu: menu(state, copy),
      }
    case 'film':
      return {
        ...look,
        at: 'cinema',
        title: screen.video.title,
        playing: screen.focus < 0,
        time: screen.time,
        length: screen.length,
        menu: screen.focus < 0 ? null : menu(state, copy),
      }
  }
}
