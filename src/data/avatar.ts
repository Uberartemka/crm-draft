import { reactive } from 'vue'
import type { ManagerId } from './mock'

const KEY = 'ks-avatar-demo'

function read(): Partial<Record<ManagerId, string>> {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? (JSON.parse(raw) as Partial<Record<ManagerId, string>>) : {}
  } catch {
    return {}
  }
}

export const avatars = reactive(read())

export function avatarOf(id: ManagerId): string {
  return avatars[id] || ''
}

export function saveAvatar(id: ManagerId, dataUrl: string): void {
  avatars[id] = dataUrl
  localStorage.setItem(KEY, JSON.stringify(avatars))
}

export function clearAvatar(id: ManagerId): void {
  delete avatars[id]
  localStorage.setItem(KEY, JSON.stringify(avatars))
}
