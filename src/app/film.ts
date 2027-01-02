import type { Event, Playback } from './machine.ts'
import { resumeAt } from './programmes.ts'
import { localDay } from './records.ts'

export function openingTime(film: Playback, duration: number) {
  const { time, length, retry, seek, video } = film
  if (!video.seconds && !retry && !seek) return resumeAt(time, duration)
  if (time > 0 && duration <= time && !(seek && time === length)) return null
  return time
}

export function cinema(video: HTMLVideoElement, send: (event: Event) => void) {
  let current: Playback | null = null
  let attempt = 0
  let waiting = 0
  let tv = ''
  let opening = false
  let retryTimer = 0
  let from: number | null = null
  video.controls = false
  video.playsInline = true

  function position() {
    if (!current || opening || video.readyState < 1 || video.seeking || video.error) return
    const time = video.currentTime
    const length = Number.isFinite(video.duration) ? video.duration : current.length
    const played = from === null ? 0 : Math.max(0, time - from)
    if (from !== null) from = time
    send({ type: 'position', time, length, played, day: localDay(new Date()) })
  }

  function seek(time: number) {
    clearWait()
    buffering()
    from = null
    if (video.readyState >= 1) video.currentTime = Math.min(time, video.duration || Infinity)
  }
  video.onloadedmetadata = () => {
    if (!current || !opening || video.readyState < 1) return
    const time = openingTime(current, video.duration)
    if (time === null) {
      send({ type: 'failed', reason: 'incompatible' })
      return
    }
    opening = false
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
    if (waiting || retryTimer || !current || current.focus >= 0) return
    const patience = 20000
    waiting = window.setTimeout(() => {
      send({ type: 'waiting' })
      waiting = window.setTimeout(() => send({ type: 'failed', reason: 'stalled' }), patience - 1000)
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
    if (!current || opening || video.paused || video.seeking) return
    from = video.currentTime
    resumed()
  }
  video.onpause = () => {
    if (!current || opening || !video.paused || video.error) return
    position()
    from = null
    // The TV can stop a film by itself, for a call or another app.
    if (current.focus < 0 && !video.ended) send({ type: 'sleep' })
  }
  video.onended = () => {
    if (current && !opening && video.ended) send({ type: 'ended' })
  }
  function failed() {
    const reason = video.error?.code === MediaError.MEDIA_ERR_DECODE ? 'incompatible' : 'unavailable'
    send({ type: 'failed', reason })
  }
  video.onerror = () => {
    if (current && !retryTimer && video.error) failed()
  }

  function open(next: Playback) {
    opening = true
    video.src = `${next.video.url}?tv=${tv}&retry=${next.retry}`
    if (next.focus < 0) play(next)
  }

  function play(next: Playback) {
    const token = ++attempt
    if (!next.ready || next.waiting) buffering()
    const playing = video.play()
    playing?.catch(() => {
      if (token === attempt) failed()
    })
  }

  function reconnect() {
    if (!retryTimer || !current || current.focus >= 0) return
    clearTimeout(retryTimer)
    retryTimer = 0
    open(current)
  }
  window.addEventListener('online', reconnect)

  return (next: Playback | null) => {
    const old = current
    current = next
    if (!next || !old || next.retry !== old.retry) {
      attempt++
      clearWait()
      clearTimeout(retryTimer)
      retryTimer = 0
      from = null
      opening = !!next
      if (!old && next) tv = Math.random().toString(36).slice(2)
      if (next && !next.retryDelay) return open(next)
      video.pause()
      video.removeAttribute('src')
      video.load()
      if (next) retryTimer = window.setTimeout(reconnect, next.retryDelay)
      return
    }
    if (retryTimer) {
      if (old.focus >= 0 && next.focus < 0) reconnect()
      return
    }
    if (next.seek !== old.seek) seek(next.time)
    const wasPlaying = old.focus < 0
    const willPlay = next.focus < 0
    if (wasPlaying === willPlay) return
    if (next.focus >= 0) {
      attempt++
      clearWait()
      video.pause()
      position()
      from = null
      return
    }
    play(next)
  }
}
