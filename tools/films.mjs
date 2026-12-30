import { execFileSync, spawn, spawnSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'

const [mode, ...ids] = process.argv.slice(2)
if (!['check', 'covers'].includes(mode)) throw Error('Usage: node tools/films.mjs check|covers [film id…]')
const { shelves } = JSON.parse(readFileSync('public/films.json'))
const films = shelves.flatMap((s) => s.films)
const known = new Set()
for (const f of films) {
  if (
    !/^[a-z0-9_-]+$/.test(f.id) ||
    known.has(f.id) ||
    !f.sources?.length ||
    !Number.isFinite(f.seconds) ||
    !(f.at >= 0 && f.at < f.seconds)
  )
    throw Error(`Invalid film: ${f.id}`)
  known.add(f.id)
}
for (const id of ids) if (!known.has(id)) throw Error(`Unknown film: ${id}`)

function check(f, m) {
  const probe = JSON.parse(
    execFileSync(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_name,codec_type,height:format=duration',
        '-of',
        'json',
        m.url,
      ],
      { timeout: 60000 },
    ),
  )
  const seconds = Number(probe.format.duration)
  const video = probe.streams.find((s) => s.codec_type === 'video')
  const audio = probe.streams.find((s) => s.codec_type === 'audio')
  const rate = ((m.size * 8) / seconds / 1e6).toFixed(2)
  const valid =
    Math.abs(seconds - f.seconds) <= 3 &&
    video?.codec_name === 'h264' &&
    video.height > 0 &&
    (video.height >= 480 || m.quality >= m.best) &&
    audio?.codec_name === 'aac'
  console.log(
    `${valid ? 'OK' : 'FAIL'} ${seconds.toFixed(2)}/${f.seconds}s ${video?.codec_name}/${audio?.codec_name} ${video?.height}p moov=${m.front ? 'front' : 'end'} ${rate} Mbit/s ${m.mirrors.length} mirrors ${m.mirrors.join(', ')}`,
  )
  if (!valid) process.exitCode = 1
}

// The app shows a cover inside a round flower, so only the middle square of the picture counts.
function square(f, m) {
  const { stderr } = spawnSync(
    'ffmpeg',
    ['-ss', String(f.at), '-i', m.url, '-t', '4', '-vf', 'cropdetect=20:2:0', '-an', '-f', 'null', '-'],
    { timeout: 90000, encoding: 'utf8' },
  )
  // A night scene can be too dark to tell from black bars.
  const found = stderr.match(/crop=\d+:\d+:\d+:\d+/g)
  if (!found) return "crop='min(iw,ih)':'min(iw,ih)',scale=640:640"
  const [w, h, x, y] = found.at(-1).slice(5).split(':').map(Number)
  const side = Math.min(w, h)
  return `crop=${side}:${side}:${x + (w - side) / 2}:${y + (h - side) / 2},scale=640:640`
}

function cover(f, m) {
  const filter = square(f, m)
  for (const quality of [80, 64, 48, 32, 20, 10]) {
    const image = execFileSync(
      'ffmpeg',
      [
        '-v',
        'error',
        '-threads',
        '2',
        '-ss',
        String(f.at),
        '-i',
        m.url,
        '-frames:v',
        '1',
        '-vf',
        filter,
        '-c:v',
        'libwebp',
        '-quality',
        String(quality),
        '-f',
        'webp',
        '-',
      ],
      { timeout: 90000 },
    )
    if (image.length === 0) throw Error('No frame')
    if (image.length > 40000) continue
    mkdirSync('public/covers', { recursive: true })
    writeFileSync(`public/covers/${f.id}.webp`, image)
    console.log(`OK ${image.length} bytes`)
    return
  }
  throw Error('Cover exceeds 40 KB')
}

const helper = spawn('go', ['run', './cmd/films'], { cwd: 'server', stdio: ['pipe', 'pipe', 'inherit'] })
const lines = createInterface({ input: helper.stdout })[Symbol.asyncIterator]()
try {
  for (const film of films) {
    if (ids.length && !ids.includes(film.id)) continue
    for (const source of film.sources) {
      process.stdout.write(`${film.id} ${source.site} ${source.id ?? source.url} `)
      helper.stdin.write(`${JSON.stringify(source)}\n`)
      const { value, done } = await lines.next()
      if (done) throw Error('Resolver exited')
      const movie = JSON.parse(value)
      try {
        if (movie.error) throw Error(movie.error)
        if (mode === 'check') check(film, movie)
        else {
          cover(film, movie)
          break
        }
      } catch (error) {
        console.log('FAIL', error.message)
        if (mode === 'check' || source === film.sources.at(-1)) process.exitCode = 1
      }
    }
  }
} finally {
  helper.stdin.end()
}
