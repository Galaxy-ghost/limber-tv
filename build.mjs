import { createHash } from 'node:crypto'
import { cpSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { basename, join, relative, sep } from 'node:path'
import { gzipSync } from 'node:zlib'
import { build, context } from 'esbuild'

const dev = process.argv.includes('--serve')
const options = { bundle: true, target: 'chrome53', minify: !dev, logLevel: 'info' }
const app = {
  ...options,
  entryPoints: ['src/main.ts'],
  outdir: 'dist',
  entryNames: '[name]-[hash]',
  metafile: true,
  // esbuild lowers object spread with trailing fields to this Chrome 54 API.
  banner: {
    js: `if (!Object.getOwnPropertyDescriptors) Object.getOwnPropertyDescriptors = function(obj) {
      var result = Object.create(null)
      Reflect.ownKeys(obj).forEach(function(key) { result[key] = Object.getOwnPropertyDescriptor(obj, key) })
      return result
    };`,
  },
  footer: {
    js: dev
      ? ''
      : "if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(function(){});",
  },
}

function shell(result) {
  if (result.errors.length) return
  cpSync('public', 'dist', { recursive: true })
  const outputs = Object.keys(result.metafile.outputs).map((file) => `/${basename(file)}`)
  const js = outputs.find((file) => file.endsWith('.js'))
  const css = outputs.find((file) => file.endsWith('.css'))
  const styles = css ? `<link rel="stylesheet" href="${css}" />` : ''
  const html = readFileSync('index.html', 'utf8')
  writeFileSync(
    'dist/index.html',
    html.replace('<!-- assets -->', `${styles}<script defer src="${js}"></script>`),
  )
}

async function release() {
  shell(await build(app))
  const files = {}
  for (const path of readdirSync('dist', { recursive: true, withFileTypes: true })) {
    if (!path.isFile()) continue
    const file = join(path.parentPath, path.name)
    const url = `/${relative('dist', file).split(sep).map(encodeURIComponent).join('/')}`
    files[url] = `sha256-${createHash('sha256').update(readFileSync(file)).digest('base64')}`
  }
  const worker = await build({
    ...options,
    entryPoints: ['src/sw.ts'],
    write: false,
    define: { files: JSON.stringify(files), version: '"__VERSION__"' },
  })
  const script = worker.outputFiles[0].text
  const version = createHash('sha256').update(script).digest('hex')
  writeFileSync('dist/sw.js', script.replace('__VERSION__', version))

  rmSync('server/web', { recursive: true, force: true })
  cpSync('dist', 'server/web', { recursive: true })
  for (const name of readdirSync('server/web', { recursive: true })) {
    if (!/\.(js|css|html|json|webmanifest|svg|txt|xml)$/.test(name)) continue
    const file = `server/web/${name}`
    writeFileSync(`${file}.gz`, gzipSync(readFileSync(file), { level: 9 }))
  }
}

rmSync('dist', { recursive: true, force: true })
if (dev) {
  const ctx = await context({
    ...app,
    plugins: [
      {
        name: 'shell',
        setup(plugin) {
          plugin.onLoad({ filter: /[/\\]src[/\\]main\.ts$/ }, ({ path }) => ({
            contents: readFileSync(path, 'utf8'),
            loader: 'ts',
            watchFiles: [
              'index.html',
              ...readdirSync('public', { recursive: true }).map((file) => join('public', file)),
            ],
            watchDirs: ['public'],
          }))
          plugin.onEnd(shell)
        },
      },
    ],
  })
  await ctx.watch()
  await ctx.serve({ servedir: 'dist', host: '0.0.0.0', port: Number(process.env.PORT || 8000) })
} else {
  await release()
}
