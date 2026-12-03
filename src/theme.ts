import { ref } from 'vue'

export const modes = [
  { id: 'light', name: 'Светлая облачная', hint: 'небо и жемчуг' },
  { id: 'dark', name: 'Тёмная ночная', hint: 'глубокая синева' },
] as const

export const accents = [
  { id: 'forest', name: 'Лес', hint: 'зелень Fernly', swatch: '#1d7347' },
] as const

export type ModeId = (typeof modes)[number]['id']
export type AccentId = (typeof accents)[number]['id']

const MODE_KEY = 'ks-mode'
const ACCENT_KEY = 'ks-accent'

function isMode(value: string | null): value is ModeId {
  return modes.some((item) => item.id === value)
}

export const mode = ref<ModeId>('light')
export const accent = ref<AccentId>('forest')

export function applyTheme(nextMode: ModeId, _nextAccent: AccentId = 'forest'): void {
  mode.value = nextMode
  accent.value = 'forest'
  document.documentElement.dataset.mode = nextMode
  document.documentElement.dataset.accent = 'forest'
  localStorage.setItem(MODE_KEY, nextMode)
  localStorage.setItem(ACCENT_KEY, 'forest')
}

export function initTheme(): void {
  const savedMode = localStorage.getItem(MODE_KEY)
  const savedAccent = localStorage.getItem(ACCENT_KEY)
  if (savedAccent !== 'forest') localStorage.setItem(ACCENT_KEY, 'forest')
  applyTheme(isMode(savedMode) ? savedMode : 'light', 'forest')
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      document.documentElement.classList.add('theme-ready')
    })
  })
}
