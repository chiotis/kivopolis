# The presentation video

`npm run film` records a gameplay video of KivoPolis for presentations, on its own, from the game
itself. It takes one command and leaves the finished files in `output/film/`.

## Making the video

```sh
npm install          # once, if you have not already
npm run film         # the finished video (1080p, 60 frames a second)
```

The full video is about 7,700 frames. On a MacBook Air with an M3 chip a test shot took 0.87 seconds a frame
(slower in wide aerial views), so plan on about two hours; `--no-sharp` is quicker. Keep the Mac awake
and on power until it ends. The first run also installs the browser it uses and, if your Mac has no
ffmpeg, a copy of ffmpeg into `node_modules`.

When it ends, `output/film/` holds:

| File | What it is |
| --- | --- |
| `kivopolis-1080p.mp4` | The full video, about 2 minutes, with titles and Greek and English captions |
| `kivopolis-1080p-trailer.mp4` | A 30 second trailer cut from the same shots |
| `kivopolis-1080p.el.srt`, `.en.srt` | The captions as subtitle files, in Greek and in English |
| `stills/slide-*.png` | Still pictures from the shots, for slides |
| `shots/*.mp4` | Each shot on its own, without captions |

## Options

| Command | What it does |
| --- | --- |
| `npm run film -- --preview` | A quick rough cut at 960 × 540, 30 frames a second |
| `npm run film -- --music track.mp3` | Lays a music track under the video (it fades in and out) |
| `npm run film -- --shots opening,closing` | Records only these shots again, then edits |
| `npm run film -- --edit-only` | Edits again from the shots already recorded (after a caption change, or with new music) |
| `npm run film -- --stills` | Three still pictures per shot instead of video, to check the framing quickly |
| `npm run film -- --4k` | 3840 × 2160 instead of 1080p (about four times longer) |
| `npm run film -- --no-sharp` | Draws the game at the video's own size: twice as fast, a little less sharp |
| `npm run film -- --headed` | Shows the browser window while it records |

## How it works

- **Held clock.** The game runs in a browser whose clock only moves when the script says so: each
  step moves the game exactly one video frame forward (`clock.ts`). However slow the computer, the
  video is perfectly smooth, and every run films the same scenes (randomness is seeded too).
- **The shots** are in `shots.ts`, in order: the opening flight, the walk to the theatre, the
  workshop, building the seats by hand, a time-lapse of the theatre, the four buildings' own tours
  (from `src/world/tours.ts` and `src/world/camera.tsx`), building together, and the closing flight.
  Each starts a fresh game in its own tab with the buildings it needs already standing.
- **Frames** are captured as pictures and piped straight into ffmpeg, so no folder of images builds up.
  The game is drawn at double the video size and shrunk, which removes most of the shimmer on leaves.
- **The edit** (`edit.ts`) joins the shots with short cross-fades, lays the captions and title cards
  over them (drawn as a web page with the game's own fonts and logo, `card.ts`) and adds the music.
- **Game hooks.** The game itself only gains a development-only hook (`src/world/film.ts`, reachable
  as `window.__polisFilm` in development builds) to place the camera and set up a scene. Production
  builds are unchanged.

The "building together" shot stages three players of a shared room: their figures, names and
speech bubble are drawn by the game's own room code, but placed by the script rather than by three
real players.
