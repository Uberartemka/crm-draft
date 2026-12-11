<script setup lang="ts">
import { useMotionValue, useMotionValueEvent, useReducedMotion, useSpring } from 'motion-v'
import { ref, watch } from 'vue'

const props = withDefaults(defineProps<{ value: number; digits?: number }>(), { digits: 0 })
const reduce = useReducedMotion()
const source = useMotionValue(0)
const spring = useSpring(source, { stiffness: 90, damping: 18, mass: 0.7 })
const text = ref('0')

function render(value: number) {
  text.value = new Intl.NumberFormat('ru-RU', {
    minimumFractionDigits: props.digits,
    maximumFractionDigits: props.digits,
  }).format(value)
}

useMotionValueEvent(spring, 'change', (latest) => {
  if (!reduce.value) render(Number(latest))
})

watch(
  () => props.value,
  (value) => {
    if (reduce.value) {
      source.set(value)
      render(value)
      return
    }
    source.set(value)
  },
  { immediate: true },
)
</script>

<template>
  <span>{{ text }}</span>
</template>
