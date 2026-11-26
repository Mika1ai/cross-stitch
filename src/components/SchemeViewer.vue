<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { storeToRefs } from 'pinia'
import { tinycolor } from 'vue-color'
import faIconMap from '../data/fa-icon-map.json'
import type { SchemePaletteEntry } from '../types/scheme'
import { useSchemeStore } from '../stores/scheme'
import { useUserSettingsStore } from '../stores/userSettings'
import {
  ACCENT_STROKE_CSS_PX,
  ACCENT_STROKE_MIN,
  BASE_CELL,
  DBL_TAP_MS,
  DETAIL_CELLS_IN_VIEW,
  DONE_MARKS_CELLS_IN_VIEW,
  FOCUS_ANIMATION_MS,
  LONG_PRESS_MS,
  ORIENT_HIDE_MS,
  ORIENT_MIN_THUMB_PX,
  TAP_MOVE_PX,
} from './scheme-viewer/constants'
import {
  buildColorCanvas as buildColorCanvasBitmap,
  buildInkTable,
  frameTintFill,
  softWashFill as softWashFillAt,
} from './scheme-viewer/color'
import {
  clampAxis,
  clampScale as clampScaleAt,
  clientToCell as clientToCellAt,
  getFitScale as getFitScaleAt,
  focusCellsTarget,
  getMaxScale,
  scaleForCellsInView,
  indexAt as indexAtXY,
  visibleCellRange as visibleCellRangeAt,
} from './scheme-viewer/geometry'
import {
  buildNavRouteFromDone as buildNavRouteFromDoneAt,
  buildRouteBetween,
  cellCenter,
  routeLabelHeight as routeLabelHeightAt,
} from './scheme-viewer/routes'
import type {
  CellFrame,
  FaIconGlyph,
  NavRoute,
  NavSegment,
} from './scheme-viewer/types'

const iconGlyphs = faIconMap as Record<string, FaIconGlyph>

const schemeStore = useSchemeStore()
const userSettings = useUserSettingsStore()
const { darkTheme, markDoneOnSingleTap } = storeToRefs(userSettings)
const {
  done,
  lastDoneIndex,
  activeCode,
  activeCodeColor,
  hiddenCodes,
  pendingViewFocus,
  showBlocks,
  gridSize,
  gridColor,
  showNavigator,
  showCompass,
  compassFrom,
  compassTo,
  cellDividerColor,
  navigatorColor,
  navigatorSecondaryColor,
  compassColor,
  compassSecondaryColor,
  softenColorsOnZoom,
  veilColor,
  doneVeilColor,
  washColor,
  showProgress,
  progressColor,
} = storeToRefs(schemeStore)

const schemeTemplate = schemeStore.template
if (!schemeTemplate) {
  throw new Error('SchemeViewer requires a loaded scheme template')
}
const width = schemeTemplate.width
const height = schemeTemplate.height
const cells = schemeTemplate.cells
const palette = schemeTemplate.palette
const threadAt = (index: number) => schemeStore.threadAt(index)
const coordsAt = (index: number) => schemeStore.coordsAt(index)

function accentStrokeWidth() {
  return Math.max(ACCENT_STROKE_CSS_PX / scale.value, ACCENT_STROKE_MIN)
}

const rootRef = ref<HTMLElement | null>(null)
const canvasRef = ref<HTMLCanvasElement | null>(null)
const orientRailVRef = ref<HTMLElement | null>(null)
const orientRailHRef = ref<HTMLElement | null>(null)

const scale = ref(1)
/** Viewport size for reactive LOD thresholds (updated by ResizeObserver). */
const viewSize = ref({ viewW: 0, viewH: 0 })

function syncViewSize() {
  const root = rootRef.value
  if (!root) return
  viewSize.value = { viewW: root.clientWidth, viewH: root.clientHeight }
}
const panX = ref(0)
const panY = ref(0)

const orientActive = ref(false)
const orientV = ref({ show: false, top: 0, height: 0 })
const orientH = ref({ show: false, left: 0, width: 0 })
let orientHideTimer: ReturnType<typeof setTimeout> | null = null

const indicesByColor = new Map<string, number[]>()
for (let i = 0; i < cells.length; i++) {
  const key = threadAt(i).color.toLowerCase()
  const list = indicesByColor.get(key)
  if (list) list.push(i)
  else indicesByColor.set(key, [i])
}

const navRoute = computed<NavRoute | null>(() => {
  if (!showNavigator.value) return null
  const fromIndex = lastDoneIndex.value
  if (fromIndex == null) return null
  return buildNavRouteFromDoneAt(
    fromIndex,
    cells.length,
    done.value,
    indicesByColor,
    coordsAt,
    (index) => threadAt(index).color,
  )
})

const compassRoute = computed<NavRoute | null>(() => {
  if (!showCompass.value || !compassFrom.value || !compassTo.value) return null
  return buildRouteBetween(compassFrom.value, compassTo.value)
})

let colorCanvas: HTMLCanvasElement | null = null
let raf = 0
let ro: ResizeObserver | null = null

const pointers = new Map<
  number,
  { x: number; y: number; startX: number; startY: number }
>()
let pinchStartDistance = 0
let pinchStartScale = 1
let panStartX = 0
let panStartY = 0
let panOriginX = 0
let panOriginY = 0
let moved = false
let pinching = false
let longPressTimer: ReturnType<typeof setTimeout> | null = null
let longPressTriggered = false
let lastTapAt = 0
let lastTapIndex: number | null = null

function clearLongPress() {
  if (longPressTimer) {
    clearTimeout(longPressTimer)
    longPressTimer = null
  }
}

watch(
  () =>
    [
      showBlocks.value,
      showNavigator.value,
      showCompass.value,
      navRoute.value,
      compassRoute.value,
      compassFrom.value,
      done.value,
      activeCode.value,
      activeCodeColor.value,
      gridSize.value,
      gridColor.value,
      cellDividerColor.value,
      navigatorColor.value,
      navigatorSecondaryColor.value,
      compassColor.value,
      compassSecondaryColor.value,
      darkTheme.value,
      softenColorsOnZoom.value,
      veilColor.value,
      doneVeilColor.value,
      washColor.value,
    ] as const,
  () => {
    scheduleDraw()
  },
)

watch(showCompass, () => {
  scheduleDraw()
})

/** Mode on + zoom out → bake; showProgress preference persists, bake does not. */
const progressActive = computed(
  () => showProgress.value && !zoomAtLeast(DONE_MARKS_CELLS_IN_VIEW),
)

/** Effective bake / color — rebuild the bitmap. */
watch(
  () => [progressActive.value, progressColor.value] as const,
  () => {
    if (!colorCanvas) return
    colorCanvas = buildColorCanvas()
    scheduleDraw()
  },
)

watch(done, () => {
  if (!progressActive.value || !colorCanvas) return
  colorCanvas = buildColorCanvas()
})

/** Hidden: do not show crosses/progress-bake as done; do not clear the Set. */
watch(hiddenCodes, () => {
  if (progressActive.value && colorCanvas) {
    colorCanvas = buildColorCanvas()
  }
  scheduleDraw()
})

function handleCompassTap(cell: { x: number; y: number }) {
  // Full path already exists — start a new measurement from this cell
  if (compassFrom.value && compassTo.value) {
    schemeStore.updateStore({
      compassFrom: { x: cell.x, y: cell.y },
      compassTo: null,
    })
    return
  }

  if (!compassFrom.value) {
    schemeStore.updateStore({ compassFrom: { x: cell.x, y: cell.y } })
    return
  }

  if (compassFrom.value.x === cell.x && compassFrom.value.y === cell.y) return

  const from = compassFrom.value
  schemeStore.updateStore({ compassTo: { x: cell.x, y: cell.y } })
  focusCells(from, cell)
}

/** Compass turned on with a ready path — same focus as after tap 2. */
watch(showCompass, (on, wasOn) => {
  if (!on || wasOn || !compassFrom.value || !compassTo.value) return
  focusCells(compassFrom.value, compassTo.value)
})

/** Palette double-tap: zoom to the requested cell, then clear the one-shot. */
watch(pendingViewFocus, (cell) => {
  if (!cell) return
  focusCells(cell, cell)
  schemeStore.clearViewFocus()
})

let focusRaf = 0

function cancelFocusAnimation() {
  if (focusRaf) cancelAnimationFrame(focusRaf)
  focusRaf = 0
}

/** Fit the cell bbox into the centered viewport window. */
function focusCells(a: { x: number; y: number }, b: { x: number; y: number }) {
  const view = getViewSize()
  if (!view) return

  const target = focusCellsTarget({
    a,
    b,
    viewW: view.viewW,
    viewH: view.viewH,
    schemeWidth: width,
    schemeHeight: height,
  })
  const startScale = scale.value
  const startPanX = panX.value
  const startPanY = panY.value
  const startTime = performance.now()

  cancelFocusAnimation()
  const step = (now: number) => {
    const t = Math.min(1, (now - startTime) / FOCUS_ANIMATION_MS)
    const k = 1 - (1 - t) ** 3
    scale.value = startScale + (target.scale - startScale) * k
    panX.value = startPanX + (target.panX - startPanX) * k
    panY.value = startPanY + (target.panY - startPanY) * k
    clampPan()
    scheduleDraw()
    focusRaf = t < 1 ? requestAnimationFrame(step) : 0
  }
  focusRaf = requestAnimationFrame(step)
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  dir: NavSegment['dir'],
) {
  const size = BASE_CELL * 0.32
  const half = size * 0.45
  ctx.beginPath()
  if (dir === 'right') {
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(tipX - size, tipY - half)
    ctx.lineTo(tipX - size, tipY + half)
  } else if (dir === 'left') {
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(tipX + size, tipY - half)
    ctx.lineTo(tipX + size, tipY + half)
  } else if (dir === 'down') {
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(tipX - half, tipY - size)
    ctx.lineTo(tipX + half, tipY - size)
  } else {
    ctx.moveTo(tipX, tipY)
    ctx.lineTo(tipX - half, tipY + size)
    ctx.lineTo(tipX + half, tipY + size)
  }
  ctx.closePath()
  ctx.fill()
  ctx.lineWidth = Math.max(1 / scale.value, 0.12)
  ctx.stroke()
}

function routeLabelHeight(route: NavRoute) {
  const { viewW, viewH } = viewSize.value
  return routeLabelHeightAt(route, viewW, viewH, scale.value)
}

function drawRoute(
  ctx: CanvasRenderingContext2D,
  route: NavRoute,
  color: string,
  labelColor: string,
  labelFill: string,
) {
  if (route.segments.length === 0) return

  const start = cellCenter(route.from.x, route.from.y)
  const mid = cellCenter(route.corner.x, route.corner.y)
  const lastSegment = route.segments[route.segments.length - 1]!
  // Arrow tip — at the destination cell center
  const tip = cellCenter(route.to.x, route.to.y)
  const arrowSize = BASE_CELL * 0.32

  let lineEndX = tip.x
  let lineEndY = tip.y
  if (lastSegment.dir === 'right') lineEndX -= arrowSize
  else if (lastSegment.dir === 'left') lineEndX += arrowSize
  else if (lastSegment.dir === 'down') lineEndY -= arrowSize
  else lineEndY += arrowSize

  ctx.save()
  ctx.strokeStyle = color
  ctx.fillStyle = color
  ctx.lineWidth = accentStrokeWidth()
  ctx.lineJoin = 'round'
  ctx.lineCap = 'round'

  // Draw the L-path corner only when it is a real bend (not start and not goal).
  // Otherwise a vertically adjacent cell makes corner === to and the line hits the goal center.
  const cornerIsBend =
    (route.corner.x !== route.from.x || route.corner.y !== route.from.y) &&
    (route.corner.x !== route.to.x || route.corner.y !== route.to.y)

  ctx.beginPath()
  ctx.moveTo(start.x, start.y)
  if (cornerIsBend) {
    ctx.lineTo(mid.x, mid.y)
  }
  ctx.lineTo(lineEndX, lineEndY)
  ctx.stroke()

  const r = BASE_CELL * 0.12
  ctx.beginPath()
  ctx.arc(start.x, start.y, r, 0, Math.PI * 2)
  ctx.fill()

  drawArrowHead(ctx, tip.x, tip.y, lastSegment.dir)

  const boxH = routeLabelHeight(route)
  ctx.font = `600 ${boxH * (2 / 3)}px Roboto, system-ui, sans-serif`
  ctx.textAlign = 'center'
  // alphabetic + glyph metrics — optical center; Roboto middle is often a bit high
  ctx.textBaseline = 'alphabetic'
  const rootStyles = getComputedStyle(document.documentElement)
  ctx.letterSpacing =
    rootStyles.getPropertyValue('--tracking-tighter').trim() || '-0.06em'

  for (const segment of route.segments) {
    const a = cellCenter(segment.from.x, segment.from.y)
    const b = cellCenter(segment.to.x, segment.to.y)
    const tx = (a.x + b.x) / 2
    const ty = (a.y + b.y) / 2
    const label = String(segment.count)
    const metrics = ctx.measureText(label)
    const pad = boxH * 0.2
    const boxW = Math.max(boxH, metrics.width + pad * 2)
    const radius = boxH * 0.2
    const boxX = tx - boxW / 2
    const boxY = ty - boxH / 2

    ctx.fillStyle = labelFill
    ctx.strokeStyle = color
    ctx.lineWidth = accentStrokeWidth()
    roundRectPath(ctx, boxX, boxY, boxW, boxH, radius)
    ctx.fill()
    ctx.stroke()

    const ascent = metrics.actualBoundingBoxAscent || boxH * 0.47
    const descent = metrics.actualBoundingBoxDescent || boxH * 0.13
    // Positive offset — lower in the badge
    const textY = ty + (ascent - descent) / 2 + boxH * 0.075

    ctx.fillStyle = labelColor
    ctx.fillText(label, tx, textY)
  }

  ctx.restore()
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

function isActiveCodeCell(x: number, y: number, code: string) {
  if (x < 0 || y < 0 || x >= width || y >= height) return false
  return threadAt(indexAt(x, y)).code === code
}

/**
 * Fill + shared island perimeter for a cell predicate
 * (edges without a neighbor in the set; neighbor by scheme, not viewport).
 */
function drawCellIslandFrames(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
  color: string,
  inIsland: (x: number, y: number) => boolean,
) {
  const visible = visibleCellRange(cssW, cssH)
  const borderWidth = accentStrokeWidth()
  let hasCell = false
  let hasEdge = false

  ctx.save()
  ctx.beginPath()
  for (let y = visible.y0; y <= visible.y1; y++) {
    for (let x = visible.x0; x <= visible.x1; x++) {
      if (!inIsland(x, y)) continue
      ctx.rect(x * BASE_CELL, y * BASE_CELL, BASE_CELL, BASE_CELL)
      hasCell = true
    }
  }
  if (hasCell) {
    ctx.fillStyle = frameTintFill(color)
    ctx.fill()
  }

  ctx.strokeStyle = color
  ctx.lineWidth = borderWidth
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.setLineDash([])
  ctx.beginPath()

  for (let y = visible.y0; y <= visible.y1; y++) {
    for (let x = visible.x0; x <= visible.x1; x++) {
      if (!inIsland(x, y)) continue

      const x0 = x * BASE_CELL
      const y0 = y * BASE_CELL
      const x1 = x0 + BASE_CELL
      const y1 = y0 + BASE_CELL

      if (!inIsland(x, y - 1)) {
        ctx.moveTo(x0, y0)
        ctx.lineTo(x1, y0)
        hasEdge = true
      }
      if (!inIsland(x, y + 1)) {
        ctx.moveTo(x0, y1)
        ctx.lineTo(x1, y1)
        hasEdge = true
      }
      if (!inIsland(x - 1, y)) {
        ctx.moveTo(x0, y0)
        ctx.lineTo(x0, y1)
        hasEdge = true
      }
      if (!inIsland(x + 1, y)) {
        ctx.moveTo(x1, y0)
        ctx.lineTo(x1, y1)
        hasEdge = true
      }
    }
  }

  if (hasEdge) ctx.stroke()
  ctx.restore()
}

/** ActiveCode: accent + island perimeter. */
function drawActiveCodeHighlight(
  ctx: CanvasRenderingContext2D,
  cssW: number,
  cssH: number,
) {
  const code = activeCode.value
  if (!code) return
  drawCellIslandFrames(ctx, cssW, cssH, activeCodeColor.value, (x, y) =>
    isActiveCodeCell(x, y, code),
  )
}

function collectCellFrames(): CellFrame[] {
  const frames: CellFrame[] = []

  if (showNavigator.value && navRoute.value) {
    frames.push({
      x: navRoute.value.from.x,
      y: navRoute.value.from.y,
      color: navigatorColor.value,
      dashed: true,
    })
    frames.push({
      x: navRoute.value.to.x,
      y: navRoute.value.to.y,
      color: navigatorColor.value,
      dashed: false,
    })
  }

  if (showCompass.value) {
    if (compassFrom.value && !compassTo.value) {
      frames.push({
        x: compassFrom.value.x,
        y: compassFrom.value.y,
        color: compassColor.value,
        dashed: true,
      })
    }
    if (compassRoute.value) {
      frames.push({
        x: compassRoute.value.from.x,
        y: compassRoute.value.from.y,
        color: compassColor.value,
        dashed: true,
      })
      frames.push({
        x: compassRoute.value.to.x,
        y: compassRoute.value.to.y,
        color: compassColor.value,
        dashed: false,
      })
    }
  }

  return frames
}

function drawCellFrames(ctx: CanvasRenderingContext2D, frames: CellFrame[]) {
  if (frames.length === 0) return

  const borderWidth = accentStrokeWidth()
  // Dash length from cell size — otherwise when zoomed out stroke ≈ cell side and only ~2 dashes show
  const dash = BASE_CELL * 0.15
  const ringByCell = new Map<string, number>()
  const code = activeCode.value

  // Nav/compass: group by style → one path / one stroke
  type FrameBatch = {
    color: string
    dashed: boolean
    rects: { x: number; y: number; w: number; h: number }[]
  }
  const batches: FrameBatch[] = []
  const batchIndex = new Map<string, number>()
  // Full-cell underlay, once per (cell, color)
  const tintByColor = new Map<string, { x: number; y: number }[]>()
  const tintedKeys = new Set<string>()

  for (const frame of frames) {
    const key = `${frame.x},${frame.y}`
    const tintKey = `${key}\0${frame.color}`
    if (!tintedKeys.has(tintKey)) {
      tintedKeys.add(tintKey)
      let tintCells = tintByColor.get(frame.color)
      if (!tintCells) {
        tintCells = []
        tintByColor.set(frame.color, tintCells)
      }
      tintCells.push({ x: frame.x, y: frame.y })
    }

    // ring 0 taken by the activeCode perimeter on this cell
    const baseRing =
      code && isActiveCodeCell(frame.x, frame.y, code) ? 1 : 0
    const ring = ringByCell.get(key) ?? baseRing
    ringByCell.set(key, ring + 1)

    const cellX = frame.x * BASE_CELL
    const cellY = frame.y * BASE_CELL
    // ring 0 — outer edge matches the cell square; further rings wrap around
    const inset = borderWidth / 2 - ring * borderWidth
    const styleKey = `${frame.color}\0${frame.dashed ? 1 : 0}\0${ring}`

    let batch = batches[batchIndex.get(styleKey) ?? -1]
    if (!batch) {
      batch = { color: frame.color, dashed: frame.dashed, rects: [] }
      batchIndex.set(styleKey, batches.length)
      batches.push(batch)
    }
    batch.rects.push({
      x: cellX + inset,
      y: cellY + inset,
      w: BASE_CELL - inset * 2,
      h: BASE_CELL - inset * 2,
    })
  }

  for (const [color, cells] of tintByColor) {
    ctx.save()
    ctx.fillStyle = frameTintFill(color)
    ctx.beginPath()
    for (const cell of cells) {
      ctx.rect(cell.x * BASE_CELL, cell.y * BASE_CELL, BASE_CELL, BASE_CELL)
    }
    ctx.fill()
    ctx.restore()
  }

  for (const batch of batches) {
    ctx.save()
    ctx.strokeStyle = batch.color
    ctx.lineWidth = borderWidth
    ctx.lineCap = 'butt'
    ctx.lineJoin = 'miter'
    ctx.setLineDash(batch.dashed ? [dash, dash] : [])
    ctx.beginPath()
    for (const r of batch.rects) {
      ctx.rect(r.x, r.y, r.w, r.h)
    }
    ctx.stroke()
    ctx.restore()
  }
}

function drawDoneMark(ctx: CanvasRenderingContext2D, x: number, y: number) {
  const cx = x * BASE_CELL
  const cy = y * BASE_CELL
  ctx.fillStyle = tinycolor(doneVeilColor.value).toRgbString()
  ctx.fillRect(cx, cy, BASE_CELL, BASE_CELL)

  // White cross ~75% of diagonal, centered; stroke like navigator/compass
  const pad = BASE_CELL * ((1 - 0.75) / 2)
  const x0 = cx + pad
  const y0 = cy + pad
  const x1 = cx + BASE_CELL - pad
  const y1 = cy + BASE_CELL - pad
  ctx.save()
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = accentStrokeWidth()
  ctx.lineCap = 'butt'
  ctx.beginPath()
  ctx.moveTo(x0, y0)
  ctx.lineTo(x1, y1)
  ctx.moveTo(x1, y0)
  ctx.lineTo(x0, y1)
  ctx.stroke()
  ctx.restore()
}

function indexAt(x: number, y: number) {
  return indexAtXY(x, y, width)
}

function softWashFill(): string | null {
  const view = getViewSize()
  if (!view) return null
  return softWashFillAt({
    enabled: softenColorsOnZoom.value,
    washColor: washColor.value,
    scale: scale.value,
    startScale: scaleForCellsInView(
      DONE_MARKS_CELLS_IN_VIEW,
      view.viewW,
      view.viewH,
    ),
    maxScale: getMaxScale(view.viewW, view.viewH),
  })
}

/** Ink cache for the palette under the current wash. */
let inkTableWashKey: string | null | undefined = undefined
let inkTable: string[] = []

function getInkTable(wash: string | null): string[] {
  if (wash === inkTableWashKey && inkTable.length === palette.length) {
    return inkTable
  }
  inkTableWashKey = wash
  inkTable = buildInkTable(palette, wash)
  return inkTable
}

function drawCellSymbol(
  ctx: CanvasRenderingContext2D,
  cell: SchemePaletteEntry,
  x: number,
  y: number,
  ink: string,
) {
  const cx = x * BASE_CELL + BASE_CELL / 2
  const cy = y * BASE_CELL + BASE_CELL / 2
  ctx.fillStyle = ink

  if (cell.icon) {
    const glyph = iconGlyphs[cell.icon]
    if (!glyph) return
    ctx.font = `${glyph.weight} ${BASE_CELL * 0.55}px "Font Awesome 5 Free"`
    ctx.fillText(glyph.char, cx, cy)
    return
  }

  if (!cell.symbol) return
  ctx.font = `${BASE_CELL * 0.55}px Roboto, system-ui, sans-serif`
  ctx.fillText(cell.symbol, cx, cy)
}

function buildColorCanvas() {
  return buildColorCanvasBitmap({
    width,
    height,
    cells,
    palette,
    done: done.value,
    hiddenCodes: hiddenCodes.value,
    showProgress: progressActive.value,
    progressColor: progressColor.value,
  })
}

function getViewSize() {
  const root = rootRef.value
  if (!root) return null
  const viewW = root.clientWidth
  const viewH = root.clientHeight
  if (!viewW || !viewH) return null
  return { viewW, viewH }
}

/** Zoom at least as large as `cells` cells on the short viewport side. */
function zoomAtLeast(cells: number) {
  const { viewW, viewH } = viewSize.value
  if (!viewW || !viewH) return false
  return scale.value >= scaleForCellsInView(cells, viewW, viewH)
}

function getFitScale(viewW: number, viewH: number) {
  return getFitScaleAt(viewW, viewH, width, height)
}

function clampScale(next: number) {
  const view = getViewSize()
  if (!view) return next
  return clampScaleAt(next, view.viewW, view.viewH, width, height)
}

function clampPan() {
  const view = getViewSize()
  if (!view) return

  const contentW = width * BASE_CELL * scale.value
  const contentH = height * BASE_CELL * scale.value
  panX.value = clampAxis(panX.value, contentW, view.viewW)
  panY.value = clampAxis(panY.value, contentH, view.viewH)
}

function clearOrientHideTimer() {
  if (orientHideTimer) {
    clearTimeout(orientHideTimer)
    orientHideTimer = null
  }
}

/** Orientation rails: visible-window ratio and pan position (UiScrollY ghost style). */
function syncOrientBars() {
  const view = getViewSize()
  const railV = orientRailVRef.value
  const railH = orientRailHRef.value
  if (!view) return

  const contentW = width * BASE_CELL * scale.value
  const contentH = height * BASE_CELL * scale.value
  const centerX = view.viewW / 2
  const centerY = view.viewH / 2

  if (railV && contentH > 1) {
    const track = railV.clientHeight
    const ratio = Math.min(1, view.viewH / contentH)
    const thumbH = Math.max(ratio * track, ORIENT_MIN_THUMB_PX)
    const maxTop = Math.max(0, track - thumbH)
    const progress = (centerY - panY.value) / contentH
    orientV.value = {
      show: ratio < 0.999,
      top: Math.min(maxTop, Math.max(0, progress * maxTop)),
      height: Math.min(track, thumbH),
    }
  } else {
    orientV.value = { show: false, top: 0, height: 0 }
  }

  if (railH && contentW > 1) {
    const track = railH.clientWidth
    const ratio = Math.min(1, view.viewW / contentW)
    const thumbW = Math.max(ratio * track, ORIENT_MIN_THUMB_PX)
    const maxLeft = Math.max(0, track - thumbW)
    const progress = (centerX - panX.value) / contentW
    orientH.value = {
      show: ratio < 0.999,
      left: Math.min(maxLeft, Math.max(0, progress * maxLeft)),
      width: Math.min(track, thumbW),
    }
  } else {
    orientH.value = { show: false, left: 0, width: 0 }
  }
}

function flashOrientBars() {
  syncOrientBars()
  if (!orientV.value.show && !orientH.value.show) {
    orientActive.value = false
    return
  }
  orientActive.value = true
  clearOrientHideTimer()
  orientHideTimer = setTimeout(() => {
    orientActive.value = false
    orientHideTimer = null
  }, ORIENT_HIDE_MS)
}

function fitToView() {
  const view = getViewSize()
  if (!view) return

  const fit = getFitScale(view.viewW, view.viewH)
  scale.value = clampScale(fit * 0.98)
  panX.value = (view.viewW - width * BASE_CELL * scale.value) / 2
  panY.value = (view.viewH - height * BASE_CELL * scale.value) / 2
  clampPan()
  scheduleDraw()
}

function scheduleDraw() {
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    draw()
  })
}

watch([panX, panY, scale], () => {
  flashOrientBars()
})

let canvasCssW = 0
let canvasCssH = 0
let canvasDpr = 0

function draw() {
  const canvas = canvasRef.value
  const root = rootRef.value
  if (!canvas || !root || !colorCanvas) return

  const dpr = window.devicePixelRatio || 1
  const cssW = root.clientWidth
  const cssH = root.clientHeight
  const bufW = Math.max(1, Math.floor(cssW * dpr))
  const bufH = Math.max(1, Math.floor(cssH * dpr))

  // Resize the buffer only on real change — otherwise every frame resets the GPU texture
  if (
    cssW !== canvasCssW ||
    cssH !== canvasCssH ||
    dpr !== canvasDpr ||
    canvas.width !== bufW ||
    canvas.height !== bufH
  ) {
    canvas.width = bufW
    canvas.height = bufH
    canvas.style.width = `${cssW}px`
    canvas.style.height = `${cssH}px`
    canvasCssW = cssW
    canvasCssH = cssH
    canvasDpr = dpr
  }

  const ctx = canvas.getContext('2d')
  if (!ctx) return

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, cssW, cssH)
  // Background matches `.scheme-viewer` (token `--color-surface-hover`)
  const viewBg = getComputedStyle(root).backgroundColor
  ctx.fillStyle =
    viewBg && viewBg !== 'rgba(0, 0, 0, 0)' && viewBg !== 'transparent'
      ? viewBg
      : getComputedStyle(document.documentElement)
          .getPropertyValue('--color-surface-hover')
          .trim() ||
        getComputedStyle(document.documentElement)
          .getPropertyValue('--color-bg')
          .trim()
  ctx.fillRect(0, 0, cssW, cssH)

  ctx.save()
  ctx.translate(panX.value, panY.value)
  ctx.scale(scale.value, scale.value)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(colorCanvas, 0, 0, width * BASE_CELL, height * BASE_CELL)

  const wash = softWashFill()
  if (wash) {
    ctx.fillStyle = wash
    ctx.fillRect(0, 0, width * BASE_CELL, height * BASE_CELL)
  }

  const showDetail = zoomAtLeast(DETAIL_CELLS_IN_VIEW)
  const showMarks = zoomAtLeast(DONE_MARKS_CELLS_IN_VIEW)

  if (showDetail) {
    const visible = visibleCellRange(cssW, cssH)
    // Lines on visible cell borders (+ right/bottom of range), not across the whole scheme
    const gx0 = visible.x0
    const gy0 = visible.y0
    const gx1 = visible.x1 + 1
    const gy1 = visible.y1 + 1
    const xMin = gx0 * BASE_CELL
    const yMin = gy0 * BASE_CELL
    const xMax = gx1 * BASE_CELL
    const yMax = gy1 * BASE_CELL

    ctx.strokeStyle = cellDividerColor.value
    ctx.lineWidth = 1 / scale.value
    ctx.beginPath()
    for (let x = gx0; x <= gx1; x++) {
      const px = x * BASE_CELL
      ctx.moveTo(px, yMin)
      ctx.lineTo(px, yMax)
    }
    for (let y = gy0; y <= gy1; y++) {
      const py = y * BASE_CELL
      ctx.moveTo(xMin, py)
      ctx.lineTo(xMax, py)
    }
    ctx.stroke()
  }

  if (showBlocks.value) {
    const block = gridSize.value
    ctx.strokeStyle = gridColor.value
    ctx.lineWidth = Math.max(2 / scale.value, 0.2)
    ctx.beginPath()
    for (let x = 0; x <= width; x += block) {
      ctx.moveTo(x * BASE_CELL, 0)
      ctx.lineTo(x * BASE_CELL, height * BASE_CELL)
    }
    for (let y = 0; y <= height; y += block) {
      ctx.moveTo(0, y * BASE_CELL)
      ctx.lineTo(width * BASE_CELL, y * BASE_CELL)
    }
    // Scheme right/bottom edge when size is not a multiple of the block
    if (width % block !== 0) {
      ctx.moveTo(width * BASE_CELL, 0)
      ctx.lineTo(width * BASE_CELL, height * BASE_CELL)
    }
    if (height % block !== 0) {
      ctx.moveTo(0, height * BASE_CELL)
      ctx.lineTo(width * BASE_CELL, height * BASE_CELL)
    }
    ctx.stroke()
  }

  if (showDetail) {
    const visible = visibleCellRange(cssW, cssH)
    const inks = getInkTable(wash)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    for (let y = visible.y0; y <= visible.y1; y++) {
      for (let x = visible.x0; x <= visible.x1; x++) {
        const index = indexAt(x, y)
        const paletteIndex = cells[index]!
        drawCellSymbol(ctx, palette[paletteIndex]!, x, y, inks[paletteIndex]!)
      }
    }
  }

  // After symbols: dim + cross; below LOD (and during progress bake at small zoom) — skip.
  if (showMarks && done.value.size) {
    const visible = visibleCellRange(cssW, cssH)
    const hidden = hiddenCodes.value
    for (let y = visible.y0; y <= visible.y1; y++) {
      for (let x = visible.x0; x <= visible.x1; x++) {
        const index = indexAt(x, y)
        if (!done.value.has(index)) continue
        if (hidden.has(threadAt(index).code)) continue
        drawDoneMark(ctx, x, y)
      }
    }
  }

  // Focus-veil over the scheme (cells under it are not cut out / redrawn)
  const showFocusVeil =
    (showNavigator.value && !!navRoute.value) ||
    (showCompass.value && !!(compassFrom.value || compassTo.value))
  if (showFocusVeil) {
    ctx.restore()
    ctx.fillStyle = tinycolor(veilColor.value).toRgbString()
    ctx.fillRect(0, 0, cssW, cssH)
    ctx.save()
    ctx.translate(panX.value, panY.value)
    ctx.scale(scale.value, scale.value)
  }

  // Frames and routes — above the veil
  drawActiveCodeHighlight(ctx, cssW, cssH)
  drawCellFrames(ctx, collectCellFrames())

  // Line, arrow, and digits — also on top
  if (showNavigator.value && navRoute.value) {
    drawRoute(
      ctx,
      navRoute.value,
      navigatorColor.value,
      navigatorColor.value,
      navigatorSecondaryColor.value,
    )
  }
  if (showCompass.value && compassRoute.value) {
    drawRoute(
      ctx,
      compassRoute.value,
      compassColor.value,
      compassColor.value,
      compassSecondaryColor.value,
    )
  }

  ctx.restore()
}

function visibleCellRange(cssW: number, cssH: number) {
  return visibleCellRangeAt(
    cssW,
    cssH,
    panX.value,
    panY.value,
    scale.value,
    width,
    height,
  )
}

function clientToCell(clientX: number, clientY: number) {
  const root = rootRef.value
  if (!root) return null
  return clientToCellAt(
    clientX,
    clientY,
    root.getBoundingClientRect(),
    panX.value,
    panY.value,
    scale.value,
    width,
    height,
  )
}

/** Done only when LOD crosses are visible. */
function canMarkDone() {
  return zoomAtLeast(DONE_MARKS_CELLS_IN_VIEW)
}

function toggleCell(index: number) {
  if (!canMarkDone()) return
  if (hiddenCodes.value.has(threadAt(index).code)) return
  schemeStore.toggleCell(index)
}

function pointerDistance() {
  const pts = [...pointers.values()]
  if (pts.length < 2) return 0
  const dx = pts[0].x - pts[1].x
  const dy = pts[0].y - pts[1].y
  return Math.hypot(dx, dy)
}

function pointerMidpoint() {
  const pts = [...pointers.values()]
  return {
    x: (pts[0].x + pts[1].x) / 2,
    y: (pts[0].y + pts[1].y) / 2,
  }
}

function zoomAt(clientX: number, clientY: number, nextScale: number) {
  const root = rootRef.value
  if (!root) return
  const rect = root.getBoundingClientRect()
  const localX = clientX - rect.left
  const localY = clientY - rect.top
  const clamped = clampScale(nextScale)

  const worldX = (localX - panX.value) / scale.value
  const worldY = (localY - panY.value) / scale.value
  scale.value = clamped
  panX.value = localX - worldX * scale.value
  panY.value = localY - worldY * scale.value
  clampPan()
  scheduleDraw()
}

function onPointerDown(event: PointerEvent) {
  cancelFocusAnimation()
  const canvas = canvasRef.value
  if (!canvas) return
  canvas.setPointerCapture(event.pointerId)
  pointers.set(event.pointerId, {
    x: event.clientX,
    y: event.clientY,
    startX: event.clientX,
    startY: event.clientY,
  })
  moved = false
  pinching = pointers.size >= 2
  longPressTriggered = false
  clearLongPress()

  if (pointers.size === 1) {
    panStartX = event.clientX
    panStartY = event.clientY
    panOriginX = panX.value
    panOriginY = panY.value

    const startCell = clientToCell(event.clientX, event.clientY)
    if (startCell) {
      longPressTimer = setTimeout(() => {
        longPressTimer = null
        if (moved || pinching || pointers.size !== 1) return
        if (cells[startCell.index] == null) return
        longPressTriggered = true
        schemeStore.toggleActiveCode(threadAt(startCell.index).code)
      }, LONG_PRESS_MS)
    }
  }

  if (pointers.size === 2) {
    clearLongPress()
    pinchStartDistance = pointerDistance()
    pinchStartScale = scale.value
    pinching = true
  }
}

function onPointerMove(event: PointerEvent) {
  const point = pointers.get(event.pointerId)
  if (!point) return
  point.x = event.clientX
  point.y = event.clientY

  if (pointers.size === 2) {
    clearLongPress()
    pinching = true
    moved = true
    const distance = pointerDistance()
    if (!pinchStartDistance) return
    const mid = pointerMidpoint()
    zoomAt(mid.x, mid.y, pinchStartScale * (distance / pinchStartDistance))
    return
  }

  if (pointers.size === 1) {
    const dx = event.clientX - panStartX
    const dy = event.clientY - panStartY
    if (Math.hypot(dx, dy) > TAP_MOVE_PX) {
      moved = true
      clearLongPress()
    }
    if (!moved) return
    panX.value = panOriginX + dx
    panY.value = panOriginY + dy
    clampPan()
    scheduleDraw()
  }
}

function onPointerUp(event: PointerEvent) {
  const point = pointers.get(event.pointerId)
  pointers.delete(event.pointerId)
  clearLongPress()

  if (pointers.size < 2) {
    pinchStartDistance = 0
  }

  if (pointers.size === 1) {
    const remaining = [...pointers.values()][0]
    panStartX = remaining.x
    panStartY = remaining.y
    panOriginX = panX.value
    panOriginY = panY.value
    return
  }

  if (
    pointers.size === 0 &&
    point &&
    !moved &&
    !pinching &&
    !longPressTriggered
  ) {
    const cell = clientToCell(point.startX, point.startY)
    if (cell) {
      if (showCompass.value) {
        handleCompassTap(cell)
        lastTapIndex = null
        lastTapAt = 0
      } else if (markDoneOnSingleTap.value) {
        toggleCell(cell.index)
        lastTapIndex = null
        lastTapAt = 0
      } else {
        const now = performance.now()
        if (
          lastTapIndex === cell.index &&
          now - lastTapAt <= DBL_TAP_MS
        ) {
          toggleCell(cell.index)
          lastTapIndex = null
          lastTapAt = 0
        } else {
          lastTapIndex = cell.index
          lastTapAt = now
        }
      }
    }
  }

  if (pointers.size === 0) {
    pinching = false
    longPressTriggered = false
  }
}

function onWheel(event: WheelEvent) {
  cancelFocusAnimation()
  event.preventDefault()
  const factor = event.deltaY > 0 ? 0.9 : 1.1
  zoomAt(event.clientX, event.clientY, scale.value * factor)
}

onMounted(async () => {
  colorCanvas = buildColorCanvas()
  fitToView()
  ro = new ResizeObserver(() => {
    syncViewSize()
    scale.value = clampScale(scale.value)
    clampPan()
    scheduleDraw()
  })
  if (rootRef.value) ro.observe(rootRef.value)

  try {
    await Promise.all([
      document.fonts.load('400 16px "Font Awesome 5 Free"'),
      document.fonts.load('900 16px "Font Awesome 5 Free"'),
      document.fonts.load('400 16px Roboto'),
      document.fonts.load('600 16px Roboto'),
    ])
  } catch {
    // If the font failed to load — the scheme still draws.
  }
  scheduleDraw()
})

onBeforeUnmount(() => {
  ro?.disconnect()
  cancelFocusAnimation()
  clearLongPress()
  clearOrientHideTimer()
  if (raf) cancelAnimationFrame(raf)
})
</script>

<template>
  <div
    ref="rootRef"
    class="scheme-viewer"
    :class="{ 'scheme-viewer--orient-active': orientActive }"
  >
    <canvas
      ref="canvasRef"
      class="scheme-viewer__canvas"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
      @wheel="onWheel"
      @contextmenu.prevent
    />

    <div
      ref="orientRailVRef"
      class="scheme-viewer__orient scheme-viewer__orient--v"
      :class="{ 'scheme-viewer__orient--off': !orientV.show }"
      aria-hidden="true"
    >
      <div
        class="scheme-viewer__orient-thumb"
        :style="{
          height: `${orientV.height}px`,
          transform: `translateY(${orientV.top}px)`,
        }"
      />
    </div>
    <div
      ref="orientRailHRef"
      class="scheme-viewer__orient scheme-viewer__orient--h"
      :class="{ 'scheme-viewer__orient--off': !orientH.show }"
      aria-hidden="true"
    >
      <div
        class="scheme-viewer__orient-thumb"
        :style="{
          width: `${orientH.width}px`,
          transform: `translateX(${orientH.left}px)`,
        }"
      />
    </div>
  </div>
</template>

<style scoped>
.scheme-viewer {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  touch-action: none;
  border-radius: inherit;
  background: var(--color-surface-hover);
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
}

.scheme-viewer__canvas {
  display: block;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: grab;
  -webkit-touch-callout: none;
  user-select: none;
  -webkit-user-select: none;
}

.scheme-viewer__canvas:active {
  cursor: grabbing;
}

/* Ghost orientation rails — like UiScrollY thumb */
.scheme-viewer__orient {
  position: absolute;
  z-index: 2;
  pointer-events: none;
}

.scheme-viewer__orient--off {
  visibility: hidden;
}

.scheme-viewer__orient--v {
  top: var(--border-width);
  right: var(--border-width);
  bottom: calc(var(--border-width) + var(--scrollbar-size) + var(--border-width));
  width: var(--scrollbar-size);
}

.scheme-viewer__orient--h {
  left: var(--border-width);
  right: calc(var(--border-width) + var(--scrollbar-size) + var(--border-width));
  bottom: var(--border-width);
  height: var(--scrollbar-size);
}

.scheme-viewer__orient-thumb {
  border-radius: var(--radius-full);
  background: var(--color-border);
  opacity: 0;
  transition: opacity var(--duration-fast) var(--ease-out);
}

.scheme-viewer__orient--v .scheme-viewer__orient-thumb {
  width: 100%;
}

.scheme-viewer__orient--h .scheme-viewer__orient-thumb {
  height: 100%;
}

.scheme-viewer--orient-active .scheme-viewer__orient-thumb {
  opacity: var(--opacity-ghost);
}
</style>
