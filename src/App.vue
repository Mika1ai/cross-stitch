<script setup lang="ts">
import { ref } from 'vue'
import { storeToRefs } from 'pinia'
import { useAuthStore } from './stores/auth'

const auth = useAuthStore()
const { ready } = storeToRefs(auth)

/** While a page transition runs, clip the viewport so the scrollbar does not flash. */
const pageTransitioning = ref(false)

function onPageTransitionStart() {
  pageTransitioning.value = true
  document.documentElement.style.overflow = 'hidden'
}

function onPageTransitionEnd() {
  pageTransitioning.value = false
  document.documentElement.style.overflow = ''
}
</script>

<template>
  <div
    class="app-root"
    :data-page-transition="pageTransitioning ? '' : undefined"
  >
    <!-- TEMP: iOS standalone status-bar blur experiment — remove if useless. -->
    <div class="ios-top-blur-fix" aria-hidden="true" />
    <div v-if="!ready" class="app-boot" aria-busy="true">
      <UiLoading />
    </div>
    <RouterView v-else v-slot="{ Component, route }">
      <Transition
        name="page"
        mode="out-in"
        @before-enter="onPageTransitionStart"
        @before-leave="onPageTransitionStart"
        @after-enter="onPageTransitionEnd"
      >
        <component :is="Component" :key="route.path" />
      </Transition>
    </RouterView>
  </div>
</template>

<style scoped>
.app-root {
  min-height: 100svh;
}

.app-root[data-page-transition] {
  height: 100svh;
  overflow: hidden;
}

.app-boot {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 100svh;
  background: var(--color-bg);
}

/* TEMP: WebKit paint nudge for frosted status bar in standalone PWA. */
@media (display-mode: standalone) {
  .ios-top-blur-fix {
    position: fixed;
    top: 0;
    left: 0;
    right: 0;
    height: 11px;
    z-index: 999999;
    pointer-events: none;
    background-color: var(--color-bg);
    -webkit-background-clip: text;
    background-clip: text;
  }
}
</style>

<style>
.page-enter-active,
.page-leave-active {
  transition:
    opacity var(--duration-normal) var(--ease-out),
    transform var(--duration-normal) var(--ease-out);
}

.page-enter-from,
.page-leave-to {
  opacity: 0;
  transform: translateY(var(--space-2));
}

@media (prefers-reduced-motion: reduce) {
  .page-enter-active,
  .page-leave-active {
    transition: none;
  }
}
</style>
