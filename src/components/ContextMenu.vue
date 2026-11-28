<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import { activateContextItem, contextMenu } from '../composables/contextMenu'
import { useOverlay } from '../composables/overlay'

useOverlay(() => contextMenu.open)

const root = ref<HTMLElement | null>(null)
const left = ref(0)
const top = ref(0)

watch(
  () => contextMenu.open,
  async (open) => {
    if (!open) return
    left.value = contextMenu.x
    top.value = contextMenu.y
    await nextTick()
    const el = root.value
    if (!el) return
    const rect = el.getBoundingClientRect()
    const pad = 8
    if (left.value + rect.width > window.innerWidth - pad) left.value = Math.max(pad, window.innerWidth - rect.width - pad)
    if (top.value + rect.height > window.innerHeight - pad) top.value = Math.max(pad, window.innerHeight - rect.height - pad)
    el.focus({ preventScroll: true })
  },
)
</script>

<template>
  <div
    v-if="contextMenu.open"
    id="app-context-menu"
    ref="root"
    class="ctx-menu glass"
    role="menu"
    aria-label="Контекстное меню"
    tabindex="-1"
    :style="{ left: `${left}px`, top: `${top}px` }"
  >
    <button
      v-for="(item, index) in contextMenu.items"
      :key="item.id"
      type="button"
      role="menuitem"
      class="item"
      :class="{ on: contextMenu.active === index, danger: item.danger }"
      :tabindex="contextMenu.active === index ? 0 : -1"
      @mouseenter="contextMenu.active = index"
      @click="activateContextItem(index)"
    >{{ item.label }}</button>
  </div>
</template>

<style scoped>
.ctx-menu {
  position: fixed;
  z-index: 90;
  min-width: 220px;
  padding: 6px;
  border-radius: 16px;
  display: flex;
  flex-direction: column;
  background: color-mix(in srgb, var(--lead-bg) 82%, transparent);
}
.item {
  border: 0;
  background: transparent;
  color: var(--ink);
  text-align: left;
  border-radius: 10px;
  padding: 8px 10px;
  font-weight: 650;
}
.item.on, .item:hover { background: color-mix(in srgb, var(--accent) 14%, transparent); }
.item.danger { color: #9a3d3d; }
</style>
