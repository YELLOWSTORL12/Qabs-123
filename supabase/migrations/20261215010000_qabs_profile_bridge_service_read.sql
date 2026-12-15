-- Least-privilege server-side read access required by the read-only profile bridge.
-- Preserve existing authenticated owner-scoped grants and RLS policies.
-- No grants are added for anon or authenticated.
GRANT SELECT (id, display_name, avatar_url, legacy_user_id, created_at, updated_at)
  ON TABLE public.qabs_profiles TO service_role;
