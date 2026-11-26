<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { storeToRefs } from 'pinia'
import { computed, onBeforeUnmount, ref } from 'vue'
import { contrastInk } from './scheme-viewer/color'
import { DBL_TAP_MS, LONG_PRESS_MS } from './scheme-viewer/constants'
import { useSchemeStore } from '../stores/scheme'

export type PaletteRow = {
  symbol: string | null
  icon: string | null
  code: string
  color: string
  done: number
  total: number
}

defineProps<{
  rows: PaletteRow[]
}>()

const emit = defineEmits<{
  /** Double-tap a row: jump to first unfinished cell of that code. */
  jump: [code: string]
}>()

const { t } = useI18n()
const schemeStore = useSchemeStore()
const { activeCode, activeCodeColor, hiddenCodes } = storeToRefs(schemeStore)

const MOVE_TOLERANCE_PX = 8

const percentCodes = ref(new Set<string>())

function togglePercent(code: string) {
  const next = new Set(percentCodes.value)
  if (!next.delete(code)) next.add(code)
  percentCodes.value = next
}

function isComplete(row: PaletteRow) {
  return row.total > 0 && row.done >= row.total
}

/** Completed rows default to percent; click flips that row's default. */
function showPercent(row: PaletteRow) {
  return isComplete(row) !== percentCodes.value.has(row.code)
}

function percent(row: PaletteRow) {
  return row.total ? Math.floor((row.done / row.total) * 100) : 0
}

const activeRowTint = computed(() => `${activeCodeColor.value.slice(0, 7)}40`)

let pressTimer: ReturnType<typeof setTimeout> | null = null
let pressStart: { x: number; y: number } | null = null
let pressMoved = false
let lastTapAt = 0
let lastTapCode: string | null = null

function cancelPress() {
  if (pressTimer) clearTimeout(pressTimer)
  pressTimer = null
  pressStart = null
}

function startPress(e: PointerEvent, code: string) {
  if (e.pointerType === 'mouse' && e.button !== 0) return
  cancelPress()
  pressMoved = false
  pressStart = { x: e.clientX, y: e.clientY }
  pressTimer = setTimeout(() => {
    pressTimer = null
    pressStart = null
    lastTapCode = null
    lastTapAt = 0
    schemeStore.toggleActiveCode(code)
  }, LONG_PRESS_MS)
}

function movePress(e: PointerEvent) {
  if (!pressStart) return
  const dx = e.clientX - pressStart.x
  const dy = e.clientY - pressStart.y
  if (dx * dx + dy * dy > MOVE_TOLERANCE_PX * MOVE_TOLERANCE_PX) {
    pressMoved = true
    cancelPress()
  }
}

/** Stop the hold timer without killing tap detection (leave often precedes up on touch). */
function pausePressTimer() {
  if (pressTimer) {
    clearTimeout(pressTimer)
    pressTimer = null
  }
}

function endPress(code: string) {
  // Long-press already fired (or never started) — not a tap.
  const wasQuickTap = pressStart != null && !pressMoved
  cancelPress()
  if (!wasQuickTap) return

  const now = performance.now()
  if (lastTapCode === code && now - lastTapAt <= DBL_TAP_MS) {
    lastTapCode = null
    lastTapAt = 0
    emit('jump', code)
    return
  }
  lastTapCode = code
  lastTapAt = now
}

onBeforeUnmount(cancelPress)
</script>

<template>
  <UiScrollY class="palette-table-wrap">
    <table class="palette-table">
      <tbody>
        <tr
          v-for="row in rows"
          :key="row.code"
          :class="{
            'palette-table__row--active': activeCode === row.code,
            'palette-table__row--complete': isComplete(row),
          }"
          :style="{ '--row-active-color': activeRowTint }"
          :aria-label="t('palette.setActive', { code: row.code })"
          tabindex="0"
          @pointerdown="startPress($event, row.code)"
          @pointermove="movePress"
          @pointerup="endPress(row.code)"
          @pointercancel="cancelPress"
          @pointerleave="pausePressTimer"
          @keydown.enter.prevent="schemeStore.toggleActiveCode(row.code)"
          @contextmenu.prevent
        >
          <td class="palette-table__swatch">
            <div class="palette-swatch">
              <UiColorPicker
                variant="flat"
                :model-value="row.color"
                :title="row.color"
              />
              <span
                class="palette-swatch__mark"
                :style="{ color: contrastInk(row.color) }"
                aria-hidden="true"
              >
                <i v-if="row.icon" :class="row.icon" />
                <template v-else>{{ row.symbol ?? '' }}</template>
              </span>
            </div>
          </td>
          <td class="palette-table__code">{{ row.code }}</td>
          <td
            class="palette-table__count"
            @pointerdown.stop
            @pointerup.stop
            @click="togglePercent(row.code)"
          >
            <template v-if="showPercent(row)">{{ percent(row) }}%</template>
            <template v-else>{{ row.done }}/{{ row.total }}</template>
          </td>
          <td
            class="palette-table__hidden"
            @pointerdown.stop
            @pointerup.stop
          >
            <UiCheckbox
              mark="cross"
              :model-value="hiddenCodes.has(row.code)"
              :aria-label="t('palette.excludeFromStats', { code: row.code })"
              @update:model-value="schemeStore.setCodeHidden(row.code, $event)"
            />
          </td>
        </tr>
      </tbody>
    </table>
  </UiScrollY>
</template>

<style scoped>
.palette-table-wrap {
  flex: 1 1 auto;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  overflow: hidden;
}

/* Scroll inside the radius — corners/frame are not clipped by the viewport rect */
.palette-table-wrap :deep(.scroll-y__viewport) {
  border-radius: inherit;
}

.palette-table {
  width: 100%;
  display: grid;
  /*
   * Symbol / code — sized to content (do not squash the code).
   * Active / exclude — up to max-content; shrink to the control when space is tight.
   * No subgrid: on iOS 15 Safari it stacks rows into a vertical column.
   * No column-gap: otherwise sticky backgrounds and borders tear into gaps.
   * Horizontal rhythm — cell padding (half of space-4 on each side).
   */
  grid-template-columns:
    max-content
    minmax(max-content, 1fr)
    max-content
    minmax(var(--space-5), max-content);
  font-size: var(--text-md);
}

.palette-table tbody,
.palette-table tr {
  display: contents;
}

.palette-table td {
  display: flex;
  align-items: center;
  padding: var(--space-3) calc(var(--space-4) / 2);
  text-align: left;
}

.palette-table td:first-child {
  padding-left: var(--space-4);
}

.palette-table td:last-child {
  padding-right: var(--space-4);
}

.palette-table tbody tr:not(:last-child) td {
  border-bottom: var(--border-width) solid var(--color-border);
}

.palette-table__code {
  white-space: nowrap;
}

.palette-table td.palette-table__count {
  justify-content: flex-end;
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.palette-table tr {
  cursor: pointer;
}

.palette-table tr:focus-visible td {
  outline: var(--border-width) solid var(--color-focus);
  outline-offset: calc(var(--border-width) * -1);
}

.palette-table__row--active td {
  background-image: repeating-linear-gradient(0deg, transparent, var(--row-active-color));
}

.palette-table td.palette-table__swatch,
.palette-table td.palette-table__hidden {
  justify-content: center;
  text-align: center;
}

.palette-table td.palette-table__hidden {
  min-width: 0;
}

.palette-swatch {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.palette-swatch__mark {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: var(--text-sm);
  font-weight: var(--font-medium);
  line-height: 1;
  pointer-events: none;
}

.palette-table__row--complete td.palette-table__code,
.palette-table__row--complete td.palette-table__count {
  color: var(--color-text-complete);
}

.palette-swatch__mark :deep(i) {
  font-size: inherit;
}
</style>
