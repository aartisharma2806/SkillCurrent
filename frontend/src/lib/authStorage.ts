const PENDING_PROFILE_KEY = 'skillcurrent.pending_profile'
const PENDING_EMAIL_KEY = 'skillcurrent.pending_email'
const RESET_EMAIL_KEY = 'skillcurrent.reset_email'

export type PendingProfile = {
  name?: string
  experience_level?: string
  preferred_role?: string | null
  preferred_location?: string | null
}

export function readPendingProfile(): PendingProfile {
  try {
    const raw = sessionStorage.getItem(PENDING_PROFILE_KEY)
    return raw ? (JSON.parse(raw) as PendingProfile) : {}
  } catch {
    return {}
  }
}

export function savePendingProfile(profile: PendingProfile | null) {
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
