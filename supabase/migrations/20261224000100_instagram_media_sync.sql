create table public.social_connection_tokens (
  user_id uuid not null,
  provider text not null,
  access_token text not null check (length(trim(access_token)) >= 1),
  updated_at timestamptz not null default now(),
  primary key (user_id, provider),
  foreign key (user_id, provider)
    references public.social_connections (user_id, provider)
    on delete cascade
);

alter table public.social_connection_tokens enable row level security;

-- Strictly server-only: no client policies. Automatically deleted via ON DELETE CASCADE
-- whenever the member disconnects or Meta calls deauthorize/data-deletion.
grant select, insert, update, delete on public.social_connection_tokens to service_role;
