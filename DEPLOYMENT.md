# Deployment

## Build

```bash
cd frontend && npm ci && npm run build
cd ../backend && pip install -r requirements.txt
```

Or use the provided `Dockerfile`.

## Configure

Copy `backend/.env.example` to `backend/.env` and set real values. Never commit
`.env`.

## Run

```bash
cd backend
PYTHONPATH=. python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

## HTTPS

Use `deploy/nginx.conf` as a starting point. Terminate TLS in nginx and proxy to
the app on `127.0.0.1:8000`. Set `TRUST_PROXY=true` when behind nginx.

## Backups

```bash
DATABASE_URL=... ./deploy/backup.sh ./backups
DATABASE_URL=... ./deploy/restore.sh ./backups/file.dump
```

Schedule backups with cron or your platform's scheduler.

## Production hardening

- Set `APP_ENV=production`.
- Set `SEED_DEMO_ACCOUNT=false`.
- Change the admin password.
- Restrict CORS to the frontend origin.
- Run the app as a non-root user.
- Keep `frontend/dist` served by the app or by the reverse proxy.
