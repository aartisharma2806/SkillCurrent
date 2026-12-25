/** Mask an email address for display on verification screens (e.g. "aa***@gmail.com"). */
export function maskEmail(email: string): string {
  const trimmed = email.trim()
  const atIndex = trimmed.indexOf('@')
  if (atIndex <= 0) return trimmed
  const local = trimmed.slice(0, atIndex)
  const domain = trimmed.slice(atIndex + 1)
  if (!domain) return trimmed
  if (local.length <= 2) {
    return `${local[0] ?? '*'}***@${domain}`
  }
  return `${local.slice(0, 2)}***${local.slice(-1)}@${domain}`
}

/** Friendly mapping for common Supabase OTP/Auth error messages. */
export function friendlyOtpError(message: string, status?: number): string {
  const trimmed = (message ?? '').trim()
  if (!trimmed || trimmed === '{}' || trimmed === '[]' || trimmed === 'null') {
    return (status ?? 0) >= 500
      ? 'The authentication service returned a server error. Please try again shortly.'
      : 'Something went wrong. Please try again.'
  }

  const lower = trimmed.toLowerCase()
  if (lower.includes('error sending confirmation email') || lower.includes('error sending confirmation mail')) {
    return 'Could not send the verification email right now. Please try again shortly, or ask the site administrator to check the email (SMTP) configuration.'
  }
  if (lower.includes('error sending recovery email') || lower.includes('error sending magic link')) {
    return 'Could not send the email right now. Please try again shortly, or ask the site administrator to check the email (SMTP) configuration.'
  }
  if (lower.includes('database error saving new user')) {
    return 'Could not save your new account right now due to a database error. Please try again shortly.'
  }
  if (lower.includes('signups not allowed') || lower.includes('signup is disabled')) {
    return 'New account registration is currently disabled.'
  }
  if (lower.includes('user already registered') || lower.includes('email already exists')) {
    return 'An account with this email already exists. Please sign in or reset your password.'
  }
  if (lower.includes('expired')) {
    return 'This verification code has expired. Request a new code and try again.'
  }
  if (lower.includes('invalid') && (lower.includes('token') || lower.includes('otp') || lower.includes('code'))) {
    return 'That verification code is incorrect. Check the 6-digit code in your email and try again.'
  }
  if (lower.includes('rate limit') || lower.includes('too many') || lower.includes('security purposes')) {
    return 'Too many code requests. Please wait a moment before requesting another code.'
  }
  if (lower.includes('email not confirmed')) {
    return 'Email verification is still pending. Enter the 6-digit code sent to your inbox.'
  }
  return trimmed
}
