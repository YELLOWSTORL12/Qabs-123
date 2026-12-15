-- Least-privilege server-side read access required by the read-only profile bridge.
-- This migration does not grant access to anon/authenticated and does not change RLS policies.
REVOKE ALL ON TABLE public.qabs_profiles FROM anon, authenticated;
GRANT SELECT (id, display_name, avatar_url, legacy_user_id, created_at, updated_at)
  ON TABLE public.qabs_profiles TO service_role;
