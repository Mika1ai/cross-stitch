import {
  BASE_CELL,
  FOCUS_WINDOW_RATIO,
  MAX_ZOOM_CELLS_IN_VIEW,
  MIN_SCHEMES_IN_VIEW,
} from './constants'

export function indexAt(x: number, y: number, width: number) {
  return y * width + x
}

export function getFitScale(
  viewW: number,
  viewH: number,
  schemeWidth: number,
  schemeHeight: number,
) {
  const schemeW = schemeWidth * BASE_CELL
  const schemeH = schemeHeight * BASE_CELL
  // Smaller card/scheme ratio — the axis where the scheme hits the card edge.
  return Math.min(viewW / schemeW, viewH / schemeH)
}

export function getMinScale(
  viewW: number,
  viewH: number,
  schemeWidth: number,
  schemeHeight: number,
) {
  return (
    getFitScale(viewW, viewH, schemeWidth, schemeHeight) / MIN_SCHEMES_IN_VIEW
  )
}

/** Scale at which `cells` cells fit along the short viewport side. */
export function scaleForCellsInView(cells: number, viewW: number, viewH: number) {
  return Math.min(viewW, viewH) / (cells * BASE_CELL)
}

export function getMaxScale(viewW: number, viewH: number) {
  return scaleForCellsInView(MAX_ZOOM_CELLS_IN_VIEW, viewW, viewH)
}

/**
 * Target scale/pan so the cell bbox a…b fits the central
 * `FOCUS_WINDOW_RATIO` viewport window (compass autofocus).
 */
export function focusCellsTarget(options: {
  a: { x: number; y: number }
  b: { x: number; y: number }
  viewW: number
  viewH: number
  schemeWidth: number
  schemeHeight: number
  windowRatio?: number
}) {
  const {
    a,
    b,
    viewW,
    viewH,
    schemeWidth,
    schemeHeight,
    windowRatio = FOCUS_WINDOW_RATIO,
  } = options
  const boxW = (Math.abs(a.x - b.x) + 1) * BASE_CELL
  const boxH = (Math.abs(a.y - b.y) + 1) * BASE_CELL
  const centerX = Math.min(a.x, b.x) * BASE_CELL + boxW / 2
  const centerY = Math.min(a.y, b.y) * BASE_CELL + boxH / 2
  const scale = clampScale(
    Math.min((viewW * windowRatio) / boxW, (viewH * windowRatio) / boxH),
    viewW,
    viewH,
    schemeWidth,
    schemeHeight,
  )
  return {
    scale,
    panX: viewW / 2 - centerX * scale,
    panY: viewH / 2 - centerY * scale,
    centerX,
    centerY,
  }
}

export function clampScale(
  next: number,
  viewW: number,
  viewH: number,
  schemeWidth: number,
  schemeHeight: number,
) {
  const min = getMinScale(viewW, viewH, schemeWidth, schemeHeight)
  const max = Math.max(min, getMaxScale(viewW, viewH))
  return Math.min(max, Math.max(min, next))
}

export function clampAxis(pan: number, contentSize: number, viewSize: number) {
  // Card center always stays over the scheme → can pan about half a frame past the edge.
  const center = viewSize / 2
  const min = center - contentSize
  const max = center
  return Math.min(max, Math.max(min, pan))
}

export function visibleCellRange(
  cssW: number,
  cssH: number,
  panX: number,
  panY: number,
  scale: number,
  width: number,
  height: number,
) {
  const left = -panX / scale / BASE_CELL
  const top = -panY / scale / BASE_CELL
  const right = (cssW - panX) / scale / BASE_CELL
  const bottom = (cssH - panY) / scale / BASE_CELL
  return {
    x0: Math.max(0, Math.floor(left)),
    y0: Math.max(0, Math.floor(top)),
    x1: Math.min(width - 1, Math.ceil(right)),
    y1: Math.min(height - 1, Math.ceil(bottom)),
  }
}

export function clientToCell(
  clientX: number,
  clientY: number,
  root: DOMRect,
  panX: number,
  panY: number,
  scale: number,
  width: number,
  height: number,
) {
  const localX = clientX - root.left
  const localY = clientY - root.top
  const x = Math.floor((localX - panX) / scale / BASE_CELL)
  const y = Math.floor((localY - panY) / scale / BASE_CELL)
  if (x < 0 || y < 0 || x >= width || y >= height) return null
  return { x, y, index: indexAt(x, y, width) }
}
