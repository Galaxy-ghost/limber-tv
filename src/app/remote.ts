export type Key = 'left' | 'right' | 'up' | 'down' | 'ok' | 'back' | 'play' | 'pause' | 'toggle'

const names = new Map<string, Key>([
  ['ArrowLeft', 'left'],
  ['ArrowRight', 'right'],
  ['ArrowUp', 'up'],
  ['ArrowDown', 'down'],
  ['Enter', 'ok'],
  [' ', 'ok'],
  ['Space', 'ok'],
  ['Spacebar', 'ok'],
  ['Escape', 'back'],
  ['Backspace', 'back'],
  ['GoBack', 'back'],
  ['BrowserBack', 'back'],
  ['MediaPlayPause', 'toggle'],
  ['MediaPlay', 'play'],
  ['MediaPause', 'pause'],
  ['MediaStop', 'back'],
  ['MediaTrackNext', 'right'],
  ['MediaTrackPrevious', 'left'],
  ['MediaFastForward', 'right'],
  ['MediaRewind', 'left'],
])
const codes: Record<number, Key> = {
  4: 'back',
  8: 'back',
  13: 'ok',
  19: 'up',
  20: 'down',
  21: 'left',
  22: 'right',
  23: 'ok',
  27: 'back',
  32: 'ok',
  37: 'left',
  38: 'up',
  39: 'right',
  40: 'down',
  66: 'ok',
  461: 'back',
  10009: 'back',
}

export function keyOf(event: Pick<KeyboardEvent, 'key' | 'keyCode'>) {
  const key = event.key
  return key && key !== 'Unidentified' ? names.get(key) : codes[event.keyCode]
}

export function remote(press: (key: Key, held: number) => void, browsing: () => boolean) {
  let previous: Key | undefined
  let start = 0
  let last = -Infinity
  const accepted = new Map<Key, number>()
  function down(key: Key, repeat: boolean, now: number) {
    const single = key !== 'left' && key !== 'right' && key !== 'up' && key !== 'down'
    if (single && (repeat || now - (accepted.get(key) ?? -Infinity) < 250)) return
    if (key !== previous || !repeat) start = now
    if (repeat && key === previous && now - last < (browsing() ? 100 : 270)) return
    previous = key
    last = now
    accepted.set(key, now)
    press(key, now - start)
  }
  return down
}
