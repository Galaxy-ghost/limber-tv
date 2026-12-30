import type { RoutineId } from '../core/types.ts'
import type { InstrumentId } from './samples.ts'

export type TuneId = RoutineId

/**
 * Scores are numbered notation (简谱). Each word is one beat and its symbols share the beat equally:
 *   `5`  one beat      `56`  two halves      `5--6`  dotted      `5 -`  held for two beats
 *   `1'` octave up     `6,`  octave down     `0`     rest        `(13)` together     `|` bar line, ignored
 *
 * What a symbol means depends on the part:
 *   melody  scale degree
 *   chord   tone of the current chord counted upward: 1 root, 2 third, 3 fifth, 4 root above ...
 *   block   the same tones, folded into the octave above `low` so that chords move little
 *   drum    a letter of HITS
 */
export interface Part {
  read: 'melody' | 'chord' | 'block' | 'drum'
  on: InstrumentId
  gain: number
  /** Octaves up or down for melody and chord, lowest MIDI note for block, unused for drum. */
  place: number
  text: string
}

export interface Section {
  bars: number
  /** One word per bar, `1` or `4+5` for a change on the third beat. Repeats when shorter than the section. */
  chords: string
  /** Parts repeat when shorter than the section. */
  parts: readonly Part[]
}

export interface Tune {
  /** MIDI note of degree 1. */
  key: number
  /** Evens out loudness between tunes. */
  gain: number
  /** Two bars that end where the dance starts, at beat 0. */
  intro: Section
  body: readonly Section[]
}

export interface NoteEvent {
  beat: number
  beats: number
  on: InstrumentId
  note: number
  gain: number
}

export interface Score {
  /** The intro runs from `firstBeat` to 0, the loop from 0 to `loopBeats` and around again. */
  firstBeat: number
  loopBeats: number
  intro: readonly NoteEvent[]
  loop: readonly NoteEvent[]
}

export const BEATS_PER_BAR = 4

const HITS: Readonly<Record<string, number>> = {
  k: 0, // kick
  s: 1, // snare
  h: 2, // closed hat
  c: 3, // hand clap
  D: 4, // big drum
  d: 5, // small drum
  w: 6, // high wood block
  o: 7, // low wood block
  z: 8, // small cymbals
  G: 9, // gong
  g: 10, // small gong
}

const DEGREES: Readonly<Record<string, number>> = { 1: 0, 2: 2, 3: 4, 4: 5, 5: 7, 6: 9, 7: 11 }

const CHORDS: Readonly<Record<string, readonly number[]>> = {
  1: [0, 4, 7],
  2: [2, 5, 9],
  3: [4, 7, 11],
  4: [5, 9, 12],
  5: [7, 11, 14],
  6: [9, 12, 16],
}

interface Step {
  beat: number
  beats: number
  symbols: readonly string[]
}

export const melody = (on: InstrumentId, gain: number, place: number, text: string): Part => ({
  read: 'melody',
  on,
  gain,
  place,
  text,
})

export const chord = (on: InstrumentId, gain: number, place: number, text: string): Part => ({
  read: 'chord',
  on,
  gain,
  place,
  text,
})

export const block = (on: InstrumentId, gain: number, place: number, text: string): Part => ({
  read: 'block',
  on,
  gain,
  place,
  text,
})

export const drum = (gain: number, text: string): Part => ({
  read: 'drum',
  on: 'drums',
  gain,
  place: 0,
  text,
})

const wordsOf = (text: string) => text.split(/[\s|]+/).filter((word) => word !== '')

/** Splits a word into the sounds of its equal shares: `5(13)-` becomes [['5'], ['1', '3'], ['-']]. */
function sharesOf(word: string): string[][] {
  const groups = word.match(/\([^)]*\)|[^',()][',]*/g) ?? []
  return groups.map((group) => group.match(/[^',()][',]*/g) ?? [])
}

function stepsOf(text: string): { steps: Step[]; beats: number } {
  const steps: Step[] = []
  const words = wordsOf(text)
  words.forEach((word, wordIndex) => {
    const shares = sharesOf(word)
    shares.forEach((symbols, index) => {
      const last = steps[steps.length - 1]
      if (symbols[0] === '-' && last) last.beats += 1 / shares.length
      else steps.push({ beat: wordIndex + index / shares.length, beats: 1 / shares.length, symbols })
    })
  })
  return { steps: steps.filter((step) => step.symbols[0] !== '0'), beats: words.length }
}

function octavesOf(symbol: string): number {
  return symbol.split("'").length - symbol.split(',').length
}

const foldAbove = (note: number, low: number) => low + ((((note - low) % 12) + 12) % 12)

function noteOf(symbol: string, part: Part, key: number, tones: readonly number[]): number {
  const name = symbol.charAt(0)
  if (part.read === 'drum') return HITS[name] ?? 0
  if (part.read === 'melody') return key + (DEGREES[name] ?? 0) + 12 * (part.place + octavesOf(symbol))
  const index = Number(name) - 1
  const tone = key + (tones[index % 3] ?? 0)
  if (part.read === 'block') return foldAbove(tone, part.place)
  return tone + 12 * (part.place + Math.floor(index / 3))
}

/** Beat 1 leads, beat 3 supports, the rest stays light, so the downbeat is felt. */
function accentOf(beat: number): number {
  const inBar = beat % BEATS_PER_BAR
  if (inBar === 0) return 1
  if (inBar === 2) return 0.9
  return inBar % 1 === 0 ? 0.82 : 0.72
}

function chordAt(chords: readonly string[], beat: number): string {
  const word = chords[Math.floor(beat / BEATS_PER_BAR) % chords.length] ?? '1'
  const halves = word.split('+')
  return halves[beat % BEATS_PER_BAR >= BEATS_PER_BAR / 2 ? halves.length - 1 : 0] ?? '1'
}

/** Held chord tones start again where the harmony changes under them. */
function splitAtChanges(step: Step, chords: readonly string[]): Step[] {
  const half = BEATS_PER_BAR / 2
  const out: Step[] = []
  const end = step.beat + step.beats
  let from = step.beat
  for (let at = (Math.floor(from / half) + 1) * half; at < end; at += half) {
    if (chordAt(chords, at) === chordAt(chords, from)) continue
    out.push({ ...step, beat: from, beats: at - from })
    from = at
  }
  out.push({ ...step, beat: from, beats: end - from })
  return out
}

function eventsOfPart(part: Part, section: Section, key: number, gain: number): NoteEvent[] {
  const length = section.bars * BEATS_PER_BAR
  const chords = wordsOf(section.chords)
  const { steps, beats } = stepsOf(part.text)
  const events: NoteEvent[] = []
  for (let start = 0; start < length; start += beats) {
    for (const step of steps) {
      const placed = { ...step, beat: start + step.beat }
      if (placed.beat >= length) continue
      const pieces =
        part.read === 'chord' || part.read === 'block' ? splitAtChanges(placed, chords) : [placed]
      for (const piece of pieces) {
        const tones = CHORDS[chordAt(chords, piece.beat)] ?? []
        for (const symbol of piece.symbols) {
          events.push({
            beat: piece.beat,
            beats: piece.beats,
            on: part.on,
            note: noteOf(symbol, part, key, tones),
            gain: gain * part.gain * accentOf(piece.beat),
          })
        }
      }
    }
  }
  return events
}

function eventsOfSections(sections: readonly Section[], firstBeat: number, tune: Tune): NoteEvent[] {
  const events: NoteEvent[] = []
  let start = firstBeat
  for (const section of sections) {
    for (const part of section.parts) {
      for (const event of eventsOfPart(part, section, tune.key, tune.gain)) {
        events.push({ ...event, beat: event.beat + start })
      }
    }
    start += section.bars * BEATS_PER_BAR
  }
  return events.sort((a, b) => a.beat - b.beat)
}

const beatsOf = (sections: readonly Section[]) =>
  sections.reduce((sum, section) => sum + section.bars * BEATS_PER_BAR, 0)

export function compile(tune: Tune): Score {
  const firstBeat = -beatsOf([tune.intro])
  return {
    firstBeat,
    loopBeats: beatsOf(tune.body),
    intro: eventsOfSections([tune.intro], firstBeat, tune),
    loop: eventsOfSections(tune.body, 0, tune),
  }
}

/** Index of the first event at or after `beat`. */
function firstAt(events: readonly NoteEvent[], beat: number): number {
  let low = 0
  let high = events.length
  while (low < high) {
    const middle = (low + high) >> 1
    if ((events[middle] as NoteEvent).beat < beat) low = middle + 1
    else high = middle
  }
  return low
}

const slice = (events: readonly NoteEvent[], from: number, to: number) =>
  events.slice(firstAt(events, from), firstAt(events, to))

/** Every note that starts in [from, to), with beats counted on through the repeats. */
export function eventsBetween(score: Score, from: number, to: number): NoteEvent[] {
  const found = slice(score.intro, from, to)
  const firstRound = Math.max(0, Math.floor(from / score.loopBeats))
  for (let round = firstRound; round * score.loopBeats < to; round++) {
    const shift = round * score.loopBeats
    for (const event of slice(score.loop, from - shift, to - shift)) {
      found.push({ ...event, beat: event.beat + shift })
    }
  }
  return found
}
