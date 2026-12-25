# SkillCurrent — Supabase Email OTP Verification Setup Guide

SkillCurrent uses your existing Supabase project (`https://yetozpsupommcydeskms.supabase.co`) for **real Email OTP verification**, **separate password-reset recovery OTP**, and server-side session verification. No OTP codes are generated or stored by SkillCurrent's database.

> **Delivery verification status:** Live email delivery has **not** been tested from this workspace because `VITE_SUPABASE_PUBLISHABLE_KEY` / `SUPABASE_PUBLISHABLE_KEY` is not yet configured in `.env.local` or Vercel, and the Supabase MCP plugin is not signed in. Follow the steps below before testing real inbox delivery.

---

## 1. Environment Variables

### Frontend (`frontend/.env.local` for local dev)
Use **only** the public URL and publishable key (never put `sb_secret_` or `service_role` in frontend code):

```env
VITE_SUPABASE_URL=https://yetozpsupommcydeskms.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
```

### Backend & Vercel Production (`skillcurrentt` → Settings → Environment Variables)
```env
DATABASE_URL=postgresql+psycopg://<user>:<password>@<host>:5432/postgres
APP_ENV=production
SECRET_KEY=<random 32+ char secret>
ADMIN_PASSWORD=<strong non-default password>
CORS_ORIGINS=https://skillcurrentt.vercel.app
TRUST_PROXY=true
COOKIE_SECURE=true
COOKIE_SAMESITE=lax
SEED_DEMO_ACCOUNT=false
SEED_SAMPLE_DATA=true

# Supabase Auth (URL + publishable key only; backend fails fast if sb_secret_ is supplied)
SUPABASE_URL=https://yetozpsupommcydeskms.supabase.co
SUPABASE_PUBLISHABLE_KEY=sb_publishable_your_key_here
SUPABASE_OTP_REQUIRED=true
RATE_LIMIT_OTP_ATTEMPTS=5
RATE_LIMIT_OTP_WINDOW_SECONDS=300
```

> Setting `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in Vercel activates both the FastAPI backend and the React frontend (via public `GET /api/auth/config`) automatically.

---

## 2. Supabase Email Templates (`{{ .Token }}`)

In **Supabase Dashboard → Authentication → Emails (Email Templates)**, replace confirmation links (`{{ .ConfirmationURL }}`) with **`{{ .Token }}`** so users receive a **6-digit OTP code**.

### Confirm signup template
- **Subject:** `Your SkillCurrent verification code`
- **Body (HTML):**
```html
<h2>Verify your SkillCurrent email</h2>
<p>Enter this 6-digit code in SkillCurrent to verify your account:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0;">{{ .Token }}</p>
<p>This code expires shortly. If you didn’t create a SkillCurrent account, you can ignore this email.</p>
```

### Magic Link / Email OTP template
- **Subject:** `Your SkillCurrent one-time sign-in code`
- **Body (HTML):**
```html
<h2>Your SkillCurrent verification code</h2>
<p>Use this 6-digit code to finish verifying your email:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0;">{{ .Token }}</p>
<p>If you didn’t request this code, you can safely ignore this email.</p>
```

### Reset Password template (kept separate from signup OTP)
- **Subject:** `Reset your SkillCurrent password`
- **Body (HTML):**
```html
<h2>Reset your SkillCurrent password</h2>
<p>Enter this 6-digit password reset code on the SkillCurrent Reset Password screen:</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;margin:20px 0;">{{ .Token }}</p>
<p>If you didn’t request a password reset, you can safely ignore this email.</p>
```

> **Important:** SkillCurrent's `/verify-email` screen uses `supabase.auth.verifyOtp({ email, token, type: 'email' })` and `supabase.auth.resend({ type: 'signup', email })`. Its `/reset-password` screen strictly uses `type: 'recovery'` and `supabase.auth.updateUser({ password })` so password-reset OTPs and signup OTPs are never mixed.

---

## 3. OTP Length, Expiry & Confirm Email Setting

In **Supabase Dashboard → Authentication → Providers → Email**:
- **Enable Email provider:** ON
- **Confirm email:** ON (required so unverified users cannot bypass OTP)
- **Email OTP Length:** `6` digits (Supabase default is 6 digits)
- **Email OTP Expiration:** Recommended **`600`–`900` seconds (10–15 minutes)** and **must be `<= 3600` seconds (1 hour)** per Supabase's production security checklist.

*(For self-hosted GoTrue environments, set `GOTRUE_MAILER_OTP_EXP=600`.)*

---

## 4. Custom SMTP (Required for Production Delivery)

Supabase's built-in SMTP server is **testing-only** (strict ~2 emails/hour rate limit and only sends to pre-authorized team addresses; external users receive `"Email address not authorized"`).

In **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**:
1. Enable **Custom SMTP**.
2. Connect a transactional provider (e.g., **Resend**, **SendGrid**, **Postmark**, or **AWS SES**):
   - **Example (Resend):**
     - Host: `smtp.resend.com`
     - Port: `465` (SSL) or `587` (STARTTLS)
     - Username: `resend`
     - Password: `<your Resend SMTP API key>`
     - Sender email: verified domain address (e.g. `no-reply@yourdomain.com`)
     - Sender name: `SkillCurrent`
3. Configure SPF, DKIM, and DMARC DNS records on your sending domain so codes do not land in spam.
4. Set Auth rate limits appropriately under **Authentication → Rate Limits**.

---

## 5. Allowed Redirect URLs

In **Supabase Dashboard → Authentication → URL Configuration**:
- **Site URL:** `https://skillcurrentt.vercel.app`
- **Redirect URLs:**
  - `https://skillcurrentt.vercel.app/**`
  - `https://skillcurrentt.vercel.app/verify-email`
  - `https://skillcurrentt.vercel.app/reset-password`
  - `http://localhost:5173/**` (for local Vite testing)

---

## 6. Database Schema & RLS

Run [supabase/sql/email_verification_and_rls.sql](supabase/sql/email_verification_and_rls.sql) in **Supabase Dashboard → SQL Editor** after connecting your Postgres `DATABASE_URL` and running the app once to create tables. It:
- Ensures `public.users.email_verified` and `public.refresh_tokens` exist.
- Enables **Row Level Security** on every table in `public`.
- Revokes direct `anon`/`authenticated` access to `refresh_tokens` and `ingestion_runs`.
- Documents strict `TO authenticated` ownership policies using `(select auth.uid())` (no deprecated `auth.role()`, no `user_metadata` authorization checks, `WITH CHECK` on `UPDATE`).

---

## 7. Real-Inbox Test Checklist (Run After Adding Publishable Key + SMTP)

1. Register a new account at `/register` → confirm redirect to `/verify-email` with masked email.
2. Check inbox → verify email displays a **6-digit `{{ .Token }}` code** (not a confirmation link).
3. Attempt to log in at `/login` before verifying → confirm `403` error + link to `/verify-email`.
4. Enter a wrong 6-digit code → confirm clear invalid-code error.
5. Wait until code expires (or reduce expiry temporarily to `60s`) → confirm expired-code error.
6. Click **Resend OTP** after countdown hits `0s` → confirm new code arrives and countdown resets to `60s`.
7. Trigger repeated resend requests → confirm rate-limit message displays gracefully.
8. Enter the valid 6-digit code (try paste!) → confirm redirect to `/dashboard` and access to protected APIs.
9. Refresh browser & navigate protected pages → confirm session persists.
10. Click **Sign out**, then log in again at `/login` → confirm normal login works.
11. Click **Forgot password?** → verify reset code on `/reset-password` → set new password → confirm old password no longer works and new password logs in cleanly.
