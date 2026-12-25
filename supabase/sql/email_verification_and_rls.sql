-- SkillCurrent — Email Verification & RLS Hardening SQL (Supabase PostgreSQL)
-- Run in Supabase Dashboard -> SQL Editor (or apply via your migration workflow).
-- IMPORTANT:
--   1. Never store OTP codes in application tables. Supabase Auth owns OTP storage/verification.
--   2. Never reference user_metadata in RLS policies (it is user-editable).
--   3. Do NOT use deprecated auth.role(); always specify TO authenticated / TO anon.
--   4. SkillCurrent's FastAPI backend connects using DATABASE_URL directly (Postgres role)
--      and authenticates users via server-side JWT + Supabase /auth/v1/user verification.

-- 1. Idempotent columns & refresh session table used by FastAPI
ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;

ALTER TABLE IF EXISTS public.users
  ADD COLUMN IF NOT EXISTS auth_user_id uuid UNIQUE;

CREATE TABLE IF NOT EXISTS public.refresh_tokens (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  revoked boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_refresh_tokens_user_id ON public.refresh_tokens(user_id);

-- 2. Enable Row Level Security on every table in the exposed public schema
--    (Blocks accidental public Data API access via the publishable/anon key.)
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'refresh_tokens',
    'user_skills',
    'career_targets',
    'career_gap_results',
    'learning_plans',
    'learning_plan_items',
    'job_sources',
    'job_listings',
    'skills',
    'skill_aliases',
    'extracted_skills',
    'skill_demand_snapshots',
    'skill_relationships',
    'role_skill_requirements',
    'ingestion_runs'
  ]
  LOOP
    IF to_regclass('public.' || tbl) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl);
    END IF;
  END LOOP;
END $$;

-- 3. Explicit Data API restrictions:
--    Revoke direct anon/authenticated writes on internal token & ingestion tables.
DO $$
BEGIN
  IF to_regclass('public.refresh_tokens') IS NOT NULL THEN
    REVOKE ALL ON TABLE public.refresh_tokens FROM anon, authenticated;
  END IF;
  IF to_regclass('public.ingestion_runs') IS NOT NULL THEN
    REVOKE ALL ON TABLE public.ingestion_runs FROM anon, authenticated;
  END IF;
END $$;

-- 4. Example strict ownership policies if you later query tables directly from supabase-js
--    (Requires populating public.users.auth_user_id = auth.users.id via trusted backend code.)
DROP POLICY IF EXISTS "users_select_own" ON public.users;
CREATE POLICY "users_select_own"
  ON public.users FOR SELECT
  TO authenticated
  USING ((select auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS "users_update_own" ON public.users;
CREATE POLICY "users_update_own"
  ON public.users FOR UPDATE
  TO authenticated
  USING ((select auth.uid()) = auth_user_id)
  WITH CHECK ((select auth.uid()) = auth_user_id);

DROP POLICY IF EXISTS "user_skills_own_select" ON public.user_skills;
CREATE POLICY "user_skills_own_select"
  ON public.user_skills FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_skills.user_id AND u.auth_user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "user_skills_own_insert" ON public.user_skills;
CREATE POLICY "user_skills_own_insert"
  ON public.user_skills FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_skills.user_id AND u.auth_user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "user_skills_own_update" ON public.user_skills;
CREATE POLICY "user_skills_own_update"
  ON public.user_skills FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_skills.user_id AND u.auth_user_id = (select auth.uid())
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_skills.user_id AND u.auth_user_id = (select auth.uid())
    )
  );

DROP POLICY IF EXISTS "user_skills_own_delete" ON public.user_skills;
CREATE POLICY "user_skills_own_delete"
  ON public.user_skills FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.users u
      WHERE u.id = user_skills.user_id AND u.auth_user_id = (select auth.uid())
    )
  );

-- Public read-only policies are NOT granted on user tables (career_targets, learning_plans, etc.).
-- With RLS enabled and no policies on refresh_tokens/career_targets/learning_plans/admin tables,
-- direct client Data API requests via the publishable key are denied by default while the FastAPI
-- backend (Postgres owner connection) enforces SkillCurrent's full JWT + email_verified + RBAC checks.
