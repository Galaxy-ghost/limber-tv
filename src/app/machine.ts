import type { UiCopy } from '../copy.ts'
import type { Routine, RoutineId } from '../core/types.ts'
import { routines } from '../routines/index.ts'
import type { Answer, Turn } from './companion.ts'
import { advance, begin, changeSeat, type Dance, seek } from './dance.ts'
import type { Tap } from './model.ts'
import {
  type Film,
  type Programme,
  programmeId,
  resumeAt,
  type Shelves,
  type Stand,
  selected,
  squareStands,
} from './programmes.ts'
import { type Records, recordDay } from './records.ts'
import type { Key } from './remote.ts'

type Option = 'fromStart' | 'change' | 'sit' | 'stand' | 'care' | 'careOff' | 'talk'
interface Square {
  at: 'square'
  option: Option | null
  offset: number
  since: number
  restore?: boolean
}
interface Done {
  at: 'done'
  programme: Programme
  seconds: number
  since: number
  focus: number
  rest: boolean
}
export interface Talk {
  at: 'talk'
  turns: readonly Turn[]
  answer: Answer | null | 'waiting'
  /** The urgent words this turn follows, to go back to when no answer comes. */
  urgent: Answer | null
  focus: number
}
interface List {
  at: 'list'
  preview: Dance | null
  focus: number
  failed: boolean
}
export interface Playback {
  at: 'film'
  video: Film
  /** Identifies a reopening across all range requests. */
  retry: number
  retryDelay: number
  /** Failures in a row, and the seconds played when the last one came. */
  failures: number
  failedAt: number
  /** The picture has run, so its place and length are known. A change of line does not undo that. */
  ready: boolean
  waiting: boolean
  seconds: number
  time: number
  length: number
  focus: number
  seek: number
  barUntil: number
}
type Screen = Square | Dance | Done | Talk | List | Playback

export interface State {
  screen: Screen
  records: Records
  stands: readonly Stand[]
  incoming: Shelves | null
  center: number
  companion: boolean
  activity: number
  lastInput: number
  lastMove: number
}
export type Event =
  | { type: 'key'; key: Key; held: number }
  | { type: 'tap'; tap: Tap }
  | { type: 'tick'; beat: number; day: string }
  | { type: 'sleep' }
  | { type: 'flowers'; days: readonly string[] }
  | { type: 'catalogue'; shelves: Shelves }
  | { type: 'companion'; on: boolean }
  | { type: 'answer'; turns: readonly Turn[]; answer: Answer | null }
  | { type: 'position'; time: number; length: number; played: number; day: string }
  | { type: 'playing' | 'waiting' }
  | { type: 'ended' }
  | { type: 'failed'; reason: 'unavailable' | 'incompatible' | 'stalled' }

function square(): Square {
  return { at: 'square', option: null, offset: 0, since: 0 }
}

export function initial(records: Records, now: number): State {
  const stands = squareStands({})
  return {
    screen: { ...square(), restore: true },
    stands,
    incoming: null,
    center: Math.max(
      0,
      stands.findIndex((s) => s.id === records.last),
    ),
    records,
    companion: false,
    activity: 0,
    lastInput: now,
    lastMove: now,
  }
}

export function here(state: State) {
  return state.stands[state.center] as Stand
}

export function chosen(state: State, stand = here(state)) {
  return selected(stand, state.records.selected[stand.id])
}

export function seated(state: State, routine: Routine) {
  return routine.posture === 'chair' || !!state.records.seated[routine.id]
}

function options(state: State) {
  const { care } = state.records
  const choices: Option[] = []
  const stand = here(state)
  if (stand.items.length > 1) choices.push('change')
  if (stand.set && chosen(state).kind === 'set' && state.records.moves[stand.set.id])
    choices.push('fromStart')
  if (stand.set?.posture === 'stand') {
    const sitting = chosen(state).kind === 'set' && seated(state, stand.set)
    choices.push(sitting ? 'stand' : 'sit')
  }
  choices.push(care ? 'careOff' : 'care')
  if (state.companion) choices.push('talk')
  return choices
}

export function actions(state: State): readonly (keyof UiCopy)[] {
  const screen = state.screen
  switch (screen.at) {
    case 'square':
      return options(state)
    case 'play':
      return screen.routine.posture === 'chair'
        ? ['resume', 'again', 'home']
        : ['resume', 'again', seated(state, screen.routine) ? 'stand' : 'sit', 'home']
    case 'done':
      return screen.rest ? ['home', 'more'] : ['more', 'home']
    case 'film':
      return ['resume', 'restart', 'change', 'home']
    case 'talk':
      return ['talk', 'sit', 'home']
    case 'list':
      return []
  }
}

export function focus(state: State) {
  const screen = state.screen
  if (screen.at !== 'square') return screen.focus
  return screen.option ? options(state).indexOf(screen.option) : -1
}

function wrap(index: number, length: number) {
  return length ? ((index % length) + length) % length : 0
}

function start(state: State, item: Programme, sit?: boolean): State {
  const last = item.kind === 'set' ? item.routine.id : here(state).id
  const fallback = state.screen.at === 'square' && state.screen.restore && state.records.last !== last
  const records = { ...state.records, last: fallback ? state.records.last : last }
  if (state.screen.at === 'square' && !fallback && !records.selected[last])
    records.selected = { ...records.selected, [last]: programmeId(item) }
  if (item.kind === 'film') {
    const video = item.film
    const time = resumeAt(records.films[video.url] ?? 0, video.seconds)
    return {
      ...state,
      records,
      screen: {
        at: 'film',
        video,
        time,
        length: video.seconds,
        seconds: 0,
        focus: -1,
        seek: 0,
        retry: 0,
        retryDelay: 0,
        failures: 0,
        failedAt: 0,
        ready: false,
        waiting: false,
        barUntil: 0,
      },
    }
  }
  const { routine } = item
  const seat = routine.posture === 'chair' || (sit ?? seated(state, routine))
  records.seated = { ...records.seated, [routine.id]: seat }
  return {
    ...state,
    center: state.stands.findIndex((s) => s.id === last),
    records,
    screen: begin(
      routine,
      seat,
      records.care,
      records.pace[routine.id] ?? 'normal',
      records.moves[routine.id],
    ),
  }
}

function nextRoutine(state: State, previous: Routine) {
  const { stands, center } = state
  let first: Routine | undefined
  for (let step = 1; step < stands.length; step++) {
    const routine = stands[wrap(center + step, stands.length)]?.set
    if (!routine) continue
    if (previous.bpm < 90 || routine.bpm < 90) return routine
    first ??= routine
  }
  return first ?? previous
}

function highlight(state: State, focus: number, failed: boolean): State {
  const item = here(state).items[focus]
  const preview =
    item?.kind === 'set'
      ? begin(
          item.routine,
          seated(state, item.routine),
          false,
          state.records.care ? 'slow' : (state.records.pace[item.routine.id] ?? 'normal'),
          undefined,
        )
      : null
  return { ...state, screen: { at: 'list', focus, failed, preview } }
}

function toggleSeat(state: State, routine: Routine) {
  return { ...state.records, seated: { ...state.records.seated, [routine.id]: !seated(state, routine) } }
}

function enterSquare(state: State, screen: Square): State {
  const { records } = state
  switch (screen.option) {
    case null:
      return start(state, chosen(state))
    case 'change':
      return highlight(state, here(state).items.indexOf(chosen(state)), false)
    case 'fromStart': {
      const set = here(state).set
      if (!set) return state
      const moves = { ...records.moves }
      delete moves[set.id]
      return start({ ...state, records: { ...records, moves } }, { kind: 'set', routine: set })
    }
    case 'care':
    case 'careOff':
      return {
        ...state,
        records: { ...records, care: !records.care },
        screen: { ...screen, option: records.care ? 'care' : 'careOff' },
      }
    case 'sit':
    case 'stand': {
      const { set } = here(state)
      if (!set) return state
      const id = set.id
      return {
        ...state,
        records: {
          ...records,
          seated: { ...records.seated, [id]: screen.option === 'sit' },
          selected: { ...records.selected, [id]: programmeId({ kind: 'set', routine: set }) },
        },
        screen: { ...screen, option: screen.option === 'sit' ? 'stand' : 'sit' },
      }
    }
    case 'talk':
      return { ...state, screen: { at: 'talk', turns: [], answer: 'waiting', urgent: null, focus: -1 } }
  }
}

function respond(state: State, talk: Talk): State {
  const { answer, focus } = talk
  if (answer === 'waiting') return state
  if (!answer) {
    const routine = here(state).set ?? routines.jiamusi
    if (focus === 2) return { ...state, screen: square() }
    if (focus === 1) return start(state, { kind: 'set', routine }, true)
    return { ...state, screen: { at: 'talk', turns: [], answer: 'waiting', urgent: null, focus: -1 } }
  }
  const reply = answer.choices[focus]
  if (!reply) return state
  if (reply.start) {
    return start(state, { kind: 'set', routine: routines[reply.start.routine] }, reply.start.seated)
  }
  const turns: Turn[] = [
    ...talk.turns.slice(-10),
    { from: 'friend', text: answer.say },
    { from: 'me', text: reply.text },
  ]
  const urgent = answer.urgent ? answer : null
  return { ...state, screen: { at: 'talk', turns, answer: 'waiting', urgent, focus: -1 } }
}

function leaveFilm(state: State, film: Playback, exit: 'home' | 'list' | 'ended' | 'failed'): State {
  const films = {
    ...state.records.films,
    [film.video.url]: exit === 'ended' ? 0 : resumeAt(film.time, film.length),
  }
  const saved = { ...state, records: { ...state.records, films } }
  if (exit === 'home') return { ...saved, screen: home(saved) }
  if (exit === 'ended' && here(state).id !== 'cinema') {
    return finish(saved, { kind: 'film', film: film.video }, film.seconds, state.lastInput)
  }
  const stand = here(saved)
  const index = stand.items.findIndex((item) => item.kind === 'film' && item.film.id === film.video.id)
  return highlight(saved, wrap(index + Number(exit === 'failed'), stand.items.length), exit === 'failed')
}

function finish(state: State, programme: Programme, seconds: number, now: number): State {
  return {
    ...state,
    lastInput: now,
    screen: { at: 'done', programme, seconds, since: now, focus: 0, rest: state.activity >= 1800 },
  }
}

function select(state: State): State {
  const { screen } = state
  const action = actions(state)[focus(state)]
  switch (screen.at) {
    case 'square':
      return enterSquare(state, screen)
    case 'play':
      if (screen.focus < 0) return { ...state, screen: { ...screen, focus: 0 } }
      if (action === 'again') return { ...state, screen: seek(screen, 0) }
      if (action === 'home') return { ...state, screen: home(state) }
      if (action === 'resume') return { ...state, screen: { ...screen, focus: -1 } }
      return {
        ...state,
        records: toggleSeat(state, screen.routine),
        screen: {
          ...changeSeat(screen, !seated(state, screen.routine), state.records.care),
          focus: -1,
        },
      }
    case 'done': {
      if (action === 'home') return { ...state, screen: home(state) }
      const previous = screen.programme
      if (previous.kind === 'film') {
        const films = here(state).films
        const film = films[wrap(films.indexOf(previous.film) + 1, films.length)] ?? previous.film
        return start(state, { kind: 'film', film })
      }
      const routine = nextRoutine(state, previous.routine)
      return start(state, { kind: 'set', routine }, seated(state, previous.routine) || seated(state, routine))
    }
    case 'talk':
      return respond(state, screen)
    case 'list': {
      const item = here(state).items[screen.focus]
      if (!item) return state
      const selected = { ...state.records.selected, [here(state).id]: programmeId(item) }
      return start({ ...state, records: { ...state.records, selected } }, item)
    }
    case 'film':
      if (action === 'home' || action === 'change')
        return leaveFilm(state, screen, action === 'home' ? 'home' : 'list')
      if (action === 'restart')
        return { ...state, screen: { ...screen, time: 0, seek: screen.seek + 1, focus: -1 } }
      return { ...state, screen: { ...screen, focus: screen.focus < 0 ? 0 : -1 } }
  }
}

function pause(state: State): State {
  const { screen } = state
  if ((screen.at === 'play' || screen.at === 'film') && screen.focus < 0)
    return { ...state, screen: { ...screen, focus: 0 } }
  return state
}

function home(state: State): Square {
  return { ...square(), restore: !state.stands.some((stand) => stand.id === state.records.last) }
}

function back(state: State): State {
  const { screen } = state
  if (screen.at === 'square') return screen.option ? { ...state, screen: { ...screen, option: null } } : state
  if (screen.at === 'film') return leaveFilm(state, screen, 'list')
  if (screen.at === 'play' && screen.focus < 0) return pause(state)
  return { ...state, screen: home(state) }
}

export function position(state: State, now: number) {
  const { screen } = state
  if (screen.at !== 'square' || !screen.offset) return state.center
  const t = Math.min(1, Math.max(0, (now - screen.since) / 340))
  return state.center + screen.offset * (1 - t * t * (3 - 2 * t))
}

function walk(state: State, step: number, now: number): State {
  const n = state.stands.length
  if (n < 2) return state
  const offset = position(state, now) - state.center - step
  return {
    ...state,
    center: wrap(state.center + step, n),
    screen: { at: 'square', option: null, offset, since: now },
  }
}

function choose(state: State, index: number): State {
  const { screen } = state
  if (screen.at === 'square') {
    const option = options(state)[index]
    return option ? { ...state, screen: { ...screen, option, restore: false } } : state
  }
  const length = screen.at === 'list' ? here(state).items.length : actions(state).length
  if (screen.focus < 0 || index < 0 || index >= length) return state
  if (screen.at === 'list') return highlight(state, index, false)
  return { ...state, screen: { ...screen, focus: index } }
}

function tap(state: State, hit: Tap, now: number): State {
  if (hit.on === 'choice') {
    const chosen = choose(state, hit.index)
    return chosen === state ? state : select(chosen)
  }
  if (hit.on === 'stop') {
    if (state.screen.at !== 'square' || !state.stands[hit.index]) return state
    const distance = hit.index - state.center
    const n = state.stands.length
    if (distance)
      return walk(state, Math.abs(distance) > n / 2 ? distance - Math.sign(distance) * n : distance, now)
    return select({ ...state, screen: square() })
  }
  if (state.screen.at === 'square') return select({ ...state, screen: square() })
  if (state.screen.at === 'play' || state.screen.at === 'film')
    return state.screen.focus < 0 ? pause(state) : select(choose(state, 0))
  return state
}

const paces = ['slow', 'normal', 'lively'] as const

function press(state: State, key: Key, held: number, now: number): State {
  const { screen } = state
  if (key === 'back') return back(state)
  if (key === 'ok') return select(state)
  if (key === 'pause') return pause(state)
  if (key === 'play' || key === 'toggle') {
    if (screen.at === 'play' || screen.at === 'film') {
      if (screen.focus >= 0) return select(choose(state, 0))
      return key === 'toggle' ? pause(state) : state
    }
    return screen.at === 'list' || (screen.at === 'square' && !screen.option) ? select(state) : state
  }
  const horizontal = key === 'left' || key === 'right'
  const step = key === 'left' || key === 'up' ? -1 : 1
  if (screen.at === 'square') {
    if (key === 'up' && focus(state) <= 0) return back(state)
    if (key === 'down' && !screen.option) return choose(state, 0)
    if (!screen.option) return walk(state, step, now)
    return choose(state, wrap(focus(state) + step, options(state).length))
  }
  if (screen.at === 'play' && screen.focus < 0) {
    if (horizontal) return { ...state, screen: seek(screen, step) }
    const pace = paces[Math.max(0, Math.min(2, paces.indexOf(screen.pace) - step))] ?? 'normal'
    const records = state.records.care
      ? state.records
      : { ...state.records, pace: { ...state.records.pace, [screen.routine.id]: pace } }
    return { ...state, records, screen: { ...screen, pace, noteUntil: now + 1800 } }
  }
  if (screen.at === 'film' && screen.focus < 0 && horizontal) {
    const jump = held >= 3000 ? 120 : held >= 1200 ? 45 : 15
    const time = Math.max(0, Math.min(screen.length || Infinity, screen.time + step * jump))
    return { ...state, screen: { ...screen, time, seek: screen.seek + 1 } }
  }
  const size = screen.at === 'list' ? here(state).items.length : actions(state).length
  return choose(state, wrap(screen.focus + step, size))
}

function tick(state: State, beat: number, day: string, now: number): State {
  const { screen } = state
  if (screen.at === 'done' && now - state.lastInput >= 60000) return { ...state, screen: square() }
  if (screen.at !== 'play' || screen.focus >= 0) {
    if (!day || (!state.records.pending && day === state.records.day)) return state
    return { ...state, records: recordDay(state.records, day, false) }
  }
  const next = advance(screen, beat)
  if (next === screen) return state
  const delta = next.seconds - screen.seconds
  const updated = credit(state, delta, day, now, {
    routine: screen.routine.id,
    beats: next.moved - screen.moved,
    goal: screen.required,
  })
  if (next.beat >= next.track.totalBeats)
    return finish(updated, { kind: 'set', routine: next.routine }, next.seconds, now)
  return { ...updated, screen: next }
}

type Exercise = { routine: RoutineId; beats: number; goal: number } | { film: string; goal: number }

function credit(state: State, delta: number, day: string, now: number, exercise: Exercise) {
  const today = recordDay(state.records, day, false)
  if (!delta) return today === state.records ? state : { ...state, records: today }
  const records = { ...today, seconds: today.seconds + delta }
  let earned = false
  if ('routine' in exercise) {
    const { routine, beats } = exercise
    const previous = today.practiceBeats[routine] ?? 0
    const total = previous + beats
    records.practiceBeats = { ...today.practiceBeats, [routine]: total }
    earned = previous < exercise.goal && total >= exercise.goal
  } else {
    const { film } = exercise
    const total = (today.watchSeconds[film] ?? 0) + delta
    records.watchSeconds = { ...today.watchSeconds, [film]: total }
    earned = total >= exercise.goal
  }
  const activity = (now - state.lastMove > 300000 ? 0 : state.activity) + delta
  return {
    ...state,
    activity,
    lastMove: now,
    records: earned ? recordDay(records, day, true) : records,
  }
}

/** Every key and every start of the picture brings the progress bar, which then leaves by itself. */
function showBar(state: State, now: number): State {
  const { screen, records } = state
  if (screen.at !== 'film') return state
  return { ...state, screen: { ...screen, barUntil: now + (records.care ? 8000 : 4500) } }
}

export function reduce(state: State, event: Event, now: number): State {
  const next = transition(state, event, now)
  const { screen } = next
  if (screen.at === 'play' && screen !== state.screen) {
    const id = screen.routine.id
    const move = screen.track.resumeMove(Math.max(screen.firstBeat, screen.beat))
    if (next.records.moves[id] === move) return next
    const moves = { ...next.records.moves, [id]: move }
    return { ...next, records: { ...next.records, moves } }
  }
  if (screen.at === 'done' && screen.programme.kind === 'set' && state.screen.at === 'play') {
    const moves = { ...next.records.moves }
    delete moves[screen.programme.routine.id]
    return { ...next, records: { ...next.records, moves } }
  }
  return applyIncomingShelves(next)
}

function applyIncomingShelves(next: State): State {
  const { screen, incoming } = next
  if (!incoming || screen.at !== 'square' || screen.option) return next
  const stands = squareStands(incoming)
  const target = screen.restore ? next.records.last : here(next).id
  const center = stands.findIndex((stand) => stand.id === target)
  return {
    ...next,
    screen: { ...screen, restore: center < 0 && next.records.last === target },
    stands,
    incoming: null,
    center: center < 0 ? Math.min(next.center, stands.length - 1) : center,
  }
}

function transition(state: State, event: Event, now: number): State {
  const { screen } = state
  switch (event.type) {
    case 'key':
      return showBar(press({ ...state, lastInput: now }, event.key, event.held, now), now)
    case 'tap':
      return showBar(tap({ ...state, lastInput: now }, event.tap, now), now)
    case 'tick':
      return tick(state, event.beat, event.day, now)
    case 'sleep':
      return pause(state)
    case 'flowers': {
      const saved = state.records.flowers
      const flowers = Array.from(new Set(saved.concat(event.days)))
      if (flowers.length === saved.length) return state
      return { ...state, records: { ...state.records, flowers } }
    }
    case 'companion':
      if (!event.on && screen.at === 'square' && screen.option === 'talk')
        return { ...state, companion: false, screen: { ...screen, option: null } }
      return event.on === state.companion ? state : { ...state, companion: event.on }
    case 'catalogue':
      return { ...state, incoming: event.shelves }
    case 'answer': {
      if (screen.at !== 'talk' || screen.turns !== event.turns || screen.answer !== 'waiting') return state
      return { ...state, screen: { ...screen, answer: event.answer ?? screen.urgent, focus: 0 } }
    }
    case 'position': {
      if (screen.at !== 'film') return state
      const seconds = screen.seconds + event.played
      const target = event.length ? Math.min(180, event.length / 2) : 180
      const updated =
        event.played > 0 && here(state).id !== 'cinema'
          ? credit(state, event.played, event.day, now, { film: screen.video.url, goal: target })
          : state
      return { ...updated, screen: { ...screen, seconds, time: event.time, length: event.length } }
    }
    case 'playing': {
      if (screen.at !== 'film') return state
      const playing = { ...state, screen: { ...screen, ready: true, waiting: false } }
      return screen.ready && !screen.waiting ? playing : showBar(playing, now)
    }
    case 'waiting':
      return screen.at === 'film' ? { ...state, screen: { ...screen, waiting: true } } : state
    case 'failed': {
      if (screen.at !== 'film') return state
      const { seconds, retry } = screen
      const failures = seconds - screen.failedAt >= 30 ? 1 : screen.failures + 1
      if (failures > 4) return leaveFilm(state, screen, 'failed')
      return {
        ...state,
        screen: {
          ...screen,
          retry: retry + 1,
          retryDelay: event.reason === 'unavailable' && failures > 1 ? 1000 * 2 ** (failures - 1) : 0,
          failures,
          failedAt: seconds,
          waiting: screen.waiting || screen.ready || failures > 1,
        },
      }
    }
    case 'ended':
      return screen.at === 'film' ? leaveFilm({ ...state, lastInput: now }, screen, 'ended') : state
  }
}
