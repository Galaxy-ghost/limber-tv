import type { Event, Playback } from './machine.ts'
import { resumeAt } from './programmes.ts'
import { localDay } from './records.ts'

export function cinema(video: HTMLVideoElement, send: (event: Event) => void) {
  let current: Playback | null = null
  let attempt = 0
  let waiting = 0
  let from: number | null = null
  video.controls = false
  video.playsInline = true

  function position() {
    if (!current || video.readyState < 1 || video.seeking || video.error) return
    const time = video.currentTime
    const length = Number.isFinite(video.duration) ? video.duration : current.length
    const played = from === null ? 0 : Math.max(0, time - from)
    if (from !== null) from = time
    send({ type: 'position', time, length, played, day: localDay(new Date()) })
  }

  function seek(time: number) {
    from = null
    if (video.readyState >= 1) video.currentTime = Math.min(time, video.duration || Infinity)
  }
  video.onloadedmetadata = () => {
    if (!current) return
    const time = current.retry || current.seek ? current.time : resumeAt(current.time, video.duration)
    if (time) seek(time)
    else position()
  }
  video.onseeking = () => {
    from = null
  }
  video.onseeked = () => {
    if (!video.paused) from = video.currentTime
    position()
  }
  video.ontimeupdate = () => {
    // Some TVs go on after a stall without saying "playing".
    if (waiting && from !== null && video.currentTime > from) resumed()
    position()
  }

  function buffering() {
    if (waiting || !current || current.focus >= 0) return
    // Finding a film takes longer than fetching more of it.
    const patience = current.ready ? 7000 : 14000
    waiting = window.setTimeout(() => {
      send({ type: 'waiting' })
      waiting = window.setTimeout(() => send({ type: 'failed' }), patience)
    }, 1000)
  }
  function clearWait() {
    clearTimeout(waiting)
    waiting = 0
  }
  video.onwaiting = buffering
  function resumed() {
    clearWait()
    send({ type: 'playing' })
  }
  video.onplaying = () => {
    if (!current || video.paused || video.seeking) return
    from = video.currentTime
    resumed()
  }
  video.onpause = () => {
    if (!current || !video.paused || video.error) return
    position()
    from = null
    // The TV can stop a film by itself, for a call or another app.
    if (current.focus < 0 && !video.ended) send({ type: 'sleep' })
  }
  video.onended = () => {
    if (current && video.ended) send({ type: 'ended' })
  }
  video.onerror = () => {
    if (current && video.error) send({ type: 'failed' })
  }

  return (next: Playback | null) => {
    const old = current
    current = next
    if (!next) {
      attempt++
      clearWait()
      from = null
      video.pause()
      video.removeAttribute('src')
      video.load()
      return
    }
    const load = !old || next.retry !== old.retry
    if (load) {
      clearWait()
      from = null
      video.src = next.video.url + (next.retry ? `?retry=${next.retry}` : '')
    } else if (next.seek !== old.seek) seek(next.time)
    const wasPlaying = old && old.focus < 0
    const willPlay = next.focus < 0
    if (!load && wasPlaying === willPlay) return

    const token = ++attempt
    if (next.focus >= 0) {
      clearWait()
      video.pause()
      position()
      from = null
      return
    }
    if (!next.ready) buffering()
    const playing = video.play()
    playing?.catch(() => {
      if (token === attempt) send({ type: 'failed' })
    })
  }
}
