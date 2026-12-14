import type { Page } from '@playwright/test'
import { buildings, copy } from '../../src/game/el'
import type { Card } from './card'

/**
 * The shot list of the presentation video, in order. Each shot starts from a fresh game in its own
 * browser tab, with the buildings it lists standing, and the game's clock held: `setup` places the
 * scene, then `__shotFrame(t)` runs in the page before every frame, `t` seconds into the shot.
 *
 * Coordinates are world units (one block is half a unit). The theatre stands at the centre of the
 * island, its seats rising to the north (−z); see src/game/regions.ts for the other buildings.
 */
export interface Shot {
  id: string
  /** Length in the finished video, in seconds. */
  seconds: number
  /** Game seconds per video second: above 1 plays a long tour a little faster. */
  speed?: number
  /** Hide the game's interface (the tours and aerial views). */
  clean?: boolean
  /** Steps standing when the shot starts; all of them when left out. */
  built?: (steps: readonly string[]) => string[]
  /** The caption or title card laid over the shot, shown from `from` to `to` seconds. */
  card?: Card & { from?: number; to?: number }
  setup: (page: Page) => Promise<void>
}

const theatreSteps = ['orchestra', 'analemmata', 'seats', 'diazoma', 'koilon', 'stairs', 'skene', 'finish']
const without = (...removed: string[]) => (steps: readonly string[]) => steps.filter((step) => !removed.includes(step))

/** Starts one of the game's own finishing tours. */
const tour = (id: 'theatre' | 'sanctuary' | 'agora' | 'stadium') => (page: Page) => page.evaluate((tourId) => {
  window.__polisFilm.game.setState({ mode: 'tour', tour: tourId, panel: null, milestone: null })
}, id)

export const shots: Shot[] = [
  {
    id: 'opening',
    seconds: 8,
    clean: true,
    card: { kind: 'title', el: copy.title.join(' '), en: 'Build the past, block by block.', from: 0.9, to: 7.3 },
    setup: (page) => page.evaluate(() => {
      const { lib, film } = window.__filmScene()
      const eye = lib.path([[40, 22, 60], [32, 18, 47], [25, 15, 36], [18, 12, 27]])
      const look = lib.path([[-6, 0, 4], [-4, 0.5, 2], [-1.5, 0.8, 0], [0, 1, -2]])
      window.__shotFrame = (t) => {
        const u = lib.ease(t / 8)
        film.shot = { eye: eye(u), look: look(u), fov: 46 }
      }
    }),
  },
  {
    id: 'arrival',
    seconds: 10,
    card: { kind: 'caption', el: 'Ένα νησί της αρχαίας Ελλάδας', en: 'An island of ancient Greece' },
    setup: (page) => page.evaluate(() => {
      const { lib, walkTo } = window.__filmScene()
      // Up the landing path towards the theatre's workshop, turning a little towards the theatre.
      window.__shotFrame = (t) => {
        const u = lib.ease(t / 10, 0.15)
        walkTo(6.6, 21.5 - 12.2 * u, 0.05 + 0.4 * lib.ease(t / 10), -0.06)
      }
    }),
  },
  {
    id: 'workshop',
    seconds: 6,
    card: { kind: 'caption', el: 'Μάζεψε υλικά, φτιάξε εργαλεία', en: 'Gather materials, craft tools' },
    setup: (page) => page.evaluate(() => {
      const { walkTo, api } = window.__filmScene()
      walkTo(6.6, 9.4, 0.42, -0.1)
      const stack = (item: string, count = 1) => ({ item, count })
      const slots = Array(36).fill(null)
      ;[stack('woodAxe'), stack('stonePickaxe'), stack('ashlar', 48), stack('marble', 40), stack('oliveLog', 12), stack('terracotta', 24), stack('limestone', 31), stack('gravel', 20), stack('wool', 6),
        stack('planks', 30), stack('stick', 12), stack('clayLump', 18), stack('olive', 9), stack('bread', 4), stack('lamp', 3)].forEach((item, i) => { slots[i] = item })
      api.inventory.setState({ slots })
      api.game.getState().openContainer('workshop')
      // A wooden pickaxe, laid into the workshop's grid piece by piece: planks across the top, two sticks below.
      const recipe: [number, string][] = [[0, 'planks'], [1, 'planks'], [2, 'planks'], [4, 'stick'], [7, 'stick']]
      let laid = 0
      window.__shotFrame = (t) => {
        const due = Math.min(recipe.length, Math.floor((t - 0.8) / 0.55))
        while (laid < due) {
          const [index, item] = recipe[laid++]
          const craft = [...api.inventory.getState().craft]
          craft[index] = { item, count: 1 }
          api.inventory.setState({ craft })
        }
      }
    }),
  },
  {
    id: 'building',
    seconds: 14,
    built: (steps) => steps.filter((step) => !theatreSteps.includes(step) || step === 'orchestra' || step === 'analemmata'),
    card: { kind: 'caption', el: 'Χτίσε κύβο κύβο, με το σχέδιο για οδηγό', en: 'Build block by block, with the plan as your guide' },
    setup: (page) => page.evaluate(() => {
      const { api, walkTo, centre } = window.__filmScene()
      const cells = [...api.cellsOfStep('seats')]
      const [cx, , cz] = centre([...api.cellsOfStep('orchestra')])
      // The front row first, from one end of the curve to the other, as a builder would go.
      cells.sort((a, b) => a.y - b.y || Math.atan2(api.wx(a.x) - cx, cz - api.wz(a.z)) - Math.atan2(api.wx(b.x) - cx, cz - api.wz(b.z)))
      walkTo(cx + 0.2, cz + 1.2, 0.02, -0.04)
      let laid = 0
      window.__shotFrame = (t) => {
        const due = Math.min(cells.length, Math.floor((t - 1.2) / 11 * cells.length))
        while (laid < due) api.buildCell(cells[laid++])
      }
    }),
  },
  {
    id: 'timelapse',
    seconds: 15,
    clean: true,
    built: without(...theatreSteps),
    card: { kind: 'caption', el: 'Το θέατρο υψώνεται, βήμα βήμα', en: 'The theatre rises, step by step' },
    setup: (page) => page.evaluate((steps) => {
      const { api, lib, film } = window.__filmScene()
      const cells = steps.flatMap((step) => [...api.cellsOfStep(step)])
      let laid = 0
      window.__shotFrame = (t) => {
        const due = Math.min(cells.length, Math.floor((t - 0.6) / 11.6 * cells.length))
        while (laid < due) api.buildCell(cells[laid++])
        const u = lib.ease(t / 15, 0.05), angle = 0.95 - 1.35 * u
        film.shot = { eye: [Math.sin(angle) * 23, 19 - 4 * u, -1.2 + Math.cos(angle) * 23], look: [0, 0.4, -1.6], fov: 42 }
      }
    }, theatreSteps),
  },
  {
    id: 'theatre-tour',
    seconds: 12.5,
    clean: true,
    card: { kind: 'caption', el: buildings.theatre.title, en: 'The theatre' },
    setup: tour('theatre'),
  },
  {
    id: 'sanctuary-tour',
    seconds: 16,
    speed: 1.5,
    clean: true,
    card: { kind: 'caption', el: buildings.sanctuary.title, en: 'The sanctuary of Dionysus' },
    setup: tour('sanctuary'),
  },
  {
    id: 'agora-tour',
    seconds: 16,
    speed: 1.25,
    clean: true,
    card: { kind: 'caption', el: `${buildings.agora.title}: η στοά και η κρήνη`, en: 'The agora: the stoa and the fountain house' },
    setup: tour('agora'),
  },
  {
    id: 'stadium-tour',
    seconds: 11.5,
    clean: true,
    card: { kind: 'caption', el: buildings.stadium.title, en: 'The stadium' },
    setup: tour('stadium'),
  },
  {
    id: 'together',
    seconds: 10,
    clean: true,
    built: without('skene', 'finish'),
    card: { kind: 'caption', el: 'Χτίστε μαζί, έως πέντε παίκτες', en: 'Build together, up to five players' },
    setup: (page) => page.evaluate(() => {
      const { api, lib, film, centre } = window.__filmScene()
      const cells = [...api.cellsOfStep('skene')].sort((a, b) => a.y - b.y || a.x - b.x)
      const [cx, cy, cz] = centre(cells)
      const ground = api.world().surface(cx, cz - 2.5)
      // Three players of a shared room, drawn the way the game draws the others in a room.
      const players = [
        { id: 'a', name: 'Ελένη', color: 0, x: -2.6, z: -2.4, sway: 0.9 },
        { id: 'b', name: 'Νίκος', color: 1, x: 0.4, z: -2.9, sway: 1.3 },
        { id: 'c', name: 'Μαρία', color: 2, x: 2.9, z: -2.2, sway: 0.7 },
      ]
      api.room.setState({ players: players.map(({ id, name, color }) => ({ id, name, color, host: id === 'a' })) })
      let laid = 0, said = false
      window.__shotFrame = (t) => {
        const due = Math.min(cells.length, Math.floor((t - 0.8) / 8 * cells.length))
        while (laid < due) api.buildCell(cells[laid++])
        for (const player of players) {
          const x = cx + player.x + Math.sin(t * 0.8 + player.sway * 3) * player.sway
          const z = cz + player.z
          api.others.set(player.id, { id: player.id, p: [x, ground, z], yaw: Math.atan2(cx - x, cz - z), item: 'ashlar', at: performance.now() })
        }
        if (!said && t > 8.6) { said = true; window.__filmBubble('b', 7) }
        const u = lib.ease(t / 10, 0.05), angle = 0.55 - 0.35 * u
        // From the seats, looking down over the players to the stage building going up.
        film.shot = { eye: [cx + Math.sin(angle) * 9.5, cy + 4.6 - u, cz - Math.cos(angle) * 9.5], look: [cx, cy + 0.4, cz - 1], fov: 44 }
      }
    }),
  },
  {
    id: 'closing',
    seconds: 11,
    clean: true,
    card: { kind: 'closing', el: 'Παίζεται στον browser, χωρίς εγκατάσταση', en: 'Plays in the browser, no installation', link: 'game.kivopolis.com', from: 5.6, to: 11 },
    setup: (page) => page.evaluate(() => {
      const { api, lib, film } = window.__filmScene()
      const eye = lib.path([[9, 11, 25], [13, 18, 36], [17, 25, 46], [20, 30, 53]])
      const look = lib.path([[0, 1, -1], [-4, 0.5, 2], [-9, 0, 5], [-12, 0, 6]])
      api.game.setState({ panel: 'finale' })
      window.__shotFrame = (t) => {
        if (t > 5 && api.game.getState().panel) api.game.setState({ panel: null })
        const u = lib.ease(t / 11)
        film.shot = { eye: eye(u), look: look(u), fov: 46 }
      }
    }),
  },
]

/** The 30 second trailer: the strongest moments of the same shots, as [shot, start, seconds]. */
export const trailer: [string, number, number][] = [
  ['opening', 0.5, 5],
  ['building', 3, 4],
  ['timelapse', 7, 5],
  ['sanctuary-tour', 4, 4.5],
  ['agora-tour', 6, 4],
  ['stadium-tour', 2.5, 4],
  ['closing', 5.5, 5.5],
]
