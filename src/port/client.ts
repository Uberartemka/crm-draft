import axios, { AxiosError, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'

/** Тот же ключ, что у боевого фронта (src/api/client.ts). */
export const TOKEN_KEY = 'ksvrn_token'

/**
 * Боевой клиент ходит на тот же origin (/api проксирует nginx).
 * Черновик: VITE_API_BASE_URL, иначе относительный /api (на Vercel его
 * переписывает vercel.json на https://crmdot.ru).
 */
export const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  timeout: 30000,
})

api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

api.interceptors.response.use(
  (response: AxiosResponse) => response,
  (error: AxiosError) => Promise.reject(error),
)
