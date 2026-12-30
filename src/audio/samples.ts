/** Written by tools/samples/render.py. Times are seconds after the marker pulse of the file. */
export interface Sample {
  note: number
  at: number
  length: number
  loopStart?: number
  loopEnd?: number
}

export const SAMPLES = {
  flute: [
    { note: 62, at: 0.15, length: 1.5114, loopStart: 0.6, loopEnd: 1.58143 },
    { note: 67, at: 1.7414, length: 1.474, loopStart: 2.19143, loopEnd: 3.13544 },
    { note: 72, at: 3.2954, length: 1.3711, loopStart: 3.74544, loopEnd: 4.58658 },
    { note: 77, at: 4.7466, length: 1.5415, loopStart: 5.19658, loopEnd: 6.20807 },
    { note: 82, at: 6.3681, length: 1.5727, loopStart: 6.81807, loopEnd: 7.86075 },
    { note: 87, at: 8.0207, length: 1.512, loopStart: 8.47075, loopEnd: 9.45277 },
  ],
  suona: [
    { note: 62, at: 0.15, length: 1.1761, loopStart: 0.57, loopEnd: 1.24608 },
    { note: 67, at: 1.4061, length: 1.1795, loopStart: 1.82608, loopEnd: 2.50556 },
    { note: 72, at: 2.6656, length: 1.1798, loopStart: 3.08556, loopEnd: 3.76535 },
    { note: 77, at: 3.9254, length: 1.1824, loopStart: 4.34535, loopEnd: 5.02776 },
    { note: 82, at: 5.1878, length: 1.1797, loopStart: 5.60776, loopEnd: 6.28746 },
    { note: 87, at: 6.4475, length: 1.1805, loopStart: 6.86746, loopEnd: 7.548 },
  ],
  erhu: [
    { note: 55, at: 0.15, length: 1.4629, loopStart: 0.6, loopEnd: 1.53286 },
    { note: 60, at: 1.6929, length: 1.5354, loopStart: 2.14286, loopEnd: 3.1483 },
    { note: 65, at: 3.3083, length: 1.4263, loopStart: 3.7583, loopEnd: 4.65465 },
    { note: 70, at: 4.8146, length: 1.63, loopStart: 5.26465, loopEnd: 6.36467 },
    { note: 75, at: 6.5247, length: 1.5716, loopStart: 6.97467, loopEnd: 8.01624 },
    { note: 80, at: 8.1762, length: 1.4185, loopStart: 8.62624, loopEnd: 9.51478 },
  ],
  accordion: [
    { note: 55, at: 0.15, length: 1.2192, loopStart: 0.57, loopEnd: 1.28916 },
    { note: 61, at: 1.4492, length: 1.2661, loopStart: 1.86916, loopEnd: 2.63531 },
    { note: 67, at: 2.7953, length: 1.1397, loopStart: 3.21531, loopEnd: 3.85503 },
    { note: 73, at: 4.015, length: 1.1478, loopStart: 4.43503, loopEnd: 5.08286 },
    { note: 79, at: 5.2429, length: 1.2368, loopStart: 5.66286, loopEnd: 6.39961 },
    { note: 85, at: 6.5596, length: 1.1527, loopStart: 6.97961, loopEnd: 7.63229 },
  ],
  pad: [
    { note: 48, at: 0.15, length: 2.0903, loopStart: 0.6, loopEnd: 2.16029 },
    { note: 55, at: 2.3203, length: 2.0456, loopStart: 2.77029, loopEnd: 4.28594 },
    { note: 62, at: 4.4459, length: 2.4473, loopStart: 4.89594, loopEnd: 6.81327 },
    { note: 69, at: 6.9733, length: 2.1161, loopStart: 7.42327, loopEnd: 9.00932 },
  ],
  zheng: [
    { note: 45, at: 0.15, length: 2.6 },
    { note: 51, at: 2.83, length: 2.6 },
    { note: 57, at: 5.51, length: 2.6 },
    { note: 63, at: 8.19, length: 2.6 },
    { note: 69, at: 10.87, length: 2.6 },
    { note: 75, at: 13.55, length: 2.6 },
    { note: 81, at: 16.23, length: 2.6 },
    { note: 87, at: 18.91, length: 2.6 },
  ],
  yangqin: [
    { note: 55, at: 0.15, length: 1.8 },
    { note: 61, at: 2.03, length: 1.8 },
    { note: 67, at: 3.91, length: 1.8 },
    { note: 73, at: 5.79, length: 1.8 },
    { note: 79, at: 7.67, length: 1.8 },
    { note: 85, at: 9.55, length: 1.8 },
  ],
  bass: [
    { note: 33, at: 0.15, length: 1.5 },
    { note: 38, at: 1.73, length: 1.5 },
    { note: 43, at: 3.31, length: 1.5 },
    { note: 48, at: 4.89, length: 1.5 },
    { note: 53, at: 6.47, length: 1.5 },
  ],
  drums: [
    { note: 0, at: 0.15, length: 0.35 },
    { note: 1, at: 0.58, length: 0.3 },
    { note: 2, at: 0.96, length: 0.12 },
    { note: 3, at: 1.16, length: 0.3 },
    { note: 4, at: 1.54, length: 1.0 },
    { note: 5, at: 2.62, length: 0.45 },
    { note: 6, at: 3.15, length: 0.18 },
    { note: 7, at: 3.41, length: 0.2 },
    { note: 8, at: 3.69, length: 0.45 },
    { note: 9, at: 4.22, length: 3.0 },
    { note: 10, at: 7.3, length: 0.9 },
  ],
} as const satisfies Record<string, readonly Sample[]>

export type InstrumentId = keyof typeof SAMPLES
