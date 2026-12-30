interface Segment {
  at: number
  beat: number
  bpm: number
}

/** Maps seconds to beats through tempo changes. Before its start it stands on the first beat. */
export class Timeline {
  private segments: Segment[]

  constructor(at: number, beat: number, bpm: number) {
    this.segments = [{ at, beat, bpm }]
  }

  get startsAt(): number {
    return (this.segments[0] as Segment).at
  }

  beatAt(time: number): number {
    const { at, beat, bpm } = this.segmentAt(time)
    return beat + (Math.max(0, time - at) * bpm) / 60
  }

  timeOf(beat: number): number {
    const segment = this.last((candidate) => candidate.beat <= beat)
    return segment.at + ((beat - segment.beat) * 60) / segment.bpm
  }

  bpmAt(time: number): number {
    return this.segmentAt(time).bpm
  }

  changeBpm(at: number, bpm: number): void {
    const beat = this.beatAt(at)
    const past = this.segments.filter((segment) => segment.at < at)
    this.segments = [...past.slice(-2), { at, beat, bpm }]
  }

  delay(seconds: number): void {
    this.segments = this.segments.map((segment) => ({ ...segment, at: segment.at + seconds }))
  }

  private segmentAt(time: number): Segment {
    return this.last((candidate) => candidate.at <= time)
  }

  private last(matches: (segment: Segment) => boolean): Segment {
    for (let index = this.segments.length - 1; index > 0; index--) {
      const segment = this.segments[index]
      if (segment && matches(segment)) return segment
    }
    return this.segments[0] as Segment
  }
}
