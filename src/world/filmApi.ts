/**
 * What the recording script of the presentation video (scripts/film) reaches in the page, as
 * `window.__polisFilm`: development builds only (see App.tsx). It sets up each scene: which
 * buildings stand, the camera (film.ts), the player, and the figures of a shared room.
 */
import { S, getWorld, wx, wy, wz } from '../voxel/world'
import { Block } from '../voxel/blocks'
import { cellsOfStep, plans } from '../game/plans'
import { objectives } from '../game/theatre'
import { useGame, useShared } from '../game/store'
import { useInventory } from '../game/inventory'
import { bubbles, others, useRoom } from '../net/roomState'
import { playerState } from './player'
import { film } from './film'

/** Every step of the island in build order: the theatre's missions, then each later building's steps. */
export const filmSteps: string[] = [
  ...objectives.map(({ id }) => id).filter((id) => id !== 'discover'),
  ...plans.flatMap((plan) => plan.steps.map(({ id }) => id)),
]

/** What stood in each plan cell before the recording first built there, so a step can be taken down again. */
const before = new Map<string, number>()
const key = (x: number, y: number, z: number) => `${x},${y},${z}`

/** Builds the given steps' blocks (in order, as listed) and takes down every other step. */
function setBuilt(steps: readonly string[]) {
  const world = getWorld()
  const wanted = new Set(steps)
  for (const step of filmSteps) {
    if (wanted.has(step)) continue
    for (const cell of cellsOfStep(step)) {
      const original = before.get(key(cell.x, cell.y, cell.z))
      if (original !== undefined) world.set(cell.x, cell.y, cell.z, original)
    }
  }
  for (const step of steps) for (const cell of cellsOfStep(step)) buildCell(cell)
}

/** Lays one plan cell with the block its plan shows. */
function buildCell(cell: { x: number; y: number; z: number; accept: readonly number[] }) {
  const world = getWorld()
  const id = world.get(cell.x, cell.y, cell.z)
  const k = key(cell.x, cell.y, cell.z)
  if (!before.has(k)) before.set(k, cell.accept.includes(id) ? Block.air : id)
  if (!cell.accept.includes(id)) world.set(cell.x, cell.y, cell.z, cell.accept[0])
}

/** Marks every building found, finished and celebrated, so building blocks brings no windows or tours. */
function quietProgress() {
  const missions = objectives.map(({ id }) => id)
  useShared.setState({
    started: true, discovered: true, completed: true, celebrated: missions,
    buildings: Object.fromEntries(plans.map((plan) => [plan.id, { discovered: true, completed: true, celebrated: plan.steps.map(({ id }) => id) }])),
  })
}

export const filmApi = {
  film, steps: filmSteps, setBuilt, buildCell, quietProgress, cellsOfStep,
  wx, wy, wz, S, game: useGame, shared: useShared, inventory: useInventory, room: useRoom, others, bubbles, player: playerState, world: getWorld,
}
