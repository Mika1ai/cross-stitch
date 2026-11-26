import { describe, expect, it } from 'vitest'
import {
  BASE_CELL,
  DETAIL_CELLS_IN_VIEW,
  DONE_MARKS_CELLS_IN_VIEW,
  MAX_ZOOM_CELLS_IN_VIEW,
  MIN_SCHEMES_IN_VIEW,
} from './constants'
import {
  clampAxis,
  clampScale,
  clientToCell,
  focusCellsTarget,
  getFitScale,
  getMaxScale,
  getMinScale,
  indexAt,
  scaleForCellsInView,
  visibleCellRange,
} from './geometry'

describe('scale / LOD', () => {
  it('fit uses the tighter axis', () => {
    expect(getFitScale(400, 800, 50, 50)).toBe(400 / (50 * BASE_CELL))
    expect(getFitScale(800, 400, 50, 50)).toBe(400 / (50 * BASE_CELL))
  })

  it('min scale is fit / MIN_SCHEMES_IN_VIEW', () => {
    const fit = getFitScale(375, 667, 100, 100)
    expect(getMinScale(375, 667, 100, 100)).toBe(fit / MIN_SCHEMES_IN_VIEW)
  })

  it('max scale fits MAX_ZOOM_CELLS_IN_VIEW on the short side', () => {
    expect(getMaxScale(375, 667)).toBe(375 / (MAX_ZOOM_CELLS_IN_VIEW * BASE_CELL))
    expect(getMaxScale(1000, 400)).toBe(400 / (MAX_ZOOM_CELLS_IN_VIEW * BASE_CELL))
  })

  it('LOD thresholds map via scaleForCellsInView', () => {
    const viewW = 375
    const viewH = 667
    expect(scaleForCellsInView(DONE_MARKS_CELLS_IN_VIEW, viewW, viewH)).toBe(
      viewW / (DONE_MARKS_CELLS_IN_VIEW * BASE_CELL),
    )
    expect(scaleForCellsInView(DETAIL_CELLS_IN_VIEW, viewW, viewH)).toBe(
      viewW / (DETAIL_CELLS_IN_VIEW * BASE_CELL),
    )
    expect(scaleForCellsInView(MAX_ZOOM_CELLS_IN_VIEW, viewW, viewH)).toBe(
      getMaxScale(viewW, viewH),
    )
  })

  it('clampScale stays within [min, max]', () => {
    const args = [375, 667, 120, 80] as const
    const min = getMinScale(...args)
    const max = getMaxScale(args[0], args[1])
    expect(clampScale(0, ...args)).toBe(min)
    expect(clampScale(999, ...args)).toBe(max)
    expect(clampScale((min + max) / 2, ...args)).toBeCloseTo((min + max) / 2)
  })
})

describe('focusCellsTarget', () => {
  it('fits a horizontal path into the focus window and centers it', () => {
    const viewW = 400
    const viewH = 400
    const target = focusCellsTarget({
      a: { x: 0, y: 5 },
      b: { x: 9, y: 5 },
      viewW,
      viewH,
      schemeWidth: 40,
      schemeHeight: 40,
      windowRatio: 0.8,
    })
    const boxW = 10 * BASE_CELL
    expect(target.scale).toBeCloseTo((viewW * 0.8) / boxW)
    expect(target.panX + target.centerX * target.scale).toBeCloseTo(viewW / 2)
    expect(target.panY + target.centerY * target.scale).toBeCloseTo(viewH / 2)
  })

  it('clamps to max zoom for a one-cell span', () => {
    const target = focusCellsTarget({
      a: { x: 2, y: 2 },
      b: { x: 2, y: 2 },
      viewW: 375,
      viewH: 667,
      schemeWidth: 100,
      schemeHeight: 100,
    })
    expect(target.scale).toBe(getMaxScale(375, 667))
  })
})

describe('pan / hit-test', () => {
  it('clampAxis keeps card center over content', () => {
    // center=200, range=[200-1000, 200] = [-800, 200]
    expect(clampAxis(500, 1000, 400)).toBe(200)
    expect(clampAxis(-900, 1000, 400)).toBe(-800)
    expect(clampAxis(-100, 1000, 400)).toBe(-100)
  })

  it('indexAt and visibleCellRange stay in bounds', () => {
    expect(indexAt(2, 3, 10)).toBe(32)
    const range = visibleCellRange(100, 100, 0, 0, 1, 20, 20)
    expect(range.x0).toBe(0)
    expect(range.y0).toBe(0)
    expect(range.x1).toBeLessThan(20)
    expect(range.y1).toBeLessThan(20)
  })

  it('clientToCell maps viewport coords', () => {
    const root = { left: 10, top: 20 } as DOMRect
    expect(clientToCell(10, 20, root, 0, 0, 1, 5, 5)).toEqual({
      x: 0,
      y: 0,
      index: 0,
    })
    expect(clientToCell(10 + BASE_CELL, 20, root, 0, 0, 1, 5, 5)).toEqual({
      x: 1,
      y: 0,
      index: 1,
    })
    expect(clientToCell(10 - 1, 20, root, 0, 0, 1, 5, 5)).toBeNull()
  })
})
