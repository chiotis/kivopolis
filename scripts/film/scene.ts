/**
 * Runs in the page before the game loads, next to the held clock: small helpers the shots use to
 * place the camera and the player (see shots.ts). Kept self-contained, as the browser runs it as is.
 */
export function installScene() {
  type Vec = [number, number, number]
  const clamp = (x: number) => Math.min(1, Math.max(0, x))
  const lib = {
    /** 0 → 1 over the shot; `amount` 1 starts and lands gently, 0 runs at an even pace. */
    ease(x: number, amount = 1) {
      const t = clamp(x)
      return t + (t * t * (3 - 2 * t) - t) * amount
    },
    /** A smooth curve through the points (Catmull–Rom), read from 0 to 1. */
    path(points: Vec[]) {
      return (u: number): Vec => {
        const segments = points.length - 1
        const f = clamp(u) * segments
        const i = Math.min(segments - 1, Math.floor(f)), t = f - i
        const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(points.length - 1, i + 2)]
        return [0, 1, 2].map((k) => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
          + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t)) as Vec
      }
    },
  }
  const w = window as any
  w.__filmScene = () => {
    const api = w.__polisFilm
    return {
      api, lib, film: api.film,
      /** Puts the player on the ground at x, z, looking along yaw (0 is north) and pitch. */
      walkTo(x: number, z: number, yaw: number, pitch: number) {
        const body = api.player.body
        Object.assign(body.position, { x, y: api.world().surface(x, z) + 0.01, z })
        Object.assign(body.velocity, { x: 0, y: 0, z: 0 })
        w.__polisView.walkYaw = yaw
        w.__polisView.walkPitch = pitch
      },
      /** The middle of a set of plan cells, in world units. */
      centre(cells: { x: number; y: number; z: number }[]): Vec {
        const sum = [0, 0, 0]
        for (const cell of cells) { sum[0] += api.wx(cell.x); sum[1] += api.wy(cell.y); sum[2] += api.wz(cell.z) }
        return sum.map((value) => value / cells.length + api.S / 2) as Vec
      },
    }
  }
  w.__filmBubble = (id: string, phrase: number) => w.__polisFilm.bubbles.set(id, { phrase, at: performance.now() })
}
