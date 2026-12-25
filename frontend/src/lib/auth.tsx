import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ApiError,
  get,
  getToken,
  post,
  refreshAccessToken,
  setToken,
  setUnauthorizedHandler,
} from './api'
import { friendlyOtpError } from './emailMask'
import { getSupabaseClient, resolveSupabaseErrorMessage } from './supabase'
import type { AuthConfig, TokenResponse, User } from './types'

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

const PENDING_PROFILE_KEY = 'skillcurrent.pending_profile'
const PENDING_EMAIL_KEY = 'skillcurrent.pending_email'
const RESET_EMAIL_KEY = 'skillcurrent.reset_email'

type RegisterResult = {
  requiresOtp: boolean
  email: string
  otpSent: boolean
}

type PendingProfile = {
  name?: string
  experience_level?: string
  preferred_role?: string | null
  preferred_location?: string | null
}

type AuthState = {
  user: User | null
  loading: boolean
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

function readPendingProfile(): PendingProfile {
  try {
    const raw = sessionStorage.getItem(PENDING_PROFILE_KEY)
    return raw ? (JSON.parse(raw) as PendingProfile) : {}
  } catch {
    return {}
  }
}

function savePendingProfile(profile: PendingProfile | null) {
  try {
    if (profile) sessionStorage.setItem(PENDING_PROFILE_KEY, JSON.stringify(profile))
    else sessionStorage.removeItem(PENDING_PROFILE_KEY)
  } catch {
    // Ignore restricted storage environments.
  }
}

export function getPendingEmail(): string {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setPendingEmail(email: string | null) {
  try {
    if (email) sessionStorage.setItem(PENDING_EMAIL_KEY, email.trim().toLowerCase())
    else sessionStorage.removeItem(PENDING_EMAIL_KEY)
  } catch {
    // Ignore restricted storage environments.
  }
}

export function getResetEmail(): string {
  try {
    return sessionStorage.getItem(RESET_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setResetEmail(email: string | null) {
  try {
    if (email) sessionStorage.setItem(RESET_EMAIL_KEY, email.trim().toLowerCase())
    else sessionStorage.removeItem(RESET_EMAIL_KEY)
  } catch {
    // Ignore restricted storage environments.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    otp_enabled: false,
    otp_required: false,
    provider: null,
  })
  const timerRef = useRef<number | null>(null)
  const configRef = useRef<AuthConfig>(authConfig)
  configRef.current = authConfig

  const clearRefreshTimer = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const scheduleProactiveRefresh = useCallback(() => {
    clearRefreshTimer()
    const expMs = readJwtExpiryMs(getToken())
    if (!expMs) return
    const delayMs = Math.max(30_000, expMs - Date.now() - 120_000)
    timerRef.current = window.setTimeout(() => {
      void refreshAccessToken().then((ok) => {
        if (ok) scheduleProactiveRefresh()
      })
    }, delayMs)
  }, [clearRefreshTimer])

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearRefreshTimer()
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [clearRefreshTimer])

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
    [scheduleProactiveRefresh],
  )

  const refresh = useCallback(async () => {
    const token = getToken()
    if (!token) {
      const restored = await refreshAccessToken()
      if (!restored) {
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
            // Fall through to signed-out state if exchange fails.
          }
        }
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
      if (err instanceof ApiError && err.status === 401) {
        setToken(null)
        clearRefreshTimer()
        setUser(null)
      } else if (err instanceof ApiError && err.status === 403) {
        // Unverified account — block access to protected routes.
        setToken(null)
        clearRefreshTimer()
        setUser(null)
      }
    } finally {
      setLoading(false)
    }
  }, [clearRefreshTimer, exchangeSupabaseToken, loadConfig, scheduleProactiveRefresh])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || !getToken()) return
      const expMs = readJwtExpiryMs(getToken())
      if (expMs && expMs - Date.now() < 180_000) {
        void refreshAccessToken().then((ok) => {
          if (ok) scheduleProactiveRefresh()
        })
      }
    }
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      clearRefreshTimer()
    }
  }, [clearRefreshTimer, scheduleProactiveRefresh])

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
        scheduleProactiveRefresh()
      } catch (err) {
        const apiErr = err as ApiError
        if (apiErr.status === 403 && /verify/i.test(apiErr.message)) {
          setPendingEmail(normalized)
        }
        throw err
      }
    },
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh],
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
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh],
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
    [exchangeSupabaseToken, requireSupabase, scheduleProactiveRefresh],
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
    clearRefreshTimer()
    savePendingProfile(null)
    setPendingEmail(null)
    const sb = getSupabaseClient(configRef.current)
    const sbSignOut = sb ? sb.auth.signOut().catch(() => undefined) : Promise.resolve()
    void Promise.all([sbSignOut, post('/auth/logout').catch(() => undefined)]).finally(() => {
      setToken(null)
      setUser(null)
      location.assign('/')
    })
  }, [clearRefreshTimer])

  const value = useMemo(
    () => ({
      user,
      loading,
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
    ],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
