/**
 * The camera hook for recording the presentation video (scripts/film). In a normal game `film.shot`
 * and `film.dpr` stay null and change nothing; the recording script sets them through
 * `window.__polisFilm` (filmApi.ts), which only development builds have.
 */
type Vec = [number, number, number]

export const film: {
  /** When set, the camera stands at `eye` and looks at `look`, whatever the game mode. */
  shot: { eye: Vec; look: Vec; fov?: number } | null
  /** When set, the canvas renders at this pixel ratio (2 draws a sharper, supersampled picture). */
  dpr: number | null
} = { shot: null, dpr: null }
