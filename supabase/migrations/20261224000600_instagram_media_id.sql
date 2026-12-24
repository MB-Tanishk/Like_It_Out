-- Store the Instagram media ID for API-backed likes via official Meta Graph API
-- (POST /{ig_user_id}/likes with instagram_manage_engagement).
alter table public.campaigns
  add column if not exists provider_media_id text;

grant insert (provider_media_id) on public.campaigns to authenticated;

-- Strictly server-only settlement called ONLY after Meta Graph API confirms the real like.
-- Credits +2 coins immediately with no 24h pending wait.
create or replace function public.settle_verified_like(
  p_campaign_id uuid,
  p_participant_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid;
  v_state text;
  v_escrow integer;
  v_engagement_id uuid;
  v_tx_id uuid;
  v_remaining integer;
begin
  if p_participant_id is null or not private.member_is_active(p_participant_id) then
    raise insufficient_privilege using message = 'Account must be active';
  end if;

  select owner_id, state, escrow_balance
    into v_owner_id, v_state, v_escrow
    from public.campaigns
   where id = p_campaign_id
   for update;

  if v_owner_id is null or v_state <> 'active' then
    raise sqlstate 'P0002' using message = 'Listing is not available';
  end if;

  if v_owner_id = p_participant_id then
    raise check_violation using message = 'Cannot reward your own post';
  end if;

  if v_escrow < 2 then
    update public.campaigns set state = 'paused' where id = p_campaign_id;
    raise sqlstate 'PT409' using message = 'This listing escrow is empty and has been paused';
  end if;

  insert into public.campaign_engagements (
    campaign_id, participant_id, action_kind, status, settle_after, resolved_at
  )
  values (
    p_campaign_id, p_participant_id, 'eligible_like', 'approved', now(), now()
  )
  on conflict (campaign_id, participant_id, action_kind) do nothing
  returning id into v_engagement_id;

  if v_engagement_id is null then
    return jsonb_build_object('status', 'already_recorded');
  end if;

  update public.campaigns
     set escrow_balance = escrow_balance - 2,
         state = case when escrow_balance - 2 < 2 then 'paused' else state end
   where id = p_campaign_id
   returning escrow_balance into v_remaining;

  update public.wallets set available = available + 2 where user_id = p_participant_id;

  insert into public.wallet_transactions (kind, business_key, member_id, source_id)
  values ('campaign_escrow_payout', v_engagement_id, p_participant_id, null)
  returning id into v_tx_id;

  insert into public.wallet_postings (transaction_id, account_id, amount)
  values (v_tx_id, null, -2), (v_tx_id, p_participant_id, 2);

  update public.campaign_engagements
     set transfer_id = v_tx_id
   where id = v_engagement_id;

  return jsonb_build_object(
    'status', 'rewarded',
    'coins', 2,
    'escrow_left', v_remaining
  );
end;
$$;

revoke all on function public.settle_verified_like(uuid, uuid) from public, anon, authenticated;
grant execute on function public.settle_verified_like(uuid, uuid) to service_role;
notify pgrst, 'reload schema';
