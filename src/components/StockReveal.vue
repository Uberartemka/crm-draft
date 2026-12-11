<script setup lang="ts">
import { onMounted, onBeforeUnmount, ref } from 'vue'
const el = ref<HTMLElement>(), shown = ref(false)
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!el.value || !('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    shown.value = true
    return
  }
  observer = new IntersectionObserver(([entry]) => {
    if (entry?.isIntersecting) { shown.value = true; observer?.disconnect() }
  }, {threshold: .15})
  observer.observe(el.value)
})
onBeforeUnmount(() => observer?.disconnect())
</script>
<template><section ref="el" :class="{revealed:shown}"><slot :shown="shown"/></section></template>
