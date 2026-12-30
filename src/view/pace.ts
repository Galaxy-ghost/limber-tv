/** Watches the time between frames and gives up canvas detail when the chip cannot keep up. Words are not affected. */
export interface Pace {
  /** Share of full resolution for the moving layers. */
  readonly quality: number
  /** Call once per frame. True when `quality` has just changed. */
  tick(now: number): boolean
}

const steps = [1, 0.8, 0.64]
/** Milliseconds: longer than one frame at 60 Hz, shorter than two. */
const late = 24
const sample = 90

export function createPace(): Pace {
  let level = 0,
    last = 0,
    frames = 0,
    sum = 0,
    before = 0,
    fixed = false
  return {
    get quality() {
      return steps[level] ?? 1
    },
    tick(now) {
      const gap = now - last
      last = now
      // A pause of the page is not a slow frame.
      if (fixed || gap <= 0 || gap > 250) return false
      frames++
      sum += gap
      if (frames < sample) return false
      const mean = sum / frames
      frames = 0
      sum = 0
      if (before && mean > before * 0.92) {
        // Fewer pixels did not help, so pixels are not the trouble: go back and stay there.
        fixed = true
        level--
        return true
      }
      before = 0
      if (mean <= late || level === steps.length - 1) return false
      before = mean
      level++
      return true
    },
  }
}
