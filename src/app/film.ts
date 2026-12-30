import type { Event, Film } from './machine.ts'

export function cinema(video: HTMLVideoElement, send: (event: Event) => void) {
  let current: Film | null = null
  let attempt = 0
  video.controls = false
  video.playsInline = true
  function position() {
    if (!current || video.readyState < 1) return
    send({
      type: 'position',
      time: video.currentTime,
      length: Number.isFinite(video.duration) ? video.duration : 0,
    })
  }
  function seek() {
    if (!current || video.readyState < 1) return
    video.currentTime = Math.min(current.time, video.duration || Infinity)
    position()
  }
  video.onloadedmetadata = seek
  video.ontimeupdate = position
  // The TV can stop a film by itself, for a call or another app.
  video.onpause = () => {
    if (current && current.focus < 0 && video.paused && !video.ended) send({ type: 'sleep' })
  }
  video.onended = () => {
    if (current && video.ended) send({ type: 'ended' })
  }
  video.onerror = () => {
    if (current && video.error) send({ type: 'failed' })
  }

  return (next: Film | null) => {
    const old = current
    current = next
    if (!next) {
      if (!old) return
      attempt++
      video.pause()
      video.removeAttribute('src')
      video.load()
      return
    }
    if (!old) video.src = next.video.url
    else if (next.seek !== old.seek) seek()
    const wasPlaying = old && old.focus < 0
    const willPlay = next.focus < 0
    if (wasPlaying === willPlay) return
    const token = ++attempt
    if (next.focus >= 0) {
      video.pause()
      position()
      return
    }
    const playing = video.play()
    playing?.catch(() => {
      if (token === attempt) send({ type: 'failed' })
    })
  }
}
