import { computed, readonly, ref } from 'vue'

const openCount = ref(0)

/** Account for opening a modal / dialog (UiModal, ConfirmDialog, …). */
export function acquireModalOpen() {
  openCount.value += 1
}

/** Account for close; counter does not go below zero. */
export function releaseModalOpen() {
  openCount.value = Math.max(0, openCount.value - 1)
}

export const openModalCount = readonly(openCount)

export const hasOpenModal = computed(() => openCount.value > 0)
