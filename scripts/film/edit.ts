import { spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { shots, trailer } from './shots'

/** Seconds of cross-fade between two shots. */
const FADE = 0.5

interface Clip { id: string; start: number; seconds: number }
interface Options { ffmpeg: string; root: string; fps: number; size: { width: number; height: number }; preview: boolean; music?: string }

const shotOf = (id: string) => shots.find((shot) => shot.id === id)!
/** When the shot's card shows, in seconds from the start of the shot. */
const cardTimes = (id: string) => {
  const shot = shotOf(id)
  return { from: shot.card?.from ?? 0.7, to: shot.card?.to ?? shot.seconds - 0.9 }
}

/**
 * Joins clips of the recorded shots with cross-fades, lays each shot's card over it (fading in
 * and out), fades from and to black, and adds the music or a silent track. One ffmpeg run.
 */
function cut(options: Options, clips: Clip[], file: string) {
  const inputs: string[] = []
  const filters: string[] = []
  const total = clips.reduce((sum, clip) => sum + clip.seconds, 0) - FADE * (clips.length - 1)
  let input = 0
  clips.forEach((clip, i) => {
    inputs.push('-i', join(options.root, 'shots', `${clip.id}.mp4`))
    filters.push(`[${input++}:v]trim=start=${clip.start}:duration=${clip.seconds},setpts=PTS-STARTPTS,fps=${options.fps},format=yuv420p,settb=AVTB[v${i}]`)
    const shot = shotOf(clip.id)
    const times = cardTimes(clip.id)
    const from = Math.max(0, times.from - clip.start), to = Math.min(clip.seconds, times.to - clip.start)
    if (shot.card && to - from > 1.2) {
      inputs.push('-loop', '1', '-framerate', String(options.fps), '-t', String(clip.seconds), '-i', join(options.root, 'cards', `${clip.id}.png`))
      filters.push(`[${input++}:v]scale=${options.size.width}:${options.size.height},format=rgba,`
        + `fade=t=in:st=${from}:d=0.5:alpha=1,fade=t=out:st=${to - 0.5}:d=0.5:alpha=1[k${i}]`,
      `[v${i}][k${i}]overlay=0:0:format=auto,format=yuv420p[s${i}]`)
    } else filters.push(`[v${i}]null[s${i}]`)
  })
  let last = 's0', offset = 0
  for (let i = 1; i < clips.length; i++) {
    offset += clips[i - 1].seconds - FADE
    filters.push(`[${last}][s${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(3)}[x${i}]`)
    last = `x${i}`
  }
  filters.push(`[${last}]fade=t=in:st=0:d=0.8,fade=t=out:st=${(total - 1.2).toFixed(3)}:d=1.2[video]`)
  if (options.music) {
    inputs.push('-stream_loop', '-1', '-i', options.music)
    filters.push(`[${input++}:a]atrim=0:${total.toFixed(3)},asetpts=PTS-STARTPTS,afade=t=in:d=1.5,afade=t=out:st=${(total - 3).toFixed(3)}:d=3,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[audio]`)
  } else {
    filters.push(`anullsrc=r=48000:cl=stereo,atrim=0:${total.toFixed(3)}[audio]`)
  }
  const result = spawnSync(options.ffmpeg, ['-y', '-loglevel', 'error', ...inputs, '-filter_complex', filters.join(';'),
    '-map', '[video]', '-map', '[audio]', '-c:v', 'libx264', '-preset', options.preview ? 'veryfast' : 'slow', '-crf', options.preview ? '23' : '17',
    '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-r', String(options.fps), '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', file], { stdio: 'inherit' })
  if (result.status !== 0) throw new Error(`ffmpeg could not make ${file}`)
  return file
}

const stamp = (seconds: number) => {
  const ms = Math.round(seconds * 1000)
  const pad = (value: number, length = 2) => String(value).padStart(length, '0')
  return `${pad(Math.floor(ms / 3600000))}:${pad(Math.floor(ms / 60000) % 60)}:${pad(Math.floor(ms / 1000) % 60)},${pad(ms % 1000, 3)}`
}

/** Subtitle files (Greek and English) with the captions' times in the full video. */
function subtitles(root: string, base: string) {
  const files: string[] = []
  for (const language of ['el', 'en'] as const) {
    let start = 0, n = 0
    const lines: string[] = []
    for (const shot of shots) {
      if (shot.card) {
        const { from, to } = cardTimes(shot.id)
        lines.push(String(++n), `${stamp(start + from)} --> ${stamp(start + to)}`, shot.card[language], '')
      }
      start += shot.seconds - FADE
    }
    const file = join(root, `${base}.${language}.srt`)
    writeFileSync(file, lines.join('\n'))
    files.push(file)
  }
  return files
}

/** A still picture from the middle of some shots, for presentation slides. */
function stills(options: Options) {
  const files: string[] = []
  for (const id of ['opening', 'timelapse', 'theatre-tour', 'sanctuary-tour', 'agora-tour', 'stadium-tour', 'together']) {
    const file = join(options.root, 'stills', `slide-${id}.png`)
    const at = shotOf(id).seconds * (id === 'timelapse' ? 0.95 : 0.6)
    const result = spawnSync(options.ffmpeg, ['-y', '-loglevel', 'error', '-ss', at.toFixed(2), '-i', join(options.root, 'shots', `${id}.mp4`), '-frames:v', '1', file], { stdio: 'inherit' })
    if (result.status === 0) files.push(file)
  }
  return files
}

export function edit(options: Options) {
  const tag = options.preview ? 'preview' : options.size.width >= 3840 ? '4k' : '1080p'
  const base = `kivopolis-${tag}`
  console.log('• Editing the full video…')
  const full = cut(options, shots.map((shot) => ({ id: shot.id, start: 0, seconds: shot.seconds })), join(options.root, `${base}.mp4`))
  console.log('• Editing the 30 second trailer…')
  const short = cut(options, trailer.map(([id, start, seconds]) => ({ id, start, seconds })), join(options.root, `${base}-trailer.mp4`))
  return [full, short, ...subtitles(options.root, base), ...stills(options)]
}
