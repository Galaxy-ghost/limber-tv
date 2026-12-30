import { execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'
import { buildSync } from 'esbuild'
import { joints, legLength, project, solve } from '../src/core/body.ts'
import { sampleMove } from '../src/core/sample.ts'
import { seat, seatedRoutine } from '../src/core/seat.ts'
import { timeline } from '../src/core/timeline.ts'
import { routines } from '../src/routines/index.ts'

const {
  positionals: [name, filter],
  values,
} = parseArgs({
  allowPositionals: true,
  options: {
    half: { type: 'boolean' },
    side: { type: 'boolean' },
    seated: { type: 'boolean' },
    out: { type: 'string' },
    // Metres a second. Free arm swings are safe above the default, loaded or balancing moves are not.
    speed: { type: 'string', default: '2.5' },
  },
})
const fastest = Number(values.speed)
if (!name)
  throw new Error(
    'Usage: node tools/sheet.mjs <routine> [move] [--half] [--side] [--seated] [--speed 2.5] [--out path.png]',
  )
const root = fileURLToPath(new URL('..', import.meta.url))

async function loadRoutine() {
  if (name === 'demo') return (await import('../src/routines/demo.ts')).demo
  if (Object.hasOwn(routines, name)) return routines[name]
  const file = existsSync(name) ? resolve(name) : join(root, 'src/routines', `${name}.ts`)
  const module = await import(pathToFileURL(file).href)
  return module.default ?? Object.values(module).find((r) => Array.isArray(r?.moves))
}

const standing = await loadRoutine()
if (!standing?.moves?.length) throw new Error(`No moves found in ${name}`)
const seated = values.seated || standing.posture === 'chair'
const routine = seated ? seatedRoutine(standing) : standing
const moves = routine.moves.filter((move) => !filter || move.id === filter)
if (!moves.length) throw new Error(`Unknown move ${filter}`)
const sides = ['L', 'R']
const frequency = 48
const violations = new Set()

function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
}

function insideTrunk(hand, { pelvis: a, chest: b }) {
  const x = b.x - a.x,
    y = b.y - a.y,
    z = b.z - a.z
  const t = ((hand.x - a.x) * x + (hand.y - a.y) * y + (hand.z - a.z) * z) / (x * x + y * y + z * z)
  return (
    t >= 0 && t <= 1 && Math.hypot(hand.x - a.x - t * x, hand.y - a.y - t * y, hand.z - a.z - t * z) < 0.15
  )
}

function points(b) {
  const p = { pelvis: b.pelvis, chest: b.chest, neck: b.neck, head: b.head, nose: b.nose }
  for (const s of sides) {
    for (const k of ['shoulder', 'elbow', 'hand', 'hip', 'knee', 'ankle', 'heel', 'toe'])
      p[`${s}.${k}`] = b[s][k]
  }
  return p
}

function check(move, start, end, sample, phase) {
  let prev
  const seen = new Set()
  function report(beat, what, detail) {
    if (seen.has(what)) return
    seen.add(what)
    violations.add(`${move.id} @ ${beat.toFixed(3)} [${phase}] ${what} ${detail}`)
  }
  for (let i = 0; i <= Math.ceil((end - start) * frequency); i++) {
    const beat = Math.min(end, start + i / frequency)
    const raw = sample(beat)
    const p = seated ? seat(raw) : raw
    const b = solve(p, joints())
    const bend =
      (Math.acos(Math.cos((p.bend[0] * Math.PI) / 180) * Math.cos((p.bend[1] * Math.PI) / 180)) * 180) /
      Math.PI
    if (bend > 60.0001) report(beat, 'trunk bend', `${bend.toFixed(1)}°`)
    if (sides.every((s) => b[s].heel.y > b[s].heel.r + 1e-5 && b[s].toe.y > b[s].toe.r + 1e-5))
      report(beat, 'both feet airborne', '')
    for (const s of sides) {
      const l = b[s],
        reach = Math.hypot(...p.arms[s].to)
      if (reach > 1.00001) report(beat, `${s} hand unreachable`, `${reach.toFixed(4)} arm lengths`)
      const leg = distance(l.hip, l.ankle)
      if (leg > legLength + 0.00001 || p.legs[s].up < 0)
        report(beat, `${s} foot unreachable`, `${leg.toFixed(4)} m`)
      if (insideTrunk(l.hand, b)) report(beat, `${s} hand inside trunk`, '')
      if (
        prev &&
        p.legs[s].up === 0 &&
        prev.pose.legs[s].up === 0 &&
        Math.hypot(p.legs[s].to[0] - prev.pose.legs[s].to[0], p.legs[s].to[1] - prev.pose.legs[s].to[1]) >
          1e-7
      )
        report(beat, `${s} planted foot slides`, '')
    }
    const all = points(b)
    if (prev) {
      for (const [k, v] of Object.entries(all)) {
        const speed = (distance(v, prev.points[k]) * routine.bpm) / (60 * (beat - prev.beat))
        if (!Number.isFinite(speed) || speed > fastest) report(beat, `${k} speed`, `${speed.toFixed(2)} m/s`)
      }
    }
    prev = { pose: p, body: b, points: all, beat }
  }
  for (const beat of [start, end]) {
    const left = sample(beat - 1e-6),
      right = sample(beat + 1e-6)
    const a = points(solve(seated ? seat(left) : left, joints()))
    const b = points(solve(seated ? seat(right) : right))
    for (const k of Object.keys(a)) {
      if (distance(a[k], b[k]) > 0.0001) report(beat, 'discontinuous seam', k)
    }
  }
}

for (const move of moves) {
  const sample = (beat) => sampleMove(move, beat)
  check(move, 0, move.beats, sample, 'cycle')
  if (move.alternate) check(move, move.beats, move.beats * 2, sample, 'mirrored')
}
for (const rest of [0, 4]) {
  const track = timeline(routine, rest)
  for (const [i, move] of routine.moves.entries()) {
    if (!moves.includes(move) || i === routine.moves.length - 1) continue
    const length = move.beats * move.cycles
    const sample = (beat) => track.at(track.starts[i] + beat).pose
    check(move, Math.max(0, length - 2), length + rest, sample, rest ? 'rest' : 'transition')
  }
}
for (const v of violations) console.error(v)
console.log(`${violations.size} violations at ${frequency} samples/beat, ${routine.bpm} bpm`)
if (violations.size) process.exitCode = 1

const width = 172,
  height = 224,
  label = 150
const rows = []
for (const move of moves) {
  for (const yaw of values.side ? [move.view ?? 0, 90] : [move.view ?? 0]) {
    const frames = []
    for (let beat = 0; beat < move.beats; beat += values.half ? 0.5 : 1) {
      const p = sampleMove(move, beat)
      const body = project(
        solve(seated ? seat(p) : p),
        { x: width / 2, y: height - 19, scale: 84, yaw },
        joints(),
      )
      frames.push({ body, beat })
    }
    rows.push({ id: move.id, yaw, frames })
  }
}

function render(rows, style, width, height, label, figure, neutral) {
  const canvas = document.createElement('canvas')
  canvas.width = label + Math.max(...rows.map((r) => r.frames.length)) * width
  canvas.height = rows.length * height
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#f6f5ef'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (const row of rows) {
    ctx.fillStyle = '#17334c'
    ctx.font = 'bold 16px sans-serif'
    ctx.fillText(row.id, 10, height / 2 - 4, label - 20)
    ctx.font = '14px sans-serif'
    ctx.fillText(row.yaw === 90 ? 'side' : row.yaw ? `${row.yaw}°` : 'front', 10, height / 2 + 18)
    ctx.save()
    ctx.translate(label, 0)
    for (const { body, beat } of row.frames) {
      ctx.fillStyle = '#d6dcd7'
      ctx.fillRect(0, 0, 1, height)
      ctx.fillRect(0, height - 19, width, 1)
      ctx.fillStyle = '#17334c'
      ctx.fillText(String(beat), 8, 19)
      figure(ctx, body, { ...neutral, ...style })
      ctx.translate(width, 0)
    }
    ctx.restore()
    ctx.translate(0, height)
    ctx.fillStyle = '#c5cfcb'
    ctx.fillRect(0, -1, canvas.width, 1)
  }
  document.body.textContent = canvas.toDataURL('image/png')
}

const args = JSON.stringify([rows, { seated, prop: routine.prop }, width, height, label])
const { outputFiles } = buildSync({
  stdin: {
    contents: `import {figure,neutral} from './src/draw/figure.ts'; (${render})(...${args},figure,neutral)`,
    resolveDir: root,
  },
  bundle: true,
  write: false,
  target: 'chrome53',
})
const dir = mkdtempSync(join(tmpdir(), 'limber-render-'))
const output = resolve(
  values.out ??
    join(
      tmpdir(),
      `${[routine.id, filter, seated && 'seated', values.side && 'side', values.half && 'half']
        .filter(Boolean)
        .join('-')}.png`,
    ),
)
try {
  const file = join(dir, 'sheet.html')
  writeFileSync(
    file,
    `<!DOCTYPE html><body><script>${outputFiles[0].text.replaceAll('</script', '<\\/script')}</script>`,
  )
  const html = execFileSync(
    '/usr/bin/chromium',
    [
      '--headless',
      '--disable-gpu',
      '--disable-background-networking',
      '--no-first-run',
      `--user-data-dir=${dir}`,
      pathToFileURL(file).href,
      '--dump-dom',
    ],
    { encoding: 'utf8', maxBuffer: 128 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'], timeout: 30000 },
  )
  const png = html.match(/data:image\/png;base64,([a-zA-Z0-9+/=]+)/)?.[1]
  if (!png) throw new Error('Chromium did not return a PNG')
  writeFileSync(output, Buffer.from(png, 'base64'))
  console.log(output)
} finally {
  rmSync(dir, { recursive: true, force: true })
}
