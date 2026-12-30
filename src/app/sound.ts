import type { Band } from '../audio/band.ts'
import { tempo } from './dance.ts'
import type { State } from './machine.ts'
import { narration, speaker } from './narration.ts'

function synthesis() {
  let cancel: (() => void) | null = null
  function speak(text: string, lang: string) {
    const engine = window.speechSynthesis
    const voice = engine?.getVoices().find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === lang)
    if (!voice) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const line = new SpeechSynthesisUtterance(text)
      line.voice = voice
      line.lang = voice.lang
      function done() {
        clearTimeout(timer)
        if (cancel === stop) cancel = null
        resolve()
      }
      function stop() {
        engine.cancel()
        done()
      }
      const timer = window.setTimeout(stop, 30000)
      cancel = stop
      line.onend = done
      line.onerror = done
      engine.speak(line)
    })
  }
  return { speak, stop: () => cancel?.() }
}

export function music(band: Band) {
  const synth = synthesis()
  let language = 'zh'
  const say = speaker((line) => ('url' in line ? band.say(line.url) : synth.speak(line.text, language)))

  function silence() {
    say(null)
    synth.stop()
    band.silence()
  }

  function sync(before: State | null, state: State) {
    const previous = before?.screen
    const { screen, records } = state
    const changed = previous?.at !== screen.at
    language = records.lang.slice(0, 2)
    if (
      changed ||
      (screen.at === 'film' && screen.focus < 0 && previous?.at === 'film' && previous.focus >= 0)
    )
      silence()
    if (screen.at === 'film' && screen.focus < 0) return
    if (screen.at === 'square' && (changed || before?.center !== state.center)) {
      const routine = state.routines[state.center]
      if (routine) void band.load(routine.id)
    }
    if (screen.at === 'play') {
      if (previous?.at !== 'play') band.play(screen.routine.id, tempo(screen), screen.beat)
      else if (screen.focus >= 0 && previous.focus < 0) band.pause()
      else if (screen.focus < 0 && previous.focus >= 0) {
        band.seek(screen.beat)
        band.setBpm(tempo(screen))
        band.resume()
      } else if (screen.jump !== previous.jump) band.seek(screen.beat)
      else if (screen.pace !== previous.pace) band.setBpm(tempo(screen))
    }
    if (screen.at === 'done' && changed) band.cheer()
    if (screen.at === 'talk' && screen.answer === 'waiting' && !changed) silence()
    const line = narration(before, state)
    if (!line) return
    say(line)
    if (
      records.care &&
      screen.at === 'talk' &&
      previous?.at === 'talk' &&
      previous.answer === 'waiting' &&
      screen.answer !== 'waiting'
    ) {
      const first = screen.answer?.choices[0]
      say(first ? { text: first.text } : { url: '/voice/zh/ui-talk.mp3' })
    }
  }
  return { sync, silence }
}
