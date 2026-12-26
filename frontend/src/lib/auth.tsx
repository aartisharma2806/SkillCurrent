import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ApiError,
  get,
  getCachedUser,
  getToken,
  hasRefreshCookieHint,
  post,
  refreshAccessToken,
  setCachedUser,
  setSupabaseRecoveryHandler,
  setToken,
  setUnauthorizedHandler,
  TOKEN_KEY,
  type RefreshResult,
} from './api'
import {
  readPendingProfile,
  savePendingProfile,
  setPendingEmail,
  setResetEmail,
  type PendingProfile,
} from './authStorage'
import { friendlyOtpError } from './emailMask'
import { getSupabaseClient, resolveSupabaseErrorMessage } from './supabase'
import type { AuthConfig, TokenResponse, User } from './types'

const TRANSIENT_REFRESH_BACKOFF_MS = [15_000, 30_000, 60_000, 120_000]

function toSupabaseApiError(
  endpointPath: string,
  error: { message?: string; status?: number } | null | undefined,
  fallbackStatus: number,
  fallbackMessage: string,
): ApiError {
  const status = error?.status ?? fallbackStatus
  const raw = resolveSupabaseErrorMessage(endpointPath, error, fallbackMessage)
  return new ApiError(friendlyOtpError(raw, status), status)
}

function logAuthEvent(event: string, detail?: Record<string, string | number | boolean>) {
  if (typeof console === 'undefined') return
  // Never log passwords, access tokens, refresh tokens, cookies, emails, or secret keys.
  if (detail) console.info(`[auth] ${event}`, detail)
  else console.info(`[auth] ${event}`)
}

type RegisterResult = {
  requiresOtp: boolean
  email: string
  otpSent: boolean
}

type AuthState = {
  user: User | null
  loading: boolean
  sessionExpired: boolean
  authConfig: AuthConfig
  login: (email: string, password: string) => Promise<void>
  register: (payload: Record<string, unknown>) => Promise<RegisterResult>
  sendOtp: (email: string) => Promise<void>
  resendSignupOtp: (email: string) => Promise<void>
  verifyOtp: (email: string, token: string) => Promise<void>
  requestPasswordReset: (email: string) => Promise<void>
  verifyRecoveryOtp: (email: string, token: string) => Promise<void>
  updatePassword: (newPassword: string) => Promise<void>
  hasRecoverySession: () => Promise<boolean>
  logout: () => void
  refresh: () => Promise<void>
  setUser: (user: User | null) => void
}

const AuthContext = createContext<AuthState | null>(null)

function readJwtExpiryMs(token: string | null): number | null {
  if (!token) return null
  try {
    const parts = token.split('.')
    if (parts.length !== 3) return null
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64)) as { exp?: unknown }
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(() => (getToken() ? getCachedUser<User>() : null))
  const [loading, setLoading] = useState(true)
  const [sessionExpired, setSessionExpired] = useState(false)
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    otp_enabled: false,
    otp_required: false,
    provider: null,
  })
  const timerRef = useRef<number | null>(null)
  const transientAttemptRef = useRef(0)
  const userRef = useRef<User | null>(user)
  const configRef = useRef<AuthConfig>(authConfig)
  configRef.current = authConfig
  userRef.current = user

  const nextTransientDelay = useCallback(() => {
    const idx = Math.min(transientAttemptRef.current, TRANSIENT_REFRESH_BACKOFF_MS.length - 1)
    transientAttemptRef.current += 1
    return TRANSIENT_REFRESH_BACKOFF_MS[idx]
  }, [])

  const setUser = useCallback((next: User | null) => {
    setUserState(next)
    setCachedUser(next)
    if (next) {
      setSessionExpired(false)
      transientAttemptRef.current = 0
    }
  }, [])

  const clearRefreshTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const scheduleProactiveRefresh = useCallback(
    (overrideDelayMs?: number) => {
      clearRefreshTimer()
      const expMs = readJwtExpiryMs(getToken())
      if (!expMs && overrideDelayMs === undefined) return
      const delayMs =
        overrideDelayMs ?? Math.max(30_000, (expMs as number) - Date.now() - 120_000)
      timerRef.current = window.setTimeout(() => {
        void refreshAccessToken().then((result) => {
          logAuthEvent('proactive_refresh', { result })
          if (result === 'ok') {
            transientAttemptRef.current = 0
            scheduleProactiveRefresh()
          } else if (result === 'transient') {
            // Transient outage / ECONNREFUSED / offline — keep session alive and back off smoothly.
            scheduleProactiveRefresh(nextTransientDelay())
          } else {
            // Genuinely expired or revoked session.
            logAuthEvent('session_invalidated', { reason: 'proactive_refresh_unauthorized' })
            clearRefreshTimer()
            if (userRef.current) setSessionExpired(true)
            setToken(null)
            setUser(null)
          }
        })
      }, delayMs)
    },
    [clearRefreshTimer, nextTransientDelay, setUser],
  )

  useEffect(() => {
    setUnauthorizedHandler(() => {
      logAuthEvent('session_invalidated', { reason: 'api_unauthorized' })
      clearRefreshTimer()
      if (userRef.current || getCachedUser<User>()) {
        setSessionExpired(true)
      }
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [clearRefreshTimer, setUser])

  const loadConfig = useCallback(async (): Promise<AuthConfig> => {
    try {
      const cfg = await get<AuthConfig>('/auth/config')
      setAuthConfig(cfg)
      configRef.current = cfg
      return cfg
    } catch {
      return configRef.current
    }
  }, [])

  useEffect(() => {
    void loadConfig()
  }, [loadConfig])

  const exchangeSupabaseToken = useCallback(
    async (accessToken: string, profile?: PendingProfile) => {
      const response = await post<TokenResponse>('/auth/supabase/session', {
        access_token: accessToken,
        ...profile,
      })
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
      return response
    },
    [scheduleProactiveRefresh, setUser],
  )

  useEffect(() => {
    const recoverFromSupabase = async (): Promise<RefreshResult> => {
      const sb = getSupabaseClient(configRef.current)
      if (!sb) return 'unauthorized'
      try {
        const { data, error } = await sb.auth.getSession()
        if (error) return 'transient'
        if (!data.session?.access_token) return 'unauthorized'
        await exchangeSupabaseToken(data.session.access_token)
        return 'ok'
      } catch (err) {
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          return 'unauthorized'
        }
        return 'transient'
      }
    }
    setSupabaseRecoveryHandler(recoverFromSupabase)
    return () => setSupabaseRecoveryHandler(null)
  }, [exchangeSupabaseToken])

  const refresh = useCallback(async () => {
    const token = getToken()
    const cached = getCachedUser<User>()
    if (!token) {
      // Avoid firing a guaranteed 401 POST /api/auth/refresh for signed-out visitors
      // when neither the non-sensitive companion cookie nor a cached session exists.
      if (!hasRefreshCookieHint() && !cached) {
        const cfg = await loadConfig()
        const sb = getSupabaseClient(cfg)
        if (sb) {
          try {
            const { data } = await sb.auth.getSession()
            if (data.session?.access_token) {
              await exchangeSupabaseToken(data.session.access_token)
              setLoading(false)
              return
            }
          } catch {
            // Stay signed out cleanly if Supabase has no recoverable session.
          }
        }
        setUser(null)
        setLoading(false)
        return
      }
      const restored = await refreshAccessToken(null)
      logAuthEvent('session_restore_refresh', { result: restored })
      if (restored === 'transient') {
        // Temporary network/server failure — keep cached profile visible and back off smoothly.
        if (cached) setUserState(cached)
        scheduleProactiveRefresh(nextTransientDelay())
        setLoading(false)
        return
      }
      if (restored !== 'ok') {
        const cfg = await loadConfig()
        const sb = getSupabaseClient(cfg)
        if (sb) {
          try {
            const { data } = await sb.auth.getSession()
            if (data.session?.access_token) {
              await exchangeSupabaseToken(data.session.access_token)
              setLoading(false)
              return
            }
          } catch (err) {
            if (!(err instanceof ApiError) || err.status >= 500 || err.status === 0) {
              if (cached) setUserState(cached)
              scheduleProactiveRefresh(nextTransientDelay())
              setLoading(false)
              return
            }
          }
        }
        if (cached) setSessionExpired(true)
        setUser(null)
        setLoading(false)
        return
      }
    }
    try {
      const me = await get<User>('/auth/me')
      setUser(me)
      scheduleProactiveRefresh()
    } catch (err) {
      if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
        if (cached || userRef.current) setSessionExpired(true)
        setToken(null)
        clearRefreshTimer()
        setUser(null)
      } else {
        // Transient server or network error — preserve existing session & back off smoothly.
        if (cached) setUserState(cached)
        scheduleProactiveRefresh(nextTransientDelay())
      }
    } finally {
      setLoading(false)
    }
  }, [clearRefreshTimer, exchangeSupabaseToken, loadConfig, nextTransientDelay, scheduleProactiveRefresh, setUser])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const checkAndRefresh = () => {
      const activeToken = getToken()
      if (!activeToken && !getCachedUser<User>()) return
      const expMs = readJwtExpiryMs(activeToken)
      if (!expMs || expMs - Date.now() < 180_000) {
        void refreshAccessToken(activeToken).then((result) => {
          if (result === 'ok') {
            transientAttemptRef.current = 0
            scheduleProactiveRefresh()
          } else if (result === 'transient') {
            scheduleProactiveRefresh(nextTransientDelay())
          } else {
            logAuthEvent('session_invalidated', { reason: 'visibility_refresh_unauthorized' })
            clearRefreshTimer()
            if (userRef.current || getCachedUser<User>()) setSessionExpired(true)
            setToken(null)
            setUser(null)
          }
        })
      }
    }
    const onOnline = () => {
      transientAttemptRef.current = 0
      checkAndRefresh()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') checkAndRefresh()
    }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== TOKEN_KEY) return
      if (event.newValue) {
        transientAttemptRef.current = 0
        scheduleProactiveRefresh()
      }
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('storage', onStorage)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('storage', onStorage)
      document.removeEventListener('visibilitychange', onVisible)
      clearRefreshTimer()
    }
  }, [clearRefreshTimer, nextTransientDelay, scheduleProactiveRefresh, setUser])

  const requireSupabase = useCallback(async () => {
    const existing = getSupabaseClient(configRef.current)
    if (existing) return existing
    const cfg = await loadConfig()
    return getSupabaseClient(cfg)
  }, [loadConfig])

  const login = useCallback(
    async (email: string, password: string) => {
      const normalized = email.trim().toLowerCase()
      const sb = await requireSupabase()
      if (sb) {
        const { data, error } = await sb.auth.signInWithPassword({ email: normalized, password })
        if (error) {
          const resolved = resolveSupabaseErrorMessage('/auth/v1/token', error, 'Sign in failed. Please try again.')
          if (/not confirmed|verify/i.test(resolved)) {
            setPendingEmail(normalized)
            throw new ApiError('Your email verification is pending. Enter the 6-digit code sent to your inbox.', 403)
          }
          throw new ApiError(friendlyOtpError(resolved, error.status), error.status ?? 401)
        }
        if (data.session?.access_token) {
          setPendingEmail(null)
          await exchangeSupabaseToken(data.session.access_token)
          return
        }
        setPendingEmail(normalized)
        throw new ApiError('Your email verification is pending. Enter the 6-digit code sent to your inbox.', 403)
      }

      try {
        const response = await post<TokenResponse>('/auth/login', { email: normalized, password })
        setPendingEmail(null)
        setToken(response.access_token)
        setUser(response.user)
        logAuthEvent('login_ok', { provider: 'backend' })
        scheduleProactiveRefresh()
      } catch (err) {
        const apiErr = err as ApiError
        logAuthEvent('login_failed', { provider: 'backend', status: apiErr.status ?? 0 })
        if (apiErr.status === 403 && /verify/i.test(apiErr.message)) {
          setPendingEmail(normalized)
        }
        throw err
      }
    },
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh, setUser],
  )

  const register = useCallback(
    async (payload: Record<string, unknown>): Promise<RegisterResult> => {
      const email = String(payload.email ?? '').trim().toLowerCase()
      const password = String(payload.password ?? '')
      const profile: PendingProfile = {
        name: typeof payload.name === 'string' ? payload.name.trim() : undefined,
        experience_level: typeof payload.experience_level === 'string' ? payload.experience_level : 'entry',
        preferred_role: typeof payload.preferred_role === 'string' ? payload.preferred_role : null,
        preferred_location: typeof payload.preferred_location === 'string' ? payload.preferred_location : null,
      }

      const sb = await requireSupabase()
      if (sb) {
        const { data, error } = await sb.auth.signUp({
          email,
          password,
          options: {
            data: { name: profile.name },
          },
        })
        if (error) {
          throw toSupabaseApiError(
            '/auth/v1/signup',
            error,
            400,
            'Could not create your account right now. Please try again.',
          )
        }
        // Supabase returns empty identities when an account with this email already exists.
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
          throw new ApiError('An account with this email already exists. Please sign in or reset your password.', 409)
        }
        if (data.session?.access_token && data.user?.email_confirmed_at) {
          savePendingProfile(null)
          setPendingEmail(null)
          await exchangeSupabaseToken(data.session.access_token, profile)
          return { requiresOtp: false, email, otpSent: false }
        }
        savePendingProfile(profile)
        setPendingEmail(email)
        setToken(null)
        setUser(null)
        return { requiresOtp: true, email, otpSent: true }
      }

      const response = await post<TokenResponse>('/auth/register', { ...payload, email })
      if (response.requires_otp) {
        savePendingProfile(profile)
        setPendingEmail(response.user.email)
        setToken(null)
        setUser(null)
        return {
          requiresOtp: true,
          email: response.user.email,
          otpSent: Boolean(response.otp_sent),
        }
      }
      savePendingProfile(null)
      setPendingEmail(null)
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
      return { requiresOtp: false, email: response.user.email, otpSent: false }
    },
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh, setUser],
  )

  const sendOtp = useCallback(
    async (email: string) => {
      const normalized = email.trim().toLowerCase()
      const sb = await requireSupabase()
      if (sb) {
        const { error } = await sb.auth.signInWithOtp({ email: normalized })
        if (error) {
          throw toSupabaseApiError(
            '/auth/v1/otp',
            error,
            400,
            'Could not send verification code. Please try again.',
          )
        }
        return
      }
      await post('/auth/otp/send', { email: normalized })
    },
    [requireSupabase],
  )

  const resendSignupOtp = useCallback(
    async (email: string) => {
      const normalized = email.trim().toLowerCase()
      const sb = await requireSupabase()
      if (sb) {
        const { error } = await sb.auth.resend({
          type: 'signup',
          email: normalized,
        })
        if (error) {
          throw toSupabaseApiError(
            '/auth/v1/resend',
            error,
            400,
            'Could not resend verification code. Please try again.',
          )
        }
        return
      }
      await post('/auth/otp/send', { email: normalized })
    },
    [requireSupabase],
  )

  const verifyOtp = useCallback(
    async (email: string, token: string) => {
      const normalized = email.trim().toLowerCase()
      const cleaned = token.replace(/\D/g, '')
      const pending = readPendingProfile()
      const sb = await requireSupabase()
      if (sb) {
        const { data, error } = await sb.auth.verifyOtp({
          email: normalized,
          token: cleaned,
          type: 'email',
        })
        if (error || !data.session?.access_token) {
          throw toSupabaseApiError(
            '/auth/v1/verify',
            error,
            401,
            'Invalid or expired verification code.',
          )
        }
        await exchangeSupabaseToken(data.session.access_token, pending)
        savePendingProfile(null)
        setPendingEmail(null)
        return
      }

      const response = await post<TokenResponse>('/auth/otp/verify', { email: normalized, token: cleaned })
      savePendingProfile(null)
      setPendingEmail(null)
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
    },
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh, setUser],
  )

  const requestPasswordReset = useCallback(
    async (email: string) => {
      const normalized = email.trim().toLowerCase()
      const sb = await requireSupabase()
      if (!sb) {
        throw new ApiError(
          'Password reset emails require Supabase Auth (VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY).',
          503,
        )
      }
      const { error } = await sb.auth.resetPasswordForEmail(normalized, {
        redirectTo: `${window.location.origin}/reset-password`,
      })
      if (error) {
        throw toSupabaseApiError(
          '/auth/v1/recover',
          error,
          400,
          'Could not send password reset code. Please try again.',
        )
      }
      setResetEmail(normalized)
    },
    [requireSupabase],
  )

  const verifyRecoveryOtp = useCallback(
    async (email: string, token: string) => {
      const normalized = email.trim().toLowerCase()
      const cleaned = token.replace(/\D/g, '')
      const sb = await requireSupabase()
      if (!sb) {
        throw new ApiError('Supabase Auth is not configured on this server.', 503)
      }
      const { data, error } = await sb.auth.verifyOtp({
        email: normalized,
        token: cleaned,
        type: 'recovery',
      })
      if (error || !data.session) {
        throw toSupabaseApiError(
          '/auth/v1/verify',
          error,
          401,
          'Invalid or expired password reset code.',
        )
      }
    },
    [requireSupabase],
  )

  const hasRecoverySession = useCallback(async () => {
    const sb = await requireSupabase()
    if (!sb) return false
    const { data } = await sb.auth.getSession()
    return Boolean(data.session)
  }, [requireSupabase])

  const updatePassword = useCallback(
    async (newPassword: string) => {
      const sb = await requireSupabase()
      if (!sb) {
        throw new ApiError('Supabase Auth is not configured on this server.', 503)
      }
      const { error } = await sb.auth.updateUser({ password: newPassword })
      if (error) {
        throw toSupabaseApiError(
          '/auth/v1/user',
          error,
          400,
          'Could not update password. Please try again.',
        )
      }
      setResetEmail(null)
      await sb.auth.signOut().catch(() => undefined)
      await post('/auth/logout').catch(() => undefined)
      setToken(null)
      setUser(null)
    },
    [requireSupabase],
  )

  const logout = useCallback(() => {
    logAuthEvent('logout', { reason: 'explicit_user_action' })
    clearRefreshTimer()
    savePendingProfile(null)
    setPendingEmail(null)
    setSessionExpired(false)
    setToken(null)
    setUser(null)
    const sb = getSupabaseClient(configRef.current)
    const sbSignOut = sb ? sb.auth.signOut().catch(() => undefined) : Promise.resolve()
    void Promise.all([sbSignOut, post('/auth/logout').catch(() => undefined)]).finally(() => {
      window.location.replace('/login')
    })
  }, [clearRefreshTimer, setUser])

  const value = useMemo(
    () => ({
      user,
      loading,
      sessionExpired,
      authConfig,
      login,
      register,
      sendOtp,
      resendSignupOtp,
      verifyOtp,
      requestPasswordReset,
      verifyRecoveryOtp,
      updatePassword,
      hasRecoverySession,
      logout,
      refresh,
      setUser,
    }),
    [
      user,
      loading,
      sessionExpired,
      authConfig,
      login,
      register,
      sendOtp,
      resendSignupOtp,
      verifyOtp,
      requestPasswordReset,
      verifyRecoveryOtp,
      updatePassword,
      hasRecoverySession,
      logout,
      refresh,
      setUser,
    ],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
