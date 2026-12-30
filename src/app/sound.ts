import type { Band } from '../audio/band.ts'
import { tempo } from './dance.ts'
import { chosen, type State } from './machine.ts'
import { narration, speaker } from './narration.ts'

function synthesis() {
  let cancel: (() => void) | null = null
  function speak(text: string) {
    const engine = window.speechSynthesis
    const voice = engine?.getVoices().find((v) => v.lang.toLowerCase().split(/[-_]/)[0] === 'zh')
    if (!engine) return Promise.resolve()
    return new Promise<void>((resolve) => {
      const line = new SpeechSynthesisUtterance(text)
      if (voice) line.voice = voice
      line.lang = voice?.lang ?? 'zh-CN'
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
  const say = speaker(async ({ url, text }) => {
    if (url && (await band.say(url))) return
    if (text) await synth.speak(text)
  })

  function silence() {
    say([])
    synth.stop()
    band.silence()
  }

  function sync(before: State | null, state: State) {
    const previous = before?.screen
    const { screen } = state
    const changed = previous?.at !== screen.at
    if (
      changed ||
      (screen.at === 'film' && screen.focus < 0 && previous?.at === 'film' && previous.focus >= 0)
    )
      silence()
    if (screen.at === 'film' && screen.focus < 0) return
    if (screen.at === 'square' && (changed || before?.center !== state.center)) {
      const item = chosen(state)
      if (item.kind === 'set') void band.load(item.routine.id)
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
    const lines = narration(before, state)
    if (!lines) return
    say(lines)
    // The next sentence is made while the first one is heard. The browser's cache hands it over.
    for (const { url } of lines.slice(1)) if (url) void fetch(url).catch(() => {})
  }
  return { sync, silence }
}
