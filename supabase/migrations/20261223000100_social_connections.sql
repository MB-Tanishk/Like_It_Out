create table public.social_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('instagram')),
  provider_user_id text not null check (length(trim(provider_user_id)) between 1 and 128),
  provider_username text check (provider_username is null or length(trim(provider_username)) between 1 and 128),
  account_type text check (account_type is null or length(trim(account_type)) between 1 and 64),
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider, provider_user_id),
  unique (user_id, provider)
);

alter table public.social_connections enable row level security;

create policy social_connections_select_own
  on public.social_connections
  for select
  to authenticated
  using (user_id = auth.uid());

create policy social_connections_delete_own
  on public.social_connections
  for delete
  to authenticated
  using (user_id = auth.uid());

grant select, delete on public.social_connections to authenticated;
grant select, insert, update, delete on public.social_connections to service_role;

create table public.oauth_states (
  state_hash text primary key check (length(state_hash) = 64),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null check (provider in ('instagram')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  created_at timestamptz not null default now()
);

create index oauth_states_user_expires_idx on public.oauth_states (user_id, expires_at desc);

alter table public.oauth_states enable row level security;

-- No client-side policies: oauth_states is accessed strictly via service_role on the server.
grant select, insert, update, delete on public.oauth_states to service_role;
