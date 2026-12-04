/**
 * Runs in the page before the game loads. It replaces the browser's frame clock so the recording
 * decides when time moves: once held, nothing animates until `__filmClock.step()` moves the game
 * forward by exactly one video frame. However slow the computer, every frame is the same.
 * Also makes the game's randomness repeatable (animals, drops), so each run films the same scenes.
 */
export function installClock(seed: number) {
  const realNow = performance.now.bind(performance)
  const realDateNow = Date.now.bind(Date)
  const realRaf = window.requestAnimationFrame.bind(window)
  const realCancel = window.cancelAnimationFrame.bind(window)
  let held = false
  let now = 0
  let dateOffset = 0
  let queue = new Map<number, FrameRequestCallback>()
  let next = 1_000_000

  performance.now = () => (held ? now : realNow())
  Date.now = () => (held ? Math.round(now + dateOffset) : realDateNow())
  window.requestAnimationFrame = (callback) => {
    if (!held) return realRaf(callback)
    const id = next++
    queue.set(id, callback)
    return id
  }
  window.cancelAnimationFrame = (id) => {
    if (!queue.delete(id)) realCancel(id)
  }

  // A small, seeded random generator (mulberry32) in place of Math.random.
  let state = seed >>> 0
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }

  Object.assign(window, {
    __filmClock: {
      hold() {
        if (held) return
        now = realNow()
        dateOffset = realDateNow() - now
        held = true
      },
      /** Moves time on by `ms` and runs the frame callbacks waiting for it, `frames` times. */
      step(ms: number, frames = 1) {
        for (let i = 0; i < frames; i++) {
          now += ms
          const due = queue
          queue = new Map()
          for (const callback of due.values()) callback(now)
        }
      },
      release() {
        if (!held) return
        held = false
        const due = queue
        queue = new Map()
        for (const callback of due.values()) realRaf(callback)
      },
      get held() { return held },
    },
  })
}
