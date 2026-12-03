import { hasDemoSession } from './session'

/** Демо-сессия, VITE_USE_MOCKS=true или ?mock=1 — без боевого токена. */
export function isMockMode(): boolean {
  if (hasDemoSession()) return true
  if (import.meta.env.VITE_USE_MOCKS === 'true') return true
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('mock') === '1'
}
