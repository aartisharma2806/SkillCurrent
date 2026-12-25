import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { AuthConfig } from './types'

type CapturedAuthError = {
  status: number
  code?: string
  message: string
  at: number
}

const ERROR_TTL_MS = 30_000
const capturedAuthErrors = new Map<string, CapturedAuthError>()

let cachedClient: SupabaseClient | null = null
let cachedKey = ''

function isOpaqueErrorMessage(message: string | undefined): boolean {
  if (!message) return true
  const trimmed = message.trim()
  return trimmed === '' || trimmed === '{}' || trimmed === '[]' || trimmed === 'null'
}

function parseAuthErrorBody(data: unknown): { code?: string; message?: string } {
  if (!data || typeof data !== 'object') return {}
  const record = data as Record<string, unknown>
  const code =
    typeof record.code === 'string'
      ? record.code
      : typeof record.error_code === 'string'
        ? record.error_code
        : undefined
  for (const field of ['msg', 'message', 'error_description', 'error'] as const) {
    const val = record[field]
    if (typeof val === 'string' && val.trim() && val.trim() !== '{}') {
      return { code, message: val.trim() }
    }
  }
  return { code }
}

/**
 * Resolve a meaningful error message for a failed Supabase Auth call.
 * `@supabase/auth-js` turns HTTP 500/502/503/504 responses into `AuthRetryableFetchError('{}')`
 * without reading the JSON body, so this recovers the real message captured by our fetch wrapper.
 */
export function resolveSupabaseErrorMessage(
  endpointPath: string,
  error: { message?: string; status?: number } | null | undefined,
  fallback: string,
): string {
  const captured = capturedAuthErrors.get(endpointPath)
  if (captured) {
    capturedAuthErrors.delete(endpointPath)
  }
  if (!isOpaqueErrorMessage(error?.message)) {
    return error!.message!.trim()
  }
  if (captured && Date.now() - captured.at <= ERROR_TTL_MS && !isOpaqueErrorMessage(captured.message)) {
    return captured.message
  }
  if ((error?.status ?? 0) >= 500 || (captured?.status ?? 0) >= 500) {
    return 'The authentication service returned a server error. Please try again shortly.'
  }
  return fallback
}

function createAuthErrorCapturingFetch(supabaseUrl: string): typeof fetch {
  const authPrefix = `${supabaseUrl}/auth/v1/`
  return async (input: RequestInfo | URL, init?: RequestInit) => {
    const rawUrl = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
    const isAuthRequest = rawUrl.startsWith(authPrefix)
    let endpointPath = ''
    if (isAuthRequest) {
      try {
        endpointPath = new URL(rawUrl).pathname
      } catch {
        endpointPath = ''
      }
    }

    let response: Response
    try {
      response = await fetch(input, init)
    } catch (err) {
      if (endpointPath) capturedAuthErrors.delete(endpointPath)
      throw err
    }

    if (endpointPath) {
      if (response.ok) {
        capturedAuthErrors.delete(endpointPath)
      } else {
        // Clone without modifying the Response so auth-js preserves its 5xx non-invalidation logic.
        try {
          const text = await response.clone().text()
          const parsed = text ? (JSON.parse(text) as unknown) : null
          const { code, message } = parseAuthErrorBody(parsed)
          if (message) {
            capturedAuthErrors.set(endpointPath, {
              status: response.status,
              code,
              message,
              at: Date.now(),
            })
          } else {
            capturedAuthErrors.set(endpointPath, {
              status: response.status,
              code,
              message: response.statusText || '',
              at: Date.now(),
            })
          }
        } catch {
          capturedAuthErrors.set(endpointPath, {
            status: response.status,
            message: response.statusText || '',
            at: Date.now(),
          })
        }
      }
    }

    return response
  }
}

/**
 * Lazily initialize the browser Supabase client using the public URL +
 * publishable key from Vite env vars or backend `/api/auth/config`.
 * Never pass a secret / service_role key to this client.
 */
export function getSupabaseClient(config?: AuthConfig | null): SupabaseClient | null {
  const envUrl = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim() || ''
  const envKey = (import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined)?.trim() || ''

  const url = (envUrl || config?.supabase_url || '').replace(/\/+$/, '')
  const key = envKey || config?.supabase_publishable_key || ''

  if (!url || !key || key.startsWith('sb_secret_')) return null

  const signature = `${url}|${key}`
  if (cachedClient && cachedKey === signature) return cachedClient

  cachedClient = createClient(url, key, {
    global: {
      fetch: createAuthErrorCapturingFetch(url),
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: true,
    },
  })
  cachedKey = signature
  return cachedClient
}
