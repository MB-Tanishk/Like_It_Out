alter table public.campaigns
  add column preview_url text check (
    preview_url is null
    or (length(preview_url) <= 2048 and preview_url ~ '^https://')
  );

grant insert (preview_url) on public.campaigns to authenticated;

create table public.campaign_engagements (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.campaigns (id) on delete cascade,
  participant_id uuid not null references public.users (id) on delete cascade,
  action_kind text not null check (action_kind in ('eligible_like', 'eligible_share')),
  transfer_id uuid references public.wallet_transactions (id),
  created_at timestamptz not null default now(),
  unique (campaign_id, participant_id, action_kind)
);

create index campaign_engagements_campaign_idx on public.campaign_engagements (campaign_id, action_kind);

alter table public.campaign_engagements enable row level security;

create policy campaign_engagements_read_authenticated
  on public.campaign_engagements
  for select
  to authenticated
  using ((select private.member_is_active(auth.uid())));

grant select on public.campaign_engagements to authenticated;
grant select, insert, update, delete on public.campaign_engagements to service_role;

create or replace function public.record_campaign_engagement(
  p_campaign_id uuid,
  p_action_kind text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_participant_id uuid := auth.uid();
  v_owner_id uuid;
  v_state text;
  v_engagement_id uuid;
  v_transfer_id uuid;
begin
  if v_participant_id is null then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if not private.member_is_active(v_participant_id) then
    raise insufficient_privilege using message = 'Account must be active';
  end if;

  if p_action_kind is null or p_action_kind not in ('eligible_like', 'eligible_share') then
    raise invalid_parameter_value using message = 'Unsupported action';
  end if;

  select owner_id, state
    into v_owner_id, v_state
    from public.campaigns
   where id = p_campaign_id;

  if v_owner_id is null or v_state <> 'active' then
    raise sqlstate 'P0002' using message = 'Listing is not available';
  end if;

  if v_owner_id = v_participant_id then
    raise check_violation using message = 'Cannot reward your own post';
  end if;

  insert into public.campaign_engagements (campaign_id, participant_id, action_kind)
  values (p_campaign_id, v_participant_id, p_action_kind)
  on conflict (campaign_id, participant_id, action_kind) do nothing
  returning id into v_engagement_id;

  if v_engagement_id is null then
    return jsonb_build_object('status', 'already_recorded');
  end if;

  begin
    v_transfer_id := private.post_eligible_action_transfer(
      v_engagement_id,
      v_owner_id,
      v_participant_id,
      p_action_kind
    );
  exception
    when check_violation then
      raise sqlstate 'PT409' using message = 'Post owner does not have enough coins right now';
  end;

  update public.campaign_engagements
     set transfer_id = v_transfer_id
   where id = v_engagement_id;

  return jsonb_build_object(
    'status', 'rewarded',
    'coins', 2,
    'engagement_id', v_engagement_id,
    'transfer_id', v_transfer_id
  );
end;
$$;

revoke all on function public.record_campaign_engagement(uuid, text) from public, anon;
grant execute on function public.record_campaign_engagement(uuid, text) to authenticated;
