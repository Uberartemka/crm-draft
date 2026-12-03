import { computed, onBeforeUnmount, ref, watch, type WatchSource } from 'vue'

/** Shared with the lead-card grow-out. CSS uses the same numbers. */
export const overlayDuration = 0.22
export const overlayEase = [0.22, 1, 0.36, 1] as const

export type OverlayKind = 'modal' | 'rail'

interface Entry {
  id: number
  kind: OverlayKind
}

const stack = ref<Entry[]>([])
let seq = 0

export const overlayOpen = computed(() => stack.value.length > 0)
export const overlayKind = computed<OverlayKind | ''>(() => {
  if (stack.value.some((item) => item.kind === 'modal')) return 'modal'
  if (stack.value.length) return 'rail'
  return ''
})

export function pushOverlay(kind: OverlayKind = 'modal'): number {
  const id = ++seq
  stack.value = [...stack.value, { id, kind }]
  return id
}

export function popOverlay(id: number): void {
  if (!id) return
  stack.value = stack.value.filter((item) => item.id !== id)
}

export function useOverlay(source: WatchSource<boolean>, kind: OverlayKind = 'modal'): void {
  let id = 0
  const stop = watch(source, (value) => {
    if (value && !id) id = pushOverlay(kind)
    else if (!value && id) {
      popOverlay(id)
      id = 0
    }
  }, { immediate: true })
  onBeforeUnmount(() => {
    stop()
    if (id) popOverlay(id)
  })
}
