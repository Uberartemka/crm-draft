<script setup lang="ts">
import { computed } from 'vue'
import { avatarOf } from '../data/avatar'
import { managerById, managerTone, type ManagerId } from '../data/mock'

const props = defineProps<{ id: ManagerId; size?: number }>()
const person = computed(() => managerById(props.id))
const photo = computed(() => avatarOf(props.id))
const tone = computed(() => managerTone[props.id])
const px = computed(() => `${props.size ?? 32}px`)
</script>

<template>
  <span class="ava" :style="{ width: px, height: px, background: tone.bg, color: tone.fg, fontSize: props.size && props.size > 40 ? '18px' : '11px' }">
    <img v-if="photo" :src="photo" alt="" />
    <template v-else>{{ person.initials }}</template>
  </span>
</template>

<style scoped>
.ava {
  display: inline-grid;
  place-items: center;
  border-radius: 50%;
  font-weight: 800;
  overflow: hidden;
  flex: 0 0 auto;
}
img { width: 100%; height: 100%; object-fit: cover; }
</style>
