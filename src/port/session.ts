import { reactive } from 'vue'
import { authApi } from './api'
import { TOKEN_KEY } from './client'
import type { User } from './types'

const DEMO_FLAG = 'ks-demo'
const DEMO_EMAIL = 'ks-demo-email'

function readDemo(): { demo: boolean; demoEmail: string } {
  if (typeof localStorage === 'undefined') return { demo: false, demoEmail: '' }
  return {
    demo: localStorage.getItem(DEMO_FLAG) === '1',
    demoEmail: localStorage.getItem(DEMO_EMAIL) || '',
  }
}

const storedDemo = readDemo()

/** Та же схема, что Pinia useAuthStore в src/stores/auth.ts: Bearer ksvrn_token. */
export const session = reactive({
  user: null as User | null,
  token: typeof localStorage === 'undefined' ? null : localStorage.getItem(TOKEN_KEY),
  ready: false,
  error: '',
  demo: storedDemo.demo,
  demoEmail: storedDemo.demoEmail,
})

export function isSignedIn(): boolean {
  return Boolean(session.token && session.user)
}

export function hasDemoSession(): boolean {
  return session.demo
}

/** Демо-вход: без запроса и без сохранения пароля. */
export function demoLogin(email: string): void {
  const value = email.trim()
  session.demo = true
  session.demoEmail = value
  session.token = null
  session.user = null
  localStorage.setItem(DEMO_FLAG, '1')
  localStorage.setItem(DEMO_EMAIL, value)
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem('ksvrn_user')
}

export async function login(username: string, password: string): Promise<void> {
  const { data } = await authApi.login(username, password)
  session.token = data.token
  session.user = data.user
  session.error = ''
  localStorage.setItem(TOKEN_KEY, data.token)
  localStorage.setItem('ksvrn_user', JSON.stringify(data.user))
}

export async function fetchMe(): Promise<void> {
  if (!session.token) {
    session.ready = true
    return
  }
  try {
    const { data } = await authApi.me()
    session.user = data
    localStorage.setItem('ksvrn_user', JSON.stringify(data))
  } catch (error: unknown) {
    const status = (error as { response?: { status?: number } }).response?.status
    if (status === 401) {
      await logout()
    } else {
      const saved = localStorage.getItem('ksvrn_user')
      if (saved) {
        try { session.user = JSON.parse(saved) as User } catch { /* ignore */ }
      }
    }
  } finally {
    session.ready = true
  }
}

export async function logout(): Promise<void> {
  if (session.token) {
    try { await authApi.logout() } catch { /* сеть или уже 401 */ }
  }
  session.user = null
  session.token = null
  session.demo = false
  session.demoEmail = ''
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem('ksvrn_user')
  localStorage.removeItem(DEMO_FLAG)
  localStorage.removeItem(DEMO_EMAIL)
}
