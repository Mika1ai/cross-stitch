import { describe, expect, it } from 'vitest'
import { BASE_CELL, ROUTE_LABEL_MIN_CELLS } from './constants'
import {
  buildNavRouteFromDone,
  buildRouteBetween,
  cellCenter,
  findFirstUndoneByCode,
  routeLabelHeight,
} from './routes'

describe('buildRouteBetween', () => {
  it('returns null for the same cell', () => {
    expect(buildRouteBetween({ x: 1, y: 1 }, { x: 1, y: 1 })).toBeNull()
  })

  it('builds vertical then horizontal L-path', () => {
    const route = buildRouteBetween({ x: 0, y: 0 }, { x: 3, y: 2 })
    expect(route).toMatchObject({
      from: { x: 0, y: 0 },
      to: { x: 3, y: 2 },
      corner: { x: 0, y: 2 },
    })
    expect(route!.segments).toEqual([
      {
        axis: 'vertical',
        dir: 'down',
        count: 2,
        from: { x: 0, y: 0 },
        to: { x: 0, y: 2 },
      },
      {
        axis: 'horizontal',
        dir: 'right',
        count: 3,
        from: { x: 0, y: 2 },
        to: { x: 3, y: 2 },
      },
    ])
  })

  it('omits zero-length axis on adjacent cells', () => {
    const vertical = buildRouteBetween({ x: 2, y: 2 }, { x: 2, y: 5 })
    expect(vertical!.segments).toHaveLength(1)
    expect(vertical!.segments[0]).toMatchObject({
      axis: 'vertical',
      dir: 'down',
      count: 3,
    })

    const horizontal = buildRouteBetween({ x: 5, y: 1 }, { x: 2, y: 1 })
    expect(horizontal!.segments).toHaveLength(1)
    expect(horizontal!.segments[0]).toMatchObject({
      axis: 'horizontal',
      dir: 'left',
      count: 3,
    })
  })
})

describe('routeLabelHeight', () => {
  it('falls back to min when view is missing', () => {
    const route = buildRouteBetween({ x: 0, y: 0 }, { x: 10, y: 0 })!
    expect(routeLabelHeight(route, 0, 400, 2)).toBe(
      BASE_CELL * ROUTE_LABEL_MIN_CELLS,
    )
  })

  it('clamps to shortest segment and min cell size', () => {
    const short = buildRouteBetween({ x: 0, y: 0 }, { x: 1, y: 0 })!
    const a = cellCenter(0, 0)
    const b = cellCenter(1, 0)
    const segmentLen = Math.hypot(b.x - a.x, b.y - a.y)

    // Huge target → capped by shortest segment
    expect(routeLabelHeight(short, 2000, 2000, 0.1)).toBe(segmentLen)

    // Tiny target → floored at min
    expect(routeLabelHeight(short, 100, 100, 50)).toBe(
      BASE_CELL * ROUTE_LABEL_MIN_CELLS,
    )
  })

  it('uses 10% of the short viewport side as target when in range', () => {
    const long = buildRouteBetween({ x: 0, y: 0 }, { x: 40, y: 0 })!
    const scale = 2
    const view = 400
    const target = (view * 0.1) / scale
    expect(routeLabelHeight(long, view, 800, scale)).toBeCloseTo(target)
  })
})

describe('findFirstUndoneByCode', () => {
  const palette = [{ code: '310' }, { code: '321' }]
  // cells: 310, 321, 310, 310
  const cells = [0, 1, 0, 0]

  it('returns the first row-major unfinished cell of the code', () => {
    expect(findFirstUndoneByCode(cells, palette, '310', new Set([0]))).toBe(2)
  })

  it('returns null when every cell of the code is done', () => {
    expect(
      findFirstUndoneByCode(cells, palette, '310', new Set([0, 2, 3])),
    ).toBeNull()
  })
})

describe('buildNavRouteFromDone', () => {
  it('picks nearest undone cell of the same color', () => {
    const coords = [
      { x: 0, y: 0 },
      { x: 2, y: 0 },
      { x: 5, y: 0 },
      { x: 1, y: 3 },
    ]
    const colors = ['red', 'red', 'blue', 'red']
    const indicesByColor = new Map<string, number[]>([
      ['red', [0, 1, 3]],
      ['blue', [2]],
    ])
    const route = buildNavRouteFromDone(
      0,
      coords.length,
      new Set([0]),
      indicesByColor,
      (i) => coords[i]!,
      (i) => colors[i]!,
    )
    expect(route?.to).toEqual({ x: 2, y: 0 })
  })
})
