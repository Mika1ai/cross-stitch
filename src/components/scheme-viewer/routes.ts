import {
  BASE_CELL,
  ROUTE_LABEL_MIN_CELLS,
  ROUTE_LABEL_VIEW_RATIO,
} from './constants'
import type { NavRoute, NavSegment } from './types'

export function cellCenter(x: number, y: number) {
  return {
    x: x * BASE_CELL + BASE_CELL / 2,
    y: y * BASE_CELL + BASE_CELL / 2,
  }
}

/**
 * Route badge height (scheme coords): ROUTE_LABEL_VIEW_RATIO of the short viewport side,
 * capped by the shortest segment and floored at ROUTE_LABEL_MIN_CELLS.
 */
export function routeLabelHeight(
  route: NavRoute,
  viewW: number,
  viewH: number,
  scale: number,
) {
  const min = BASE_CELL * ROUTE_LABEL_MIN_CELLS
  if (!viewW || !viewH || scale <= 0) return min
  const target = (Math.min(viewW, viewH) * ROUTE_LABEL_VIEW_RATIO) / scale
  let shortest = Infinity
  for (const segment of route.segments) {
    const a = cellCenter(segment.from.x, segment.from.y)
    const b = cellCenter(segment.to.x, segment.to.y)
    const length = Math.hypot(b.x - a.x, b.y - a.y)
    if (length > 0) shortest = Math.min(shortest, length)
  }
  if (!Number.isFinite(shortest)) return min
  return Math.max(min, Math.min(target, shortest))
}

export function buildRouteBetween(
  from: { x: number; y: number },
  to: { x: number; y: number },
): NavRoute | null {
  if (from.x === to.x && from.y === to.y) return null

  // L-path: vertical first, then horizontal
  const corner = { x: from.x, y: to.y }
  const segments: NavSegment[] = []

  const dy = to.y - from.y
  if (dy !== 0) {
    segments.push({
      axis: 'vertical',
      dir: dy > 0 ? 'down' : 'up',
      count: Math.abs(dy),
      from: { x: from.x, y: from.y },
      to: { x: corner.x, y: corner.y },
    })
  }

  const dx = to.x - from.x
  if (dx !== 0) {
    segments.push({
      axis: 'horizontal',
      dir: dx > 0 ? 'right' : 'left',
      count: Math.abs(dx),
      from: { x: corner.x, y: corner.y },
      to: { x: to.x, y: to.y },
    })
  }

  return {
    from: { x: from.x, y: from.y },
    to: { x: to.x, y: to.y },
    corner,
    segments,
  }
}

/**
 * First unfinished cell of `code` in row-major order, or null if none.
 */
export function findFirstUndoneByCode(
  cells: number[],
  palette: ReadonlyArray<{ code: string }>,
  code: string,
  done: Set<number>,
): number | null {
  for (let i = 0; i < cells.length; i++) {
    if (done.has(i)) continue
    if (palette[cells[i]!]?.code === code) return i
  }
  return null
}

export function buildNavRouteFromDone(
  fromIndex: number,
  cellsLength: number,
  done: Set<number>,
  indicesByColor: Map<string, number[]>,
  coordsAt: (index: number) => { x: number; y: number },
  colorAt: (index: number) => string,
): NavRoute | null {
  if (fromIndex < 0 || fromIndex >= cellsLength) return null
  const from = coordsAt(fromIndex)
  const fromColor = colorAt(fromIndex).toLowerCase()

  const candidates = indicesByColor.get(fromColor) ?? []
  let bestIndex = -1
  let bestDist = Number.POSITIVE_INFINITY

  for (const index of candidates) {
    if (index === fromIndex || done.has(index)) continue
    const to = coordsAt(index)
    const dist = Math.abs(to.x - from.x) + Math.abs(to.y - from.y)
    if (dist > 0 && dist < bestDist) {
      bestDist = dist
      bestIndex = index
    }
  }

  if (bestIndex < 0) return null
  return buildRouteBetween(from, coordsAt(bestIndex))
}
