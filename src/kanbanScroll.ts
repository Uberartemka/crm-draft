export function markScrolling(event: Event): void {
  const el = event.currentTarget
  if (!(el instanceof HTMLElement)) return
  el.classList.add('scrolling')
  const prev = Number(el.dataset.scrollTimer || 0)
  window.clearTimeout(prev)
  el.dataset.scrollTimer = String(window.setTimeout(() => el.classList.remove('scrolling'), 700))
}
