-- Supporting index for server-managed role assignment audit lookups.
create index if not exists qabs_user_roles_assigned_by_idx
  on private.qabs_user_roles (assigned_by)
  where assigned_by is not null;
