import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { buildSync } from 'esbuild'

function play({ cinema, initial, parseRecords, reduce }) {
  const film = { id: 'sample', url: '/films/sample', seconds: 150, title: '测试' }
  const video = document.querySelector('video')
  const sync = cinema(video, send)
  let state = initial(parseRecords({ films: { [film.url]: 70 } }), 0)
  function send(event) {
    state = reduce(state, event, performance.now())
    const screen = state.screen
    if (screen.at === 'film') sync(screen)
    if (screen.at === 'list' || screen.at === 'done' || event.type === 'playing')
      fetch(`/result?at=${screen.at}&time=${video.currentTime}`)
  }
  send({ type: 'catalogue', shelves: { jiamusi: [film] } })
  send({ type: 'key', key: 'ok', held: 0 })
}

const player = buildSync({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import { cinema } from './src/app/film.ts'
      import { initial, reduce } from './src/app/machine.ts'
      import { parseRecords } from './src/app/records.ts'
      (${play})({cinema, initial, reduce, parseRecords})
    `,
  },
  bundle: true,
  write: false,
}).outputFiles[0].text

test('a six-second outage followed by a short copy resumes the saved film in Chromium', {
  timeout: 30000,
}, async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'limber-playback-'))
  let browser, server
  t.after(async () => {
    server?.close()
    server?.closeAllConnections()
    if (browser?.exitCode === null && browser.kill()) await once(browser, 'exit')
    rmSync(dir, { recursive: true, force: true })
  })
  function film(seconds) {
    const file = join(dir, `${seconds}.mp4`)
    execFileSync('ffmpeg', [
      '-loglevel',
      'error',
      '-f',
      'lavfi',
      '-i',
      `color=s=96x54:r=2:d=${seconds}`,
      '-an',
      '-c:v',
      'libx264',
      '-movflags',
      '+faststart',
      file,
    ])
    return readFileSync(file)
  }
  const short = film(5),
    full = film(150)
  let start, shortRetry
  server = createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost')
    if (url.pathname === '/')
      return res.end('<!doctype html><video muted></video><script src="/app.js"></script>')
    if (url.pathname === '/app.js')
      return res.writeHead(200, { 'Content-Type': 'application/javascript' }).end(player)
    if (url.pathname === '/result') server.emit('result', url.searchParams)
    if (url.pathname !== '/films/sample') return res.writeHead(204).end()
    start ??= performance.now()
    if (performance.now() - start < 6000) return res.writeHead(503).end()
    const retry = url.searchParams.get('retry')
    shortRetry ??= retry
    const body = retry === shortRetry ? short : full
    const first = Number(req.headers.range?.match(/bytes=(\d+)-/)?.[1] ?? 0)
    res.writeHead(206, {
      'Content-Type': 'video/mp4',
      'Accept-Ranges': 'bytes',
      'Content-Range': `bytes ${first}-${body.length - 1}/${body.length}`,
      'Content-Length': body.length - first,
    })
    res.end(body.subarray(first))
  })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const result = once(server, 'result', { signal: t.signal })
  browser = spawn(
    'chromium',
    [
      '--headless',
      '--disable-background-networking',
      '--no-first-run',
      `--user-data-dir=${dir}`,
      `http://127.0.0.1:${server.address().port}`,
    ],
    { stdio: 'ignore' },
  )
  const [params] = await Promise.race([
    result,
    once(browser, 'exit').then(([code]) => {
      throw new Error(`Chromium exited before playback (${code})`)
    }),
  ])
  assert.equal(params.get('at'), 'film')
  assert.ok(Number(params.get('time')) >= 70)
})
