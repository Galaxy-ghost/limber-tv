/** Only the moving layers trade pixels for time. Words keep the screen's resolution. */
export interface Pace {
  readonly quality: number
  /** Call once per frame. True when the canvases need resizing. */
  tick(now: number): boolean
}

const key = 'limber.slowCanvas'
const day = 24 * 60 * 60 * 1000
/** Milliseconds. Even a quick TV stumbles while the page is still loading. */
const grace = 1500

function initialQuality() {
  try {
    const age = Date.now() - Number(localStorage.getItem(key))
    if (age >= 0 && age < day) return 0.5
  } catch {
    // Some WebViews disable storage.
  }
  return 1
}

export function createPace(): Pace {
  let quality = initialQuality()
  let last = -Infinity,
    born = 0,
    frames = 0,
    late = 0

  return {
    get quality() {
      return quality
    },
    tick(now) {
      if (quality === 0.5) return false
      const gap = now - last
      last = now
      // Ignore suspension, the first draw and TVs that already keep an even 30 Hz.
      born = born || now
      if (gap <= 0 || gap > 250 || now - born < grace) {
        frames = late = 0
        return false
      }
      if (gap > 40) late++
      if (++frames < 12) return false
      const slow = late >= 4
      frames = late = 0
      if (!slow) return false
      // Never alternate resolutions. Only remember a second slow window at the lower resolution.
      quality = quality === 1 ? 0.7 : 0.5
      if (quality === 0.5) {
        try {
          localStorage.setItem(key, String(Date.now()))
        } catch {
          // Keep this session's choice.
        }
      }
      return true
    },
  }
}
