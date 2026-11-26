export const BASE_CELL = 8
/**
 * Accent stroke width (active/nav/compass frames, crosses, route lines)
 * in scheme coords: ≈ ACCENT_STROKE_CSS_PX on screen, not thinner than ACCENT_STROKE_MIN.
 */
export const ACCENT_STROKE_CSS_PX = 1.5
export const ACCENT_STROKE_MIN = 0.35
/**
 * LOD thresholds in "cells along the short viewport side" (fewer cells = larger zoom).
 * Done crosses, mark gesture, and zoom-wash start — at <= DONE_MARKS_CELLS_IN_VIEW.
 * Lower zoom (more cells) — bake progress into the canvas.
 */
export const DONE_MARKS_CELLS_IN_VIEW = 32
/** Fine dividers and symbols — at <= DETAIL_CELLS_IN_VIEW. */
export const DETAIL_CELLS_IN_VIEW = 16
/** At max zoom, this many cells fit along the short viewport side. */
export const MAX_ZOOM_CELLS_IN_VIEW = 6
/**
 * At min zoom, this many schemes fit along the card's constraining axis.
 * Constraining axis = min(cardW/schemeW, cardH/schemeH).
 */
export const MIN_SCHEMES_IN_VIEW = 1.25
export const TAP_MOVE_PX = 8
/** Double-tap for done (single tap — compass / long-press only). */
export const DBL_TAP_MS = 350
export const LONG_PRESS_MS = 1000
/** Viewport fraction (per axis) that the compass path fits into. */
export const FOCUS_WINDOW_RATIO = 0.8
export const FOCUS_ANIMATION_MS = 350
/** Route badges: target height — fraction of the short viewport side… */
export const ROUTE_LABEL_VIEW_RATIO = 0.1
/** …but not fewer cells than this (upper clamp — shortest segment length). */
export const ROUTE_LABEL_MIN_CELLS = 0.75
/** Same as UiScrollY: how long to keep the ghost thumb after pan/zoom */
export const ORIENT_HIDE_MS = 750
export const ORIENT_MIN_THUMB_PX = 28
export const FRAME_TINT_ALPHA = 0.25
