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
import type { AuthConfig, TokenResponse, User } from './types'

type RegisterResult = {
  requiresOtp: boolean
  email: string
  otpSent: boolean
}

type AuthState = {
  user: User | null
  loading: boolean
  authConfig: AuthConfig
  login: (email: string, password: string) => Promise<void>
  register: (payload: Record<string, unknown>) => Promise<RegisterResult>
  sendOtp: (email: string) => Promise<void>
  verifyOtp: (email: string, token: string) => Promise<void>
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
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [authConfig, setAuthConfig] = useState<AuthConfig>({
    otp_enabled: false,
    otp_required: false,
    provider: null,
  })
  const timerRef = useRef<number | null>(null)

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
    // Refresh 2 minutes before expiry (minimum 30s delay to prevent spin loops).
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

  useEffect(() => {
    get<AuthConfig>('/auth/config')
      .then((cfg) => setAuthConfig(cfg))
      .catch(() => undefined)
  }, [])

  const refresh = useCallback(async () => {
    const token = getToken()
    if (!token) {
      // Attempt silent cookie-based refresh before treating visitor as signed out.
      const restored = await refreshAccessToken()
      if (!restored) {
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
      // Only clear the session on confirmed 401; ignore transient network / 5xx blips.
      if (err instanceof ApiError && err.status === 401) {
        setToken(null)
        clearRefreshTimer()
        setUser(null)
      }
    } finally {
      setLoading(false)
    }
  }, [clearRefreshTimer, scheduleProactiveRefresh])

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

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await post<TokenResponse>('/auth/login', { email, password })
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
    },
    [scheduleProactiveRefresh],
  )

  const register = useCallback(
    async (payload: Record<string, unknown>): Promise<RegisterResult> => {
      const response = await post<TokenResponse>('/auth/register', payload)
      if (response.requires_otp) {
        setToken(null)
        setUser(null)
        return {
          requiresOtp: true,
          email: response.user.email,
          otpSent: Boolean(response.otp_sent),
        }
      }
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
      return { requiresOtp: false, email: response.user.email, otpSent: false }
    },
    [scheduleProactiveRefresh],
  )

  const sendOtp = useCallback(async (email: string) => {
    await post('/auth/otp/send', { email })
  }, [])

  const verifyOtp = useCallback(
    async (email: string, token: string) => {
      const response = await post<TokenResponse>('/auth/otp/verify', { email, token })
      setToken(response.access_token)
      setUser(response.user)
      scheduleProactiveRefresh()
    },
    [scheduleProactiveRefresh],
  )

  const logout = useCallback(() => {
    clearRefreshTimer()
    void post('/auth/logout').catch(() => undefined).finally(() => {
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
      verifyOtp,
      logout,
      refresh,
      setUser,
    }),
    [user, loading, authConfig, login, register, sendOtp, verifyOtp, logout, refresh],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
