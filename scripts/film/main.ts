/**
 * Records the KivoPolis presentation video: `npm run film`.
 *
 * Starts the game's development server, opens the game in a browser with its clock held, plays each
 * shot of shots.ts frame by frame and pipes every frame into ffmpeg; then edits the shots together
 * with titles, Greek and English captions and music (edit.ts). Everything lands in output/film/.
 *
 *   npm run film                       the finished video, 1080p at 60 frames, drawn at double size
 *   npm run film -- --preview          a quick rough cut, 540p at 30 frames
 *   npm run film -- --shots opening,closing   record only these shots again, then edit
 *   npm run film -- --edit-only        edit again from the shots already recorded
 *   npm run film -- --stills           three still pictures per shot instead of video, to check framing
 *   npm run film -- --music track.mp3  lay a music track under the video
 *   npm run film -- --4k               3840 × 2160 instead of 1080p
 *   npm run film -- --headed           show the browser window while recording
 */
import { spawn, spawnSync, type ChildProcess } from 'node:child_process'
import { get } from 'node:http'
import { existsSync, mkdirSync, statSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium, type Browser, type Page } from '@playwright/test'
import { installClock } from './clock'
import { installScene } from './scene'
import { shots, type Shot } from './shots'
import { edit } from './edit'
import type { Card } from './card'

const args = process.argv.slice(2)
const flag = (name: string) => args.includes(`--${name}`)
const option = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined }

const preview = flag('preview')
const size = flag('4k') ? { width: 3840, height: 2160 } : preview ? { width: 960, height: 540 } : { width: 1920, height: 1080 }
/** The game is drawn at this multiple of the video size, then shrunk: sharper edges, less shimmer. */
const supersample = preview || flag('4k') || flag('no-sharp') ? 1 : 2
const fps = Number(option('fps') ?? (preview ? 30 : 60))
const port = Number(option('port') ?? 4190)
const root = resolve('output/film')
const picked = option('shots')?.split(',')
const chosen = picked ? shots.filter((shot) => picked.includes(shot.id)) : shots
const music = option('music')

for (const dir of ['shots', 'cards', 'stills']) mkdirSync(join(root, dir), { recursive: true })
if (picked && chosen.length !== picked.length) fail(`Unknown shot in --shots. The shots are: ${shots.map((shot) => shot.id).join(', ')}`)

function fail(message: string): never {
  console.error(`\n✗ ${message}\n`)
  process.exit(1)
}

/** ffmpeg from this computer, or else a copy installed into node_modules the first time. */
function findFfmpeg() {
  const works = (command: string) => spawnSync(command, ['-version'], { stdio: 'ignore' }).status === 0
  if (works('ffmpeg')) return 'ffmpeg'
  const require = createRequire(import.meta.url)
  const local = () => { try { return require('ffmpeg-static') as string } catch { return null } }
  if (!local()) {
    console.log('• ffmpeg not found: installing a copy into node_modules (one time)…')
    spawnSync('npm', ['install', '--no-save', 'ffmpeg-static@5'], { stdio: 'inherit', shell: process.platform === 'win32' })
  }
  const path = local()
  if (!path || !works(path)) fail('Could not find or install ffmpeg. On a Mac: brew install ffmpeg')
  return path
}

/** True when something answers on the port (plain http, so no proxy settings get in the way). */
const answers = () => new Promise<boolean>((resolve) => {
  get(`http://127.0.0.1:${port}/`, (response) => { response.resume(); resolve(true) }).on('error', () => resolve(false))
})

async function startServer(): Promise<ChildProcess | null> {
  if (await answers()) return null
  const server = spawn(process.execPath, [resolve('node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { stdio: 'ignore' })
  for (let i = 0; i < 120; i++) {
    if (await answers()) return server
    await sleep(500)
  }
  server.kill()
  fail(`The game's development server did not start on port ${port}.`)
}

async function launch(): Promise<Browser> {
  // On a Mac the browser draws with the graphics chip. A computer without one (a cloud machine)
  // draws in software, which is correct but slow.
  const gpu = process.platform === 'darwin' ? ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist']
    : process.platform === 'linux' ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--ignore-gpu-blocklist']
  const options = { headless: !flag('headed'), args: gpu, executablePath: process.env.FILM_CHROMIUM || undefined }
  try {
    return await chromium.launch(options)
  } catch (error) {
    if (!String(error).includes('Executable doesn')) throw error
    console.log('• Installing the browser Playwright uses (one time)…')
    spawnSync('npx', ['playwright', 'install', 'chromium'], { stdio: 'inherit', shell: process.platform === 'win32' })
    return chromium.launch(options)
  }
}

/** Draws every caption and title card as a transparent picture the size of the video. */
async function drawCards(browser: Browser) {
  // The same page size as the game's (the interface is laid out in those pixels), drawn at the video's size.
  const scale = flag('4k') ? 2 : 1
  const page = await browser.newPage({ viewport: { width: size.width / scale, height: size.height / scale }, deviceScaleFactor: scale })
  await page.goto(`http://127.0.0.1:${port}/scripts/film/card.html`)
  await page.waitForFunction(() => Boolean(window.__filmCard))
  for (const shot of shots) {
    if (!shot.card) continue
    await page.evaluate((card) => window.__filmCard(card), { ...shot.card, raised: !shot.clean } as Card)
    await page.screenshot({ path: join(root, 'cards', `${shot.id}.png`), omitBackground: true })
  }
  await page.close()
}

/** A fresh game in its own tab, its buildings standing as the shot asks, its clock held. */
async function openScene(browser: Browser, shot: Shot): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: size.width / (flag('4k') ? 2 : 1), height: size.height / (flag('4k') ? 2 : 1) }, deviceScaleFactor: flag('4k') ? 2 : supersample })
  const page = await context.newPage()
  page.on('pageerror', (error) => console.warn(`  page error: ${error.message}`))
  await page.addInitScript(installClock, 20261204)
  await page.addInitScript(installScene)
  // Headless browsers cannot lock the pointer; the game then falls back to dragging.
  await page.addInitScript(() => { Element.prototype.requestPointerLock = () => Promise.reject(new Error('recording')) })
  await page.goto(`http://127.0.0.1:${port}/`)
  await page.waitForFunction(() => Boolean(window.__polisFilm))
  await page.evaluate(({ dpr, clean, built }) => {
    const api = window.__polisFilm
    api.film.dpr = dpr
    api.game.getState().settingsChange({ quality: 'high', dayCycle: false, sound: false, reducedMotion: false, fov: 70 })
    api.quietProgress()
    api.setBuilt(built ?? api.steps)
    api.game.getState().setMode('creative')
    api.game.getState().start()
    if (clean) document.body.classList.add('film-clean')
  }, { dpr: flag('4k') ? 2 : supersample, clean: Boolean(shot.clean), built: shot.built ? shot.built(await page.evaluate(() => window.__polisFilm.steps)) : null })
  await page.addStyleTag({ content: 'body.film-clean .stage > :not(:has(canvas)), body.film-clean .scene-marker { visibility: hidden !important; }' })
  await page.waitForFunction(() => Boolean(window.__polisView))
  // Let the island settle in real time (water, meshes), then hold the clock and set the scene.
  await sleep(2500)
  await page.evaluate(() => {
    window.__filmClock.hold()
    window.__polisFilm.game.setState({ milestone: null, notice: null, facts: [] })
  })
  await shot.setup(page)
  await page.evaluate(() => window.__filmClock.step(1000 / 60, 3))
  return page
}

async function record(browser: Browser, ffmpeg: string, shot: Shot) {
  const frames = Math.round(shot.seconds * fps)
  const step = (1000 / fps) * (shot.speed ?? 1)
  const page = await openScene(browser, shot)
  const renderer = await page.evaluate(() => {
    const gl = document.querySelector('canvas')?.getContext('webgl2')
    const info = gl?.getExtension('WEBGL_debug_renderer_info')
    return info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : 'unknown'
  })
  console.log(`• ${shot.id}: ${frames} frames (${renderer})`)
  const advance = (t: number) => page.evaluate(([time, ms]) => { window.__shotFrame?.(time); window.__filmClock.step(ms) }, [t, step] as const)

  if (flag('stills')) {
    let at = 0
    for (const [i, name] of [[0, 'start'], [Math.floor(frames / 2), 'middle'], [frames - 1, 'end']] as const) {
      while (at <= i) await advance(at++ / fps)
      await page.screenshot({ path: join(root, 'stills', `${shot.id}-${name}.jpg`), type: 'jpeg', quality: 88 })
    }
    await page.context().close()
    return
  }

  const out = join(root, 'shots', `${shot.id}.mp4`)
  const encoder = spawn(ffmpeg, ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
    '-vf', `scale=${size.width}:${size.height}:flags=lanczos,format=yuv420p`,
    '-c:v', 'libx264', '-preset', preview ? 'veryfast' : 'slow', '-crf', preview ? '20' : '12', '-r', String(fps), out], { stdio: ['pipe', 'inherit', 'inherit'] })
  const done = new Promise<number>((resolve) => encoder.on('close', resolve))
  const started = Date.now()
  for (let i = 0; i < frames; i++) {
    await advance(i / fps)
    const picture = await page.screenshot({ type: 'png' })
    if (!encoder.stdin!.write(picture)) await new Promise((resolve) => encoder.stdin!.once('drain', resolve))
    if ((i + 1) % (fps * 2) === 0 || i + 1 === frames) {
      const each = (Date.now() - started) / (i + 1)
      process.stdout.write(`\r  ${i + 1}/${frames} frames, ${(each / 1000).toFixed(2)} s each, about ${Math.ceil(each * (frames - i - 1) / 60000)} min left   `)
    }
  }
  encoder.stdin!.end()
  if (await done !== 0) fail(`ffmpeg could not encode ${shot.id}.`)
  process.stdout.write('\n')
  await page.context().close()
}

async function main() {
  const began = Date.now()
  const ffmpeg = findFfmpeg()
  const server = await startServer()
  const stop = () => { server?.kill() }
  process.on('exit', stop)
  process.on('SIGINT', () => { stop(); process.exit(130) })
  const browser = await launch()
  try {
    console.log(`KivoPolis film: ${size.width}×${size.height}, ${fps} frames a second${supersample > 1 ? ', drawn at double size' : ''}`)
    await drawCards(browser)
    if (!flag('edit-only')) for (const shot of chosen) await record(browser, ffmpeg, shot)
  } finally {
    await browser.close()
    stop()
  }
  if (flag('stills')) {
    console.log(`\nStills in ${join(root, 'stills')}`)
    return
  }
  const missing = shots.filter((shot) => !existsSync(join(root, 'shots', `${shot.id}.mp4`)))
  if (missing.length) fail(`These shots are not recorded yet: ${missing.map((shot) => shot.id).join(', ')}. Run without --shots or --edit-only.`)
  if (music && !existsSync(music)) fail(`Music file not found: ${music}`)
  const outputs = edit({ ffmpeg, root, fps, size, preview, music })
  console.log(`\nDone in ${Math.round((Date.now() - began) / 60000)} min:`)
  for (const file of outputs) console.log(`  ${file}  (${(statSync(file).size / 1e6).toFixed(1)} MB)`)
}

main().catch((error) => fail(error instanceof Error ? error.stack ?? error.message : String(error)))
