import { type InstrumentId, SAMPLES, type Sample } from './samples.ts'

export interface Take {
  buffer: AudioBuffer
  sample: Sample
  /** Seconds the decoder put in front of the file. */
  origin: number
}

declare global {
  interface Window {
    webkitOfflineAudioContext?: typeof OfflineAudioContext
  }
}

export function fetchBytes(url: string): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    // XMLHttpRequest also reads file:// inside an Android WebView, where fetch does not.
    const request = new XMLHttpRequest()
    request.open('GET', url)
    request.responseType = 'arraybuffer'
    request.timeout = 15000
    request.onload = () =>
      request.response?.byteLength > 0 && request.status < 400
        ? resolve(request.response)
        : reject(new Error(url))
    request.onerror = () => reject(new Error(url))
    request.ontimeout = request.onerror
    request.send()
  })
}

/** Decodes without an audio device, so sounds are ready before the first key press and outlive a lost device. */
export function decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
  return new Promise((resolve, reject) => {
    const Offline = window.OfflineAudioContext ?? window.webkitOfflineAudioContext
    const context = new Offline(1, 1, 44100)
    const promise = context.decodeAudioData(bytes, resolve, reject) as Promise<AudioBuffer> | undefined
    promise?.catch(reject)
  })
}

/** Time of the marker pulse that opens every sample file. */
function originOf(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0)
  const end = Math.min(data.length, Math.floor(buffer.sampleRate * 0.12))
  for (let index = 0; index < end; index++) {
    if (Math.abs(data[index] ?? 0) > 0.4) return index / buffer.sampleRate
  }
  return 0
}

export class SampleBank {
  private readonly folder: string
  private readonly loading: Partial<Record<InstrumentId, Promise<void>>> = {}
  private readonly loaded: Partial<Record<InstrumentId, { buffer: AudioBuffer; origin: number }>> = {}

  constructor(folder: string) {
    this.folder = folder
  }

  /** Settles when every instrument is ready or has failed. A failed one is asked for again next time. */
  load(instruments: readonly InstrumentId[]): Promise<void> {
    return Promise.all(instruments.map((id) => this.loadOne(id))).then(() => undefined)
  }

  find(id: InstrumentId, note: number): Take | null {
    const recording = this.loaded[id]
    if (!recording) return null
    const samples: readonly Sample[] = SAMPLES[id]
    const sample = samples.reduce((best, next) =>
      Math.abs(next.note - note) < Math.abs(best.note - note) ? next : best,
    )
    return { ...recording, sample }
  }

  private loadOne(id: InstrumentId): Promise<void> {
    const loading = this.loading[id] ?? this.request(id)
    this.loading[id] = loading
    return loading
  }

  private request(id: InstrumentId): Promise<void> {
    return fetchBytes(`${this.folder}/${id}.mp3`)
      .then(decode)
      .then((buffer) => {
        this.loaded[id] = { buffer, origin: originOf(buffer) }
      })
      .catch(() => {
        delete this.loading[id]
      })
  }
}
