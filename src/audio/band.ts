import { DeviceClock } from './deviceClock.ts'
import { Ensemble } from './ensemble.ts'
import { decode, fetchBytes, SampleBank } from './sampleBank.ts'
import type { InstrumentId } from './samples.ts'
import { compile, eventsBetween, type NoteEvent, type Score, type TuneId } from './score.ts'
import { Timeline } from './timeline.ts'
import { TUNES } from './tunes/index.ts'

export type { TuneId } from './score.ts'

/**
 * The clock of the app. Beat 0 is the first downbeat of the dance, and the two bars before it, beats -8 to 0, are the
 * count-in. Nothing here throws or rejects: without a working audio device the beat goes on in silence.
 */
export interface Band {
  /** Call inside every key press. The first one opens the device, a later one wakes it if the TV put it to sleep. */
  unlock(): void
  /** Settles when the sounds are ready, or after a few seconds when they are not coming. */
  load(tune: TuneId): Promise<void>
  /** From -8 for a count-in. */
  play(tune: TuneId, bpm: number, fromBeat: number): void
  pause(): void
  resume(): void
  seek(beat: number): void
  /** Takes effect about a fifth of a second later, behind the notes already handed to the device. */
  setBpm(bpm: number): void
  /** The beat being heard right now. Stands still while paused or while the page is hidden. */
  beat(): number
  /** Settles when the clip ends, is replaced or cannot be played. */
  say(url: string): Promise<void>
  /** Call after `pause`. */
  cheer(): void
  tick(): void
  /** Pauses the tune and stops the voice and every lingering sound at once. `play` and `resume` work as usual after it. */
  silence(): void
}

const ALWAYS_LOADED: readonly InstrumentId[] = ['drums', 'yangqin', 'pad']
const LOAD_PATIENCE = 6000
const PULSE = 25
/** Seconds of music handed to the device in advance. */
const AHEAD = 0.2
const LEAD = 0.07
/** Longest wait for the device to start before the beat goes on without it. */
const DEVICE_PATIENCE = 0.8
/** A longer silence of the timer means the page or the TV was asleep. The beat waits instead of jumping. */
const SLEEP = 1
const WAKE_EVERY = 1
const REOPEN_AFTER = 3
const REOPEN_EVERY = 10
/** Used where the browser does not report the delay of the output. Typical for an HDMI TV. */
const UNREPORTED_LATENCY = 0.04
const MAX_LATENCY = 0.5

const TICK: NoteEvent = { beat: 0, beats: 0.2, on: 'drums', note: 7, gain: 0.3 }

const CHEER: readonly NoteEvent[] = [
  { beat: 0, beats: 3, on: 'pad', note: 50, gain: 0.5 },
  { beat: 0, beats: 3, on: 'pad', note: 57, gain: 0.4 },
  { beat: 0, beats: 3, on: 'pad', note: 66, gain: 0.35 },
  { beat: 0, beats: 0.5, on: 'yangqin', note: 62, gain: 0.5 },
  { beat: 0.25, beats: 0.5, on: 'yangqin', note: 66, gain: 0.5 },
  { beat: 0.5, beats: 0.5, on: 'yangqin', note: 69, gain: 0.55 },
  { beat: 0.75, beats: 0.5, on: 'yangqin', note: 71, gain: 0.55 },
  { beat: 1, beats: 2, on: 'yangqin', note: 74, gain: 0.7 },
  { beat: 1, beats: 2, on: 'yangqin', note: 66, gain: 0.4 },
  { beat: 1, beats: 1, on: 'drums', note: 10, gain: 0.12 },
]
const CHEER_SECONDS_PER_BEAT = 0.6

interface Device {
  context: AudioContext
  ensemble: Ensemble
  clock: DeviceClock
  /** Seconds between the clock of the context and the loudspeaker. */
  latency: number
}

type State =
  | { kind: 'idle' }
  | { kind: 'paused'; score: Score; bpm: number; beat: number }
  | {
      kind: 'playing'
      score: Score
      timeline: Timeline
      /** Wall time up to which notes have been handed to the device. */
      horizon: number
      /** Wall time until which the first beat waits for the device. */
      waitUntil: number
    }

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext
  }
}

const wallTime = () => performance.now() / 1000

/** Seconds between the clock of the context and the loudspeaker. */
function latencyOf(context: Partial<AudioContext>, clock: DeviceClock): number {
  // The time stamp of the output agrees with a recording of it to a millisecond. `outputLatency` is rounded.
  const { contextTime = 0, performanceTime = 0 } = context.getOutputTimestamp?.() ?? {}
  const measured = clock.offset - (contextTime - performanceTime / 1000)
  if (clock.live && contextTime > 0 && measured > 0 && measured < MAX_LATENCY) return measured
  const reported = context.outputLatency || UNREPORTED_LATENCY
  return Math.min(MAX_LATENCY, reported + (context.baseLatency ?? 0))
}

/** Reported latency trembles. A big change is real, such as a switch to wireless headphones. */
function smoothed(current: number, next: number): number {
  return Math.abs(next - current) > 0.05 ? next : current + (next - current) * 0.02
}

const wait = (milliseconds: number) => new Promise<void>((resolve) => setTimeout(resolve, milliseconds))

const instrumentsOf = (score: Score) =>
  Array.from(new Set([...ALWAYS_LOADED, ...score.intro.concat(score.loop).map((event) => event.on)]))

class LiveBand implements Band {
  private readonly bank: SampleBank
  private readonly scores: Partial<Record<TuneId, Score>> = {}
  private device: Device | null = null
  private lastOpened = Number.NEGATIVE_INFINITY
  private lastWake = Number.NEGATIVE_INFINITY
  private stalledSince: number | null = null
  private state: State = { kind: 'idle' }
  private timer: number | null = null
  private lastPulse = 0
  private playBeforeHidden = false
  private endClip: () => void = () => undefined

  constructor(sampleFolder: string) {
    this.bank = new SampleBank(sampleFolder)
    document.addEventListener('visibilitychange', () => this.followVisibility())
  }

  unlock(): void {
    this.bank.load(ALWAYS_LOADED)
    if (!this.device) this.openDevice()
    this.wakeDevice()
  }

  load(tune: TuneId): Promise<void> {
    return Promise.race([this.bank.load(instrumentsOf(this.scoreOf(tune))), wait(LOAD_PATIENCE)])
  }

  play(tune: TuneId, bpm: number, fromBeat: number): void {
    this.load(tune)
    this.start(this.scoreOf(tune), bpm, fromBeat)
  }

  pause(): void {
    this.playBeforeHidden = false
    if (this.state.kind !== 'playing') return
    const { score, timeline } = this.state
    const now = wallTime()
    this.state = { kind: 'paused', score, bpm: timeline.bpmAt(now), beat: timeline.beatAt(now) }
    this.stopTimer()
    this.hush()
  }

  resume(): void {
    if (this.state.kind !== 'paused') return
    this.start(this.state.score, this.state.bpm, this.state.beat)
  }

  seek(beat: number): void {
    if (this.state.kind === 'paused') this.state = { ...this.state, beat }
    if (this.state.kind === 'playing') {
      this.start(this.state.score, this.state.timeline.bpmAt(this.state.horizon), beat)
    }
  }

  setBpm(bpm: number): void {
    if (this.state.kind === 'paused') this.state = { ...this.state, bpm }
    if (this.state.kind === 'playing')
      this.state.timeline.changeBpm(Math.max(this.state.horizon, wallTime()), bpm)
  }

  beat(): number {
    if (this.state.kind === 'idle') return 0
    if (this.state.kind === 'paused') return this.state.beat
    this.pulse()
    return this.state.timeline.beatAt(wallTime())
  }

  say(url: string): Promise<void> {
    this.endClip()
    return new Promise((resolve) => {
      let source: AudioBufferSourceNode | null = null
      let ended = false
      const end = () => {
        if (ended) return
        ended = true
        source?.stop()
        this.duck(false)
        resolve()
      }
      this.endClip = end
      fetchBytes(url)
        .then(decode)
        .then((clip) => {
          if (ended) return
          if (!this.device) return end()
          this.duck(true)
          source = this.device.ensemble.speak(clip, this.device.context.currentTime + 0.08)
          source.onended = end
          // A device that has stopped never reports the end of a clip.
          setTimeout(end, (clip.duration + 1) * 1000)
        })
        .catch(end)
    })
  }

  cheer(): void {
    this.playNow(CHEER, CHEER_SECONDS_PER_BEAT)
  }

  tick(): void {
    this.playNow([TICK], 1)
  }

  silence(): void {
    this.endClip()
    this.pause()
    this.hush()
  }

  private scoreOf(tune: TuneId): Score {
    const score = this.scores[tune] ?? compile(TUNES[tune])
    this.scores[tune] = score
    return score
  }

  private playNow(events: readonly NoteEvent[], secondsPerBeat: number): void {
    if (this.device?.context.state !== 'running') return
    const { context, ensemble } = this.device
    const start = context.currentTime + 0.02
    for (const event of events) ensemble.play(event, start + event.beat * secondsPerBeat, secondsPerBeat)
  }

  private start(score: Score, bpm: number, beat: number): void {
    if (this.state.kind !== 'playing' && this.device) this.refreshClock(this.device)
    this.hush()
    const now = wallTime()
    const at = now + LEAD + this.latency()
    const deviceIsStarting = this.device !== null && !this.device.clock.live && this.stalledSince === null
    this.state = {
      kind: 'playing',
      score,
      timeline: new Timeline(at, beat, bpm),
      horizon: at,
      waitUntil: deviceIsStarting ? now + DEVICE_PATIENCE : now,
    }
    this.lastPulse = now
    if (this.timer === null) this.timer = window.setInterval(() => this.pulse(), PULSE)
    if (document.hidden) this.followVisibility()
  }

  private stopTimer(): void {
    if (this.timer !== null) window.clearInterval(this.timer)
    this.timer = null
  }

  private pulse(): void {
    if (this.state.kind !== 'playing') return
    const { state } = this
    const now = wallTime()
    const slept = now - this.lastPulse
    this.lastPulse = now
    if (slept > SLEEP) {
      state.timeline.delay(slept)
      state.horizon += slept
    }
    this.followDevice(now, state)
    this.schedule(now, state)
  }

  private followDevice(now: number, state: State & { kind: 'playing' }): void {
    if (!this.device) return
    const { clock, context } = this.device
    const change = clock.read(now, context.currentTime)
    const latency = latencyOf(context, clock)
    this.device.latency = change === 'started' ? latency : smoothed(this.device.latency, latency)
    if (change === 'stalled') this.stalledSince = now
    if (change === 'started' || change === 'jumped') {
      this.stalledSince = null
      this.hush()
      state.horizon = now + this.latency() + LEAD / 2
    }
    const isWaiting = !clock.live && now < state.waitUntil
    const { startsAt } = state.timeline
    if (startsAt > now && (isWaiting || change === 'started')) {
      state.timeline.delay(Math.max(0, now + LEAD + this.latency() - startsAt))
      state.horizon = state.timeline.startsAt
    }
    if (!clock.live && !isWaiting) this.reviveDevice(now)
  }

  private schedule(now: number, state: State & { kind: 'playing' }): void {
    const latency = this.latency()
    const target = now + latency + AHEAD
    if (target <= state.horizon) return
    const from = Math.max(state.horizon, now)
    const fromBeat = state.timeline.beatAt(from)
    const toBeat = state.timeline.beatAt(target)
    state.horizon = target
    if (!this.device?.clock.live) return
    const toAudio = this.device.clock.offset - latency
    const earliest = this.device.context.currentTime
    for (const event of eventsBetween(state.score, fromBeat, toBeat)) {
      const heard = state.timeline.timeOf(event.beat)
      if (heard + toAudio < earliest) continue
      this.device.ensemble.play(event, heard + toAudio, 60 / state.timeline.bpmAt(heard))
    }
  }

  private latency(): number {
    return this.device?.latency ?? 0
  }

  private openDevice(): void {
    const Context = window.AudioContext ?? window.webkitAudioContext
    this.lastOpened = wallTime()
    try {
      const context = new Context({ latencyHint: 'balanced' })
      const clock = new DeviceClock(wallTime(), context.currentTime)
      const ensemble = new Ensemble(context, this.bank)
      this.device = { context, ensemble, clock, latency: latencyOf(context, clock) }
    } catch {
      this.device = null
    }
  }

  private wakeDevice(): void {
    if (this.device?.context.state !== 'suspended') return
    const { resume } = this.device.context
    Promise.resolve(resume.call(this.device.context)).catch(() => undefined)
  }

  private refreshClock(device: Device): void {
    device.clock = new DeviceClock(wallTime(), device.context.currentTime)
    this.stalledSince = null
  }

  /** A TV that comes back from standby may leave the old context running but frozen. */
  private reviveDevice(now: number): void {
    this.stalledSince = this.stalledSince ?? now
    if (now - this.lastWake > WAKE_EVERY) {
      this.lastWake = now
      this.wakeDevice()
    }
    if (now - this.stalledSince < REOPEN_AFTER || now - this.lastOpened < REOPEN_EVERY) return
    if (this.device?.context.state !== 'running') return
    this.device.context.close().catch(() => undefined)
    this.openDevice()
  }

  private hush(): void {
    this.device?.ensemble.hush(this.device.context.currentTime)
  }

  private duck(on: boolean): void {
    this.device?.ensemble.duck(on, this.device.context.currentTime)
  }

  private followVisibility(): void {
    if (!document.hidden) {
      this.wakeDevice()
      if (this.playBeforeHidden) this.resume()
      this.playBeforeHidden = false
      return
    }
    const wasPlaying = this.state.kind === 'playing' || this.playBeforeHidden
    this.endClip()
    this.pause()
    this.playBeforeHidden = wasPlaying
  }
}

export function createBand(sampleFolder: string): Band {
  return new LiveBand(sampleFolder)
}
