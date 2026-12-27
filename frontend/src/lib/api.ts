export const TOKEN_KEY = 'skillcurrent.token'
export const USER_CACHE_KEY = 'skillcurrent.user'
export const SESSION_HINT_COOKIE = 'skillcurrent_has_session'

/**
 * Returns true when the non-sensitive companion cookie set alongside the HttpOnly
 * refresh cookie indicates an active refresh session exists on this browser.
 */
export function hasRefreshCookieHint(): boolean {
  if (typeof document === 'undefined' || !document.cookie) return false
  return document.cookie
    .split(';')
    .some((part) => part.trim() === `${SESSION_HINT_COOKIE}=1`)
}

export type RefreshResult = 'ok' | 'unauthorized' | 'transient'

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY)
  } catch {
    return null
  }
}

let authGeneration = 0

export function setToken(token: string | null) {
  const prev = getToken()
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token)
    else localStorage.removeItem(TOKEN_KEY)
  } catch {
    // Ignore storage errors in restricted browsing modes.
  }
  if (prev !== token) {
    authGeneration += 1
  }
}

export function getCachedUser<T>(): T | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY)
    return raw ? (JSON.parse(raw) as T) : null
  } catch {
    return null
  }
}

export function setCachedUser(user: unknown | null) {
  try {
    if (user) localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user))
    else localStorage.removeItem(USER_CACHE_KEY)
  } catch {
    // Ignore storage errors.
  }
}

type UnauthorizedHandler = () => void
type RecoveryHandler = () => Promise<RefreshResult>

let unauthorizedHandler: UnauthorizedHandler | null = null
let recoveryHandler: RecoveryHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null) {
  unauthorizedHandler = handler
}

export function setSupabaseRecoveryHandler(handler: RecoveryHandler | null) {
  recoveryHandler = handler
}

const NO_REFRESH_PREFIXES = [
  '/auth/login',
  '/auth/register',
  '/auth/refresh',
  '/auth/logout',
  '/auth/otp/',
  '/auth/config',
  '/auth/supabase/session',
]

let refreshPromise: Promise<RefreshResult> | null = null

async function executeRefreshRequest(sentToken?: string | null): Promise<RefreshResult> {
  // Another tab or call may have already rotated the cookie and written a fresh access token while we waited for the lock.
  const current = getToken()
  if (sentToken !== undefined && current && current !== sentToken) {
    return 'ok'
  }
  const generationAtStart = authGeneration
  try {
    const response = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'include',
    })
    if (!response.ok) {
      if (response.status === 401 || response.status === 403) {
        // Never overwrite a newer login or logout that finished while this refresh was in flight.
        if (authGeneration !== generationAtStart) {
          return getToken() ? 'ok' : 'unauthorized'
        }
        if (recoveryHandler) {
          const recovered = await recoveryHandler()
          if (recovered !== 'unauthorized') {
            return recovered
          }
        }
        if (authGeneration !== generationAtStart) {
          return getToken() ? 'ok' : 'unauthorized'
        }
        setToken(null)
        return 'unauthorized'
      }
      // 500, 502, 503, 504 etc. are transient server errors — keep the existing session intact.
      return 'transient'
    }
    const text = await response.text()
    const data = parseJsonSafe(text) as { access_token?: string } | null
    if (!data?.access_token) {
      return 'transient'
    }
    // If the user logged out or logged in again while this refresh was in flight, do not clobber the newer state.
    if (authGeneration !== generationAtStart) {
      return getToken() ? 'ok' : 'unauthorized'
    }
    setToken(data.access_token)
    return 'ok'
  } catch {
    // Network drop / offline — do not clear tokens or log the user out.
    return 'transient'
  }
}

/**
 * Single-flight refresh using the HttpOnly refresh cookie.
 * Serializes concurrent calls in-tab and (where supported) across browser tabs via Web Locks
 * so simultaneous requests cannot invalidate a rotating refresh cookie.
 */
export async function refreshAccessToken(sentToken?: string | null): Promise<RefreshResult> {
  if (sentToken !== undefined) {
    const latest = getToken()
    if (latest && latest !== sentToken) {
      return 'ok'
    }
  }
  if (refreshPromise) return refreshPromise
  refreshPromise = (async () => {
    try {
      const locks = typeof navigator !== 'undefined' ? (navigator as Navigator & { locks?: LockManager }).locks : undefined
      if (locks?.request) {
        return await locks.request('skillcurrent-auth-refresh', () => executeRefreshRequest(sentToken))
      }
      return await executeRefreshRequest(sentToken)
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
      credentials: 'include',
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

  const isAuthBypass = NO_REFRESH_PREFIXES.some((prefix) => path.startsWith(prefix))
  if (response.status === 401 && !isAuthBypass) {
    if (!_retried) {
      const refreshStatus = await refreshAccessToken(token)
      if (refreshStatus === 'ok') {
        return api<T>(path, options, true)
      }
      if (refreshStatus === 'transient') {
        // Temporary network/server failure during refresh — preserve the session and report retryable error.
        throw new ApiError('Temporarily unable to verify your session. Please try again in a moment.', 503)
      }
      const latest = getToken()
      if (!latest || latest === token) {
        setToken(null)
        setCachedUser(null)
        unauthorizedHandler?.()
      }
    } else {
      const latest = getToken()
      if (!latest || latest === token) {
        setToken(null)
        setCachedUser(null)
        unauthorizedHandler?.()
      }
    }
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
export const put = <T,>(path: string, body: unknown) =>
  api<T>(path, { method: 'PUT', body: JSON.stringify(body) })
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
