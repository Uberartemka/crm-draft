/** Демо без сервера: VITE_USE_MOCKS=true или ?mock=1 в адресе. */
export function isMockMode(): boolean {
  if (import.meta.env.VITE_USE_MOCKS === 'true') return true
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('mock') === '1'
}
