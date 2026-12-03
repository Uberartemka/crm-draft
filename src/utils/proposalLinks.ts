/** Счёт и КП открываются без заголовка авторизации — сервер пускает по токену. */

export function proposalDocUrl(id: number, kind: 'invoice' | 'factura', token?: string): string {
  return `/api/proposals/${id}/${kind}.html?t=${encodeURIComponent(token ?? '')}`
}

export type ClientDocKind = 'invoice' | 'kp'

function clientOrigin(): string {
  if (typeof window === 'undefined') return ''
  const host = window.location.hostname
  if (host === 'localhost' || host === '127.0.0.1') return window.location.origin
  return `${window.location.protocol}//${window.location.host}`
}

export function staffDocumentPath(id: number, doc?: ClientDocKind): string {
  const params = new URLSearchParams()
  if (doc) params.set('doc', doc)
  const origin = clientOrigin()
  if (origin) params.set('origin', origin)
  const query = params.toString()
  return `/api/proposals/${id}/document${query ? `?${query}` : ''}`
}

export function proposalClientUrl(id: number, kind: ClientDocKind, token?: string, origin?: string): string {
  const base = origin ?? clientOrigin()
  return `${base}/kp/${id}?doc=${kind}&t=${encodeURIComponent(token ?? '')}`
}
