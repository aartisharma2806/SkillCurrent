export const TOKEN_KEY = 'skillcurrent.token'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler
}

const NO_REFRESH_PREFIXES = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/otp/',
  '/auth/config',
]

let refreshPromise: Promise<boolean> | null = null

/**
 * Deduplicated refresh request using the HttpOnly refresh cookie.
 * Concurrent 401 responses await the same rotation promise.
 */
export async function refreshAccessToken(): Promise<boolean> {
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    try {
      const response = await fetch('/api/auth/refresh', {
        method: 'POST',
        credentials: 'same-origin',
      })
      if (!response.ok) {
        if (response.status === 401) setToken(null)
        return false
      }
      const data = (await response.json()) as { access_token?: string }
      if (!data.access_token) return false
      setToken(data.access_token)
      return true
    } catch {
      return false
    } finally {
      refreshPromise = null
    }
  })()
  return refreshPromise
}

function messageFrom(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback
  const anyBody = body as Record<string, unknown>
  const detail = anyBody.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const entry = item as { loc?: unknown[]; msg?: string }
        const field = Array.isArray(entry.loc) ? entry.loc.filter((p) => p !== 'body').join('.') : ''
        return field ? `${field}: ${entry.msg ?? 'invalid'}` : entry.msg ?? 'invalid value'
      })
      .join(' · ')
  }
  return fallback
}

function parseJsonSafe(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

const TRANSIENT_STATUSES = new Set([502, 503, 504])
const GET_RETRY_DELAYS_MS = [600, 1800, 4000]

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms)
  })
}

export async function api<T>(
  path: string,
  options: RequestInit = {},
  _retried = false,
  _attempt = 0,
): Promise<T> {
  const method = (options.method ?? 'GET').toUpperCase()
  const isSafeGet = method === 'GET' || method === 'HEAD'
  const headers = new Headers(options.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json')
  }

  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      ...options,
      headers,
      credentials: 'same-origin',
    })
  } catch {
    if (isSafeGet && _attempt < GET_RETRY_DELAYS_MS.length) {
      await sleep(GET_RETRY_DELAYS_MS[_attempt])
      return api<T>(path, options, _retried, _attempt + 1)
    }
    throw new ApiError('Unable to reach the server. Please check your connection and try again.', 0)
  }

  if (isSafeGet && TRANSIENT_STATUSES.has(response.status) && _attempt < GET_RETRY_DELAYS_MS.length) {
    await sleep(GET_RETRY_DELAYS_MS[_attempt])
    return api<T>(path, options, _retried, _attempt + 1)
  }

  const canRefresh = !_retried && !NO_REFRESH_PREFIXES.some((prefix) => path.startsWith(prefix))
  if (response.status === 401 && canRefresh) {
    const refreshed = await refreshAccessToken()
    if (refreshed) {
      return api<T>(path, options, true)
    }
    setToken(null)
    unauthorizedHandler?.()
  } else if (response.status === 401 && !NO_REFRESH_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    setToken(null)
    unauthorizedHandler?.()
  }

  if (response.status === 204) return undefined as T
  const text = await response.text()
  const body = parseJsonSafe(text)
  if (!response.ok) {
    const fallback =
      response.status >= 500
        ? 'The server ran into an error. Please try again in a moment.'
        : response.statusText || `Request failed (${response.status})`
    throw new ApiError(messageFrom(body, fallback), response.status)
  }
  return body as T
}

export const get = <T,>(path: string) => api<T>(path)
export const post = <T,>(path: string, body?: unknown) =>
  api<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
export const patch = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: 'PATCH', body: JSON.stringify(body) })
export const del = <T,>(path: string) => api<T>(path, { method: 'DELETE' })

export function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  })
  const text = search.toString()
  return text ? `?${text}` : ''
}
