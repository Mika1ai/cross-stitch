<script setup lang="ts">
defineOptions({ inheritAttrs: false })

withDefaults(
  defineProps<{
    /** Border and checkmark color when selected. */
    color?: string
    /** Mark when selected: check or cross. */
    mark?: 'check' | 'cross'
  }>(),
  {
    color: undefined,
    mark: 'check',
  },
)

const model = defineModel<boolean>({ default: false })
</script>

<template>
  <div class="checkbox-wrap">
    <button
      type="button"
      class="checkbox"
      role="checkbox"
      v-bind="$attrs"
      :aria-checked="model"
      :style="
        color
          ? { '--checkbox-active-color': color }
          : undefined
      "
      @click="model = !model"
    >
      <template v-if="model">
        <IconsClose
          v-if="mark === 'cross'"
          class="checkbox__mark"
          aria-hidden="true"
        />
        <IconsCheck v-else class="checkbox__mark" aria-hidden="true" />
      </template>
    </button>
  </div>
</template>

<style scoped>
.checkbox-wrap {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: var(--control-height);
}

.checkbox {
  position: relative;
  display: inline-block;
  width: var(--space-5);
  height: var(--space-5);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-sm);
  background: var(--color-surface);
  color: var(--color-surface);
  overflow: hidden;
}

@media (hover: hover) and (pointer: fine) {
  .checkbox:hover {
    border-color: var(--color-text-muted);
  }
}

.checkbox:focus-visible {
  outline: var(--border-width) solid var(--color-focus);
  outline-offset: var(--border-width);
}

.checkbox[aria-checked='true'] {
  border-color: var(--checkbox-active-color, var(--color-text));
  background: var(--checkbox-active-color, var(--color-text));
}

.checkbox__mark {
  position: absolute;
  top: 50%;
  left: 50%;
  display: block;
  width: var(--space-5);
  height: var(--space-5);
  /* otherwise reset `svg { max-width: 100% }` squeezes to content-box inside the border */
  max-width: none;
  /* not grid safe-center: otherwise an oversized svg shifts right/down */
  transform: translate(-50%, -50%);
}
</style>
