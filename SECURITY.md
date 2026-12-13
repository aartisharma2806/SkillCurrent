# Security

## Production checklist

1. Set `APP_ENV=production`.
2. Set a strong `SECRET_KEY` (at least 32 characters). The app refuses to start in
   production with a weak or default secret.
3. Set strong `ADMIN_PASSWORD` and `DEMO_PASSWORD`, or disable the demo account with
   `SEED_DEMO_ACCOUNT=false`.
4. Set `CORS_ORIGINS` to the exact frontend origin. Do not use `*`.
5. Put the app behind an HTTPS reverse proxy (see `deploy/nginx.conf`).
6. Set `TRUST_PROXY=true` only when the proxy sets `X-Forwarded-For`.
7. Use PostgreSQL with a dedicated user and strong password.
8. Run database backups with `deploy/backup.sh`.
9. Keep dependencies updated and run `npm audit` / `pip check`.

## Protections implemented

- Passwords are hashed with scrypt (N=2^15) and a random salt.
- JWTs are signed with HS256 and expire after `ACCESS_TOKEN_MINUTES` (default 60).
- Password changes increment `token_version`, revoking older tokens.
- Login and registration are rate limited per client IP.
- Security headers are set on every response.
- CORS origins are configurable and must not be `*` in production.
- CSV imports are limited to 5 MB and 5,000 rows and validated.
- All database access uses SQLAlchemy ORM (parameterised queries).
- User data (targets, plans) is filtered by the authenticated user.
- Admin actions require the admin or analyst role.
- Unhandled errors return a generic message; details are logged server-side.

## Remaining risks

- Tokens are stored in browser `localStorage`, which is exposed to XSS. A future
  improvement is to use `httpOnly` cookies.
- Rate limiting is in-process memory and resets on restart; use Redis for
  multi-instance deployments.
- `npm audit` reports high-severity issues in `vite` and `react-router-dom` that
  require major version upgrades; these have not been applied to avoid breaking
  changes.
- `pip-audit` is not installed; Python dependency CVEs were not scanned.
- Demo credentials appear in documentation for development only.
- No server-side CSRF token is used because authentication uses a bearer token
  in the `Authorization` header; this is not applicable to this design.
- Backups must be scheduled externally; the scripts are provided but not automated.
