import type { SampleBank, Take } from './sampleBank.ts'
import type { InstrumentId } from './samples.ts'
import type { NoteEvent } from './score.ts'

interface Seat {
  gain: number
  pan: number
  /** Share sent to the echo that stands in for a room. */
  echo: number
  attack: number
  release: number
  /** Seconds a plucked note rings past its written end. */
  ring: number
}

const SEATS: Readonly<Record<InstrumentId, Seat>> = {
  flute: { gain: 0.56, pan: 0.15, echo: 0.3, attack: 0.02, release: 0.16, ring: 0 },
  suona: { gain: 0.34, pan: -0.1, echo: 0.15, attack: 0.015, release: 0.1, ring: 0 },
  erhu: { gain: 0.56, pan: -0.15, echo: 0.25, attack: 0.03, release: 0.18, ring: 0 },
  accordion: { gain: 0.4, pan: 0.1, echo: 0.12, attack: 0.02, release: 0.1, ring: 0 },
  pad: { gain: 0.29, pan: 0, echo: 0.1, attack: 0.25, release: 0.5, ring: 0 },
  zheng: { gain: 0.8, pan: -0.25, echo: 0.3, attack: 0.002, release: 0.3, ring: 1.2 },
  yangqin: { gain: 0.55, pan: 0.3, echo: 0.2, attack: 0.002, release: 0.2, ring: 0.5 },
  bass: { gain: 0.58, pan: 0, echo: 0, attack: 0.004, release: 0.08, ring: 0.03 },
  drums: { gain: 0.8, pan: 0, echo: 0.06, attack: 0.001, release: 0.05, ring: 3 },
}

const MAX_VOICES = 16
const ECHO_SECONDS = 0.21
const ECHO_FEEDBACK = 0.3
const DUCKED = 0.32

interface Voice {
  source: AudioBufferSourceNode
  gain: GainNode
  end: number
}

/** Everything of one performance, so that it can fade out as a whole while the next one starts. */
interface Stage {
  out: GainNode
  room: DelayNode
  desks: Partial<Record<InstrumentId, GainNode>>
  voices: Voice[]
}

/** The players and their mixing desk. Works the same on a live and on an offline context. */
export class Ensemble {
  private readonly context: BaseAudioContext
  private readonly bank: SampleBank
  private readonly music: GainNode
  private readonly speech: GainNode
  private stage: Stage

  constructor(context: BaseAudioContext, bank: SampleBank) {
    this.context = context
    this.bank = bank
    this.music = this.createGain(1)
    this.music.connect(context.destination)
    this.speech = this.createGain(1)
    this.speech.connect(context.destination)
    this.stage = this.createStage()
  }

  play(event: NoteEvent, when: number, secondsPerBeat: number): void {
    const take = this.bank.find(event.on, event.note)
    if (!take) return
    const seat = SEATS[event.on]
    const rate = event.on === 'drums' ? 1 : 2 ** ((event.note - take.sample.note) / 12)
    const written = when + event.beats * secondsPerBeat
    const looped = take.sample.loopStart !== undefined
    const end = looped ? written : Math.min(written + seat.ring, when + take.sample.length / rate)

    this.makeRoomForVoice(when)
    const source = this.createSource(take, rate)
    const gain = this.context.createGain()
    gain.gain.setValueAtTime(0, when)
    gain.gain.linearRampToValueAtTime(event.gain, when + seat.attack)
    gain.gain.setTargetAtTime(0, Math.max(end, when + seat.attack), seat.release / 4)
    source.connect(gain)
    gain.connect(this.deskOf(event.on))
    source.start(when, take.origin + take.sample.at)
    source.stop(end + seat.release)
    source.onended = () => gain.disconnect()
    this.stage.voices.push({ source, gain, end: end + seat.release })
  }

  /** Fades out everything that sounds or is about to. */
  hush(when: number): void {
    const { out, voices } = this.stage
    out.gain.setTargetAtTime(0, when, 0.025)
    for (const voice of voices) voice.source.stop(when + 0.15)
    setTimeout(() => out.disconnect(), 400)
    this.stage = this.createStage()
  }

  speak(buffer: AudioBuffer, when: number): AudioBufferSourceNode {
    const source = this.context.createBufferSource()
    source.buffer = buffer
    source.connect(this.speech)
    source.start(when)
    return source
  }

  duck(on: boolean, when: number): void {
    this.music.gain.cancelScheduledValues(when)
    this.music.gain.setTargetAtTime(on ? DUCKED : 1, when, on ? 0.05 : 0.25)
  }

  private createSource(take: Take, rate: number): AudioBufferSourceNode {
    const source = this.context.createBufferSource()
    source.buffer = take.buffer
    source.playbackRate.value = rate
    const { loopStart, loopEnd } = take.sample
    if (loopStart !== undefined && loopEnd !== undefined) {
      source.loop = true
      source.loopStart = take.origin + loopStart
      source.loopEnd = take.origin + loopEnd
    }
    return source
  }

  private makeRoomForVoice(when: number): void {
    const { stage } = this
    stage.voices = stage.voices.filter((voice) => voice.end > when)
    if (stage.voices.length < MAX_VOICES) return
    const leaving = stage.voices.reduce((first, next) => (next.end < first.end ? next : first))
    leaving.gain.gain.cancelScheduledValues(when)
    leaving.gain.gain.setTargetAtTime(0, when, 0.008)
    leaving.source.stop(when + 0.05)
    stage.voices = stage.voices.filter((voice) => voice !== leaving)
  }

  private deskOf(id: InstrumentId): GainNode {
    const desk = this.stage.desks[id] ?? this.createDesk(SEATS[id])
    this.stage.desks[id] = desk
    return desk
  }

  private createDesk(seat: Seat): GainNode {
    const desk = this.createGain(seat.gain)
    const pan = this.context.createStereoPanner()
    pan.pan.value = seat.pan
    desk.connect(pan)
    pan.connect(this.stage.out)
    const echo = this.createGain(seat.echo)
    desk.connect(echo)
    echo.connect(this.stage.room)
    return desk
  }

  private createStage(): Stage {
    const out = this.createGain(1)
    out.connect(this.music)
    const room = this.context.createDelay(1)
    room.delayTime.value = ECHO_SECONDS
    const soften = this.context.createBiquadFilter()
    soften.type = 'lowpass'
    soften.frequency.value = 2200
    const feedback = this.createGain(ECHO_FEEDBACK)
    room.connect(soften)
    soften.connect(feedback)
    feedback.connect(room)
    soften.connect(out)
    return { out, room, desks: {}, voices: [] }
  }

  private createGain(value: number): GainNode {
    const node = this.context.createGain()
    node.gain.value = value
    return node
  }
}
