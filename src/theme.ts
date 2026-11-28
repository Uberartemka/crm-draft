import { ref } from 'vue'

export const modes = [
  { id: 'light', name: 'Светлая облачная', hint: 'небо и жемчуг' },
  { id: 'dark', name: 'Тёмная ночная', hint: 'глубокая синева' },
] as const

export const accents = [
  { id: 'ocean', name: 'Океан', hint: 'мягкий синий', swatch: '#2c6eaf' },
  { id: 'ember', name: 'Рассвет', hint: 'персик, как жар', swatch: '#d4653a' },
  { id: 'teal', name: 'Мята', hint: 'бирюза', swatch: '#0f7a68' },
  { id: 'forest', name: 'Лес', hint: 'зелень Fernly', swatch: '#1d7347' },
] as const

export type ModeId = (typeof modes)[number]['id']
export type AccentId = (typeof accents)[number]['id']

const MODE_KEY = 'ks-mode'
const ACCENT_KEY = 'ks-accent'

function isMode(value: string | null): value is ModeId {
  return modes.some((item) => item.id === value)
}

function isAccent(value: string | null): value is AccentId {
  return accents.some((item) => item.id === value)
}

export const mode = ref<ModeId>('light')
export const accent = ref<AccentId>('ocean')

export function applyTheme(nextMode: ModeId, nextAccent: AccentId): void {
  mode.value = nextMode
  accent.value = nextAccent
  document.documentElement.dataset.mode = nextMode
  document.documentElement.dataset.accent = nextAccent
  localStorage.setItem(MODE_KEY, nextMode)
  localStorage.setItem(ACCENT_KEY, nextAccent)
}

export function initTheme(): void {
  const savedMode = localStorage.getItem(MODE_KEY)
  const savedAccent = localStorage.getItem(ACCENT_KEY)
  applyTheme(isMode(savedMode) ? savedMode : 'light', isAccent(savedAccent) ? savedAccent : 'ocean')
}
