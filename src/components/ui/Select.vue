<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  ref,
  useAttrs,
  useId,
  useTemplateRef,
  watch,
} from 'vue'

defineOptions({ inheritAttrs: false })

const props = defineProps<{
  options: ReadonlyArray<{ value: string; label: string }>
}>()

const model = defineModel<string>({ required: true })
const attrs = useAttrs()

const open = ref(false)
const rootRef = useTemplateRef<HTMLElement>('rootRef')
const listId = useId()

const triggerAttrs = computed(() => {
  const { class: _class, style: _style, ...rest } = attrs as Record<
    string,
    unknown
  >
  return rest
})

const selectedLabel = computed(() => {
  const match = props.options.find((option) => option.value === model.value)
  return match?.label ?? ''
})

function close() {
  open.value = false
}

function toggle() {
  open.value = !open.value
}

function pick(value: string) {
  model.value = value
  close()
}

function onDocumentPointerDown(event: PointerEvent) {
  const root = rootRef.value
  if (!root || !(event.target instanceof Node)) return
  if (!root.contains(event.target)) close()
}

function onKeydown(event: KeyboardEvent) {
  if (!open.value) return
  if (event.key === 'Escape') {
    event.preventDefault()
    event.stopPropagation()
    close()
  }
}

watch(open, async (isOpen) => {
  if (isOpen) {
    await nextTick()
    document.addEventListener('pointerdown', onDocumentPointerDown, true)
    document.addEventListener('keydown', onKeydown, true)
  } else {
    document.removeEventListener('pointerdown', onDocumentPointerDown, true)
    document.removeEventListener('keydown', onKeydown, true)
  }
})

onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', onDocumentPointerDown, true)
  document.removeEventListener('keydown', onKeydown, true)
})
</script>

<template>
  <div
    ref="rootRef"
    class="select"
    :class="[{ 'select--open': open }, attrs.class]"
    :style="attrs.style as string | Record<string, string> | undefined"
  >
    <button
      type="button"
      class="select__trigger"
      v-bind="triggerAttrs"
      :aria-expanded="open"
      :aria-controls="listId"
      aria-haspopup="listbox"
      @click="toggle"
    >
      <span class="select__value">{{ selectedLabel }}</span>
      <span class="select__chevron" aria-hidden="true" />
    </button>

    <Transition name="select-list">
      <ul
        v-if="open"
        :id="listId"
        class="select__list"
        role="listbox"
        :aria-activedescendant="`${listId}-${model}`"
      >
        <li
          v-for="option in options"
          :id="`${listId}-${option.value}`"
          :key="option.value"
          class="select__option"
          role="option"
          :aria-selected="option.value === model"
          @click="pick(option.value)"
        >
          <span class="select__option-label">{{ option.label }}</span>
          <IconsCheck
            v-if="option.value === model"
            class="select__option-check"
            aria-hidden="true"
          />
        </li>
      </ul>
    </Transition>
  </div>
</template>

<style scoped>
.select {
  position: relative;
  display: block;
  flex: 0 0 auto;
  width: auto;
  min-width: 7.5rem;
}

.select__trigger {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  width: 100%;
  min-height: var(--control-height);
  padding: var(--space-2);
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: var(--leading-normal);
  text-align: left;
  cursor: pointer;
}

@media (hover: hover) and (pointer: fine) {
  .select__trigger:hover {
    border-color: var(--color-text-muted);
  }
}

.select__trigger:focus-visible {
  outline: var(--border-width) solid var(--color-focus);
  outline-offset: var(--border-width);
}

.select__value {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select__chevron {
  flex: 0 0 auto;
  width: 0.75rem;
  height: 0.5rem;
  background: var(--color-text-muted);
  transition: transform var(--duration-fast) var(--ease-out);
  -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath fill='%23000' d='M1.4 1.2 6 5.8l4.6-4.6L12 2.6 6 8.6 0 2.6z'/%3E%3C/svg%3E")
    center / contain no-repeat;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 8'%3E%3Cpath fill='%23000' d='M1.4 1.2 6 5.8l4.6-4.6L12 2.6 6 8.6 0 2.6z'/%3E%3C/svg%3E")
    center / contain no-repeat;
}

.select--open .select__chevron {
  transform: rotate(180deg);
}

.select__list {
  position: absolute;
  top: calc(100% + var(--space-1));
  right: 0;
  left: 0;
  z-index: 2;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
  margin: 0;
  padding: var(--space-1);
  list-style: none;
  border: var(--border-width) solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  transform-origin: top center;
}

.select-list-enter-active,
.select-list-leave-active {
  transition:
    opacity var(--duration-fast) var(--ease-out),
    transform var(--duration-fast) var(--ease-out);
}

.select-list-enter-from,
.select-list-leave-to {
  opacity: 0;
  transform: translateY(calc(-1 * var(--space-1)));
}

.select__option {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  min-height: var(--control-height);
  padding: var(--space-2);
  border-radius: var(--radius-sm);
  color: var(--color-text);
  font-size: var(--text-sm);
  line-height: var(--leading-normal);
  cursor: pointer;
}

.select__option-label {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.select__option-check {
  flex: 0 0 auto;
  display: block;
  width: var(--space-4);
  height: var(--space-4);
  color: var(--color-text);
}

.select__option[aria-selected='true'] {
  background: var(--color-surface-hover);
}

@media (hover: hover) and (pointer: fine) {
  .select__option:hover {
    background: var(--color-surface-hover);
  }
}
</style>
