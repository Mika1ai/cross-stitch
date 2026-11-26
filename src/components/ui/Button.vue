<script setup lang="ts">
import { onBeforeUnmount } from 'vue'
import { LONG_PRESS_MS } from '../scheme-viewer/constants'

const props = withDefaults(
  defineProps<{
    iconSize?: string
    type?: 'button' | 'submit' | 'reset'
    /**
     * Icon/border accent: visible on hover and aria-pressed="true".
     * Without the prop — default tokens.
     */
    color?: string
    /**
     * Long press (`LONG_PRESS_MS`). When set, hold fires hold
     * instead of click, and the following click does not bubble.
     */
    onHold?: (event: PointerEvent) => void
  }>(),
  {
    iconSize: 'var(--space-5)',
    type: 'button',
    color: undefined,
    onHold: undefined,
  },
)

const emit = defineEmits<{
  click: [event: MouseEvent]
}>()

let holdTimer: ReturnType<typeof setTimeout> | null = null
let holdStart = 0
let held = false

function cancelHold() {
  if (holdTimer) clearTimeout(holdTimer)
  holdTimer = null
}

function fireHold(event: PointerEvent) {
  cancelHold()
  held = true
  props.onHold?.(event)
}

function onPointerDown(event: PointerEvent) {
  held = false
  holdStart = 0
  if (!props.onHold) return
  if (event.pointerType === 'mouse' && event.button !== 0) return
  cancelHold()
  holdStart = performance.now()
  holdTimer = setTimeout(() => fireHold(event), LONG_PRESS_MS)
}

/**
 * The timer may be cleared by pointercancel on touch —
 * so duration is checked again on click.
 */
function onClick(event: MouseEvent) {
  if (
    props.onHold &&
    !held &&
    holdStart > 0 &&
    performance.now() - holdStart >= LONG_PRESS_MS
  ) {
    fireHold(event as PointerEvent)
  }
  holdStart = 0
  if (held) {
    held = false
    event.stopPropagation()
    return
  }
  emit('click', event)
}

function onContextMenu(event: MouseEvent) {
  if (props.onHold) event.preventDefault()
}

onBeforeUnmount(cancelHold)
</script>

<template>
  <button
    :type="type"
    class="button"
    :style="{
      '--button-icon-size': iconSize,
      ...(color
        ? {
            '--button-accent-color': color,
            /* With accent, hover only colors icon/border; background stays */
            '--button-hover-bg': 'var(--color-surface)',
          }
        : {}),
    }"
    @pointerdown="onPointerDown"
    @pointerup="cancelHold"
    @pointercancel="cancelHold"
    @pointerleave="cancelHold"
    @click="onClick"
    @contextmenu="onContextMenu"
  >
    <slot />
  </button>
</template>

<style scoped>
.button {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: var(--space-2);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  transition:
    color var(--duration-fast) var(--ease-out),
    border-color var(--duration-fast) var(--ease-out),
    background var(--duration-fast) var(--ease-out);
}

@media (hover: hover) and (pointer: fine) {
  .button:hover {
    background: var(--button-hover-bg, var(--color-surface-hover));
    border-color: var(--button-accent-color, var(--color-border));
    color: var(--button-accent-color, var(--color-text));
  }
}

.button:active {
  background: var(--button-hover-bg, var(--color-surface-hover));
  border-color: var(--button-accent-color, var(--color-border));
  color: var(--button-accent-color, var(--color-text));
}

.button:focus-visible {
  outline: var(--border-width) solid var(--color-focus);
  outline-offset: var(--border-width);
}

.button:disabled {
  opacity: var(--opacity-disabled);
  cursor: wait;
}

.button[aria-pressed='true'] {
  border-color: var(--button-accent-color, var(--color-text));
  background: var(--color-surface-hover);
  color: var(--button-accent-color, var(--color-text));
}

.button :deep(svg) {
  width: var(--button-icon-size);
  height: var(--button-icon-size);
  flex-shrink: 0;
}
</style>
