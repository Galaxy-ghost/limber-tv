/** Seconds of readings needed before the clock of the device is trusted. */
const SETTLE = 0.12
const WINDOW = 0.5
const STALL = 0.6
const JUMP = 0.05
/** Largest step back per window. Crystals drift far less than this. */
const STEP_BACK = 0.002

export type DeviceChange = 'none' | 'started' | 'jumped' | 'stalled'

/**
 * Finds how far the audio clock is ahead of the wall clock. `currentTime` may move in coarse steps, so a reading is
 * never ahead of the truth and often behind it: the highest difference seen in a window is the right one.
 */
export class DeviceClock {
  live = false
  /** Audio time minus wall time. */
  offset = 0

  private peak = Number.NEGATIVE_INFINITY
  private previousPeak = Number.NEGATIVE_INFINITY
  private windowStart: number
  private lastValue: number
  private lastMove: number

  constructor(wall: number, audio: number) {
    this.windowStart = wall
    this.lastValue = audio
    this.lastMove = wall
  }

  read(wall: number, audio: number): DeviceChange {
    if (audio !== this.lastValue) {
      this.lastValue = audio
      this.lastMove = wall
      this.peak = Math.max(this.peak, audio - wall)
    }
    if (wall - this.lastMove > STALL) return this.stall(wall)
    if (this.peak === Number.NEGATIVE_INFINITY) {
      this.windowStart = wall
      return 'none'
    }
    if (wall - this.windowStart < (this.live ? WINDOW : SETTLE)) return 'none'
    return this.closeWindow(wall)
  }

  private stall(wall: number): DeviceChange {
    const wasLive = this.live
    this.live = false
    this.peak = Number.NEGATIVE_INFINITY
    this.previousPeak = Number.NEGATIVE_INFINITY
    this.windowStart = wall
    return wasLive ? 'stalled' : 'none'
  }

  private closeWindow(wall: number): DeviceChange {
    const best = Math.max(this.peak, this.previousPeak)
    const recent = this.peak
    this.previousPeak = recent
    this.peak = Number.NEGATIVE_INFINITY
    this.windowStart = wall
    if (!this.live) {
      this.live = true
      this.offset = best
      return 'started'
    }
    if (Math.abs(recent - this.offset) > JUMP) {
      this.offset = recent
      this.previousPeak = Number.NEGATIVE_INFINITY
      return 'jumped'
    }
    const error = best - this.offset
    this.offset += error > 0 ? error / 2 : Math.max(-STEP_BACK, error)
    return 'none'
  }
}
