import { type Key, keyOf, remote } from './remote.ts'

declare global {
  interface Window {
    limberAtHome: boolean
  }
}

export function recovery() {
  let reloading = false
  function report(error: unknown) {
    console.error(error)
    if (reloading) return
    // History survives reloads even when storage is disabled.
    const now = Date.now()
    try {
      const last = history.state?.limberReload
      if (typeof last === 'number' && Math.abs(now - last) < 60000) return
      history.replaceState({ ...history.state, limberReload: now }, '')
      reloading = true
      location.reload()
    } catch {
      // Never enter a reload loop if this WebView denies history access.
    }
  }
  window.addEventListener('error', (e) => report(e.error ?? e.message))
  window.addEventListener('unhandledrejection', (e) => report(e.reason))
  return report
}

export function controls(press: (key: Key, held: number) => void, browsing: () => boolean) {
  const down = remote(press, browsing)
  let held: Key | null = null
  let timer = 0
  function release() {
    held = null
    clearTimeout(timer)
  }
  function repeat() {
    if (!held) return
    down(held, true, performance.now())
    timer = window.setTimeout(repeat, browsing() ? 130 : 320)
  }
  window.addEventListener('keyup', (e) => {
    if (keyOf(e) === held) release()
  })
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', release)
  document.addEventListener('freeze', release)
  window.addEventListener('keydown', (event) => {
    const key = keyOf(event)
    if (!key || event.ctrlKey || event.metaKey || event.altKey) return
    event.preventDefault()
    if (event.repeat && key === held) return
    release()
    down(key, event.repeat, performance.now())
    // Legacy WebViews sometimes deliver a bare keyCode with no matching keyup.
    if (
      (key === 'left' || key === 'right' || (browsing() && (key === 'up' || key === 'down'))) &&
      event.key?.startsWith('Arrow')
    ) {
      held = key
      timer = window.setTimeout(repeat, 520)
    }
  })
  const limberReload = history.state?.limberReload
  function guard() {
    try {
      history.pushState({ ...history.state, limber: true, limberReload }, '')
    } catch {}
  }
  if (!history.state?.limber) guard()
  window.addEventListener('popstate', () => {
    release()
    guard()
    down('back', false, performance.now())
  })
}

export function standby(sleep: () => void) {
  let lock: WakeLockSentinel | null = null
  let pending = false
  async function wake() {
    if (!navigator.wakeLock || document.hidden || pending || (lock && !lock.released)) return
    pending = true
    try {
      lock = await navigator.wakeLock.request('screen')
    } catch {
      // Wake lock can be refused in battery saver mode.
    } finally {
      pending = false
    }
  }
  document.addEventListener('visibilitychange', () => (document.hidden ? sleep() : void wake()))
  window.addEventListener('pagehide', sleep)
  window.addEventListener('pageshow', wake)
  document.addEventListener('freeze', sleep)
  document.addEventListener('resume', wake)
  void wake()
}
