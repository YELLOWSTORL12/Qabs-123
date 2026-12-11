-- QABS Supabase Auth foundation.
-- Additive only: does not modify or delete legacy Cloudflare/D1 users or sessions.

create schema if not exists private;

create table if not exists public.qabs_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text check (display_name is null or char_length(display_name) between 1 and 100),
  avatar_url text check (avatar_url is null or char_length(avatar_url) <= 2048),
  legacy_user_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.qabs_profiles enable row level security;

revoke all on table public.qabs_profiles from anon, authenticated;
grant select on table public.qabs_profiles to authenticated;
grant insert (id, display_name, avatar_url) on table public.qabs_profiles to authenticated;
grant update (display_name, avatar_url) on table public.qabs_profiles to authenticated;

drop policy if exists "qabs_profiles_select_own" on public.qabs_profiles;
create policy "qabs_profiles_select_own"
  on public.qabs_profiles for select to authenticated
  using ((select auth.uid()) = id);

drop policy if exists "qabs_profiles_insert_own" on public.qabs_profiles;
create policy "qabs_profiles_insert_own"
  on public.qabs_profiles for insert to authenticated
  with check ((select auth.uid()) = id);

drop policy if exists "qabs_profiles_update_own" on public.qabs_profiles;
create policy "qabs_profiles_update_own"
  on public.qabs_profiles for update to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create table if not exists private.qabs_user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role_key text not null check (role_key in (
    'super_admin', 'admin', 'staff', 'customer', 'partner', 'store_owner', 'store_staff'
  )),
  assigned_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (user_id, role_key)
);

create index if not exists qabs_user_roles_assigned_by_idx
  on private.qabs_user_roles (assigned_by)
  where assigned_by is not null;

revoke all on schema private from public, anon, authenticated;
grant usage on schema private to service_role;
revoke all on table private.qabs_user_roles from public, anon, authenticated;
grant select, insert, update, delete on table private.qabs_user_roles to service_role;

create index if not exists qabs_profiles_legacy_user_id_idx
  on public.qabs_profiles (legacy_user_id)
  where legacy_user_id is not null;
