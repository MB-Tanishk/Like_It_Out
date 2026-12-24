-- v2 Unlimited Coin Economy (confirmed by owner on 24 December 2026):
-- 1. Refund any trapped campaign escrow back to owner wallets.
-- 2. Publishing/pausing/removing posts is FREE (0 coins locked).
-- 3. Every post receives UNLIMITED likes/shares/feedback regardless of owner balance.
-- 4. Eligible actions always credit +2 coins from system issuance (balanced double-entry).

-- Refund remaining escrow balances to owner wallets.
do $$
declare
  v_row record;
  v_tx_id uuid;
begin
  for v_row in
    select id, owner_id, escrow_balance
      from public.campaigns
     where escrow_balance > 0
  loop
    update public.wallets
       set available = available + v_row.escrow_balance
     where user_id = v_row.owner_id;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_refund', gen_random_uuid(), v_row.owner_id, null)
    returning id into v_tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (v_tx_id, null, -v_row.escrow_balance), (v_tx_id, v_row.owner_id, v_row.escrow_balance);

    update public.campaigns
       set escrow_balance = 0
     where id = v_row.id;
  end loop;
end;
$$;

-- Drop escrow lock/refund trigger so publishing requires 0 coins and only enforces OAuth gate.
drop trigger if exists manage_campaign_escrow on public.campaigns;

create or replace function private.enforce_publish_oauth_only() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (tg_op = 'INSERT' and new.state = 'active')
     or (tg_op = 'UPDATE' and old.state = 'draft' and new.state = 'active') then
    if not private.member_has_oauth(new.owner_id) then
      raise sqlstate 'PT403' using message = 'Connect an Instagram, Facebook, or YouTube account first';
    end if;
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_publish_oauth_only() from public, anon, authenticated, service_role;

drop trigger if exists enforce_publish_oauth_only on public.campaigns;
create trigger enforce_publish_oauth_only
after insert or update of state on public.campaigns
for each row execute function private.enforce_publish_oauth_only();

-- Update settle_verified_like: unlimited likes, NEVER blocks on owner balance or escrow.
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
  v_engagement_id uuid;
  v_tx_id uuid;
begin
  if p_participant_id is null or not private.member_is_active(p_participant_id) then
    raise insufficient_privilege using message = 'Account must be active';
  end if;

  select owner_id, state
    into v_owner_id, v_state
    from public.campaigns
   where id = p_campaign_id;

  if v_owner_id is null or v_state <> 'active' then
    raise sqlstate 'P0002' using message = 'Listing is not available';
  end if;

  if v_owner_id = p_participant_id then
    raise check_violation using message = 'Cannot reward your own post';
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

  update public.wallets set available = available + 2 where user_id = p_participant_id;

  insert into public.wallet_transactions (kind, business_key, member_id, source_id)
  values ('campaign_escrow_payout', v_engagement_id, p_participant_id, null)
  returning id into v_tx_id;

  insert into public.wallet_postings (transaction_id, account_id, amount)
  values (v_tx_id, null, -2), (v_tx_id, p_participant_id, 2);

  update public.campaign_engagements
     set transfer_id = v_tx_id
   where id = v_engagement_id;

  return jsonb_build_object('status', 'rewarded', 'coins', 2);
end;
$$;

-- Update record_campaign_engagement: unlimited shares/feedback/likes, NEVER checks escrow or owner balance.
create or replace function public.record_campaign_engagement(
  p_campaign_id uuid,
  p_action_kind text,
  p_feedback_text text default null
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
  v_platform text;
  v_cooldown timestamptz;
  v_engagement_id uuid;
  v_tx_id uuid;
  v_clean_feedback text := nullif(trim(coalesce(p_feedback_text, '')), '');
begin
  if v_participant_id is null or not private.member_is_active(v_participant_id) then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if not private.member_has_oauth(v_participant_id) then
    raise sqlstate 'PT403' using message = 'Connect an Instagram, Facebook, or YouTube account first';
  end if;

  select earning_cooldown_until into v_cooldown from public.users where id = v_participant_id;
  if v_cooldown is not null and v_cooldown > now() then
    raise sqlstate 'PT429' using message = 'Your account is on a temporary earning cooldown';
  end if;

  if p_action_kind is null or p_action_kind not in ('eligible_like', 'eligible_share', 'in_app_feedback') then
    raise invalid_parameter_value using message = 'Unsupported action';
  end if;

  select owner_id, state, platform
    into v_owner_id, v_state, v_platform
    from public.campaigns
   where id = p_campaign_id;

  if v_owner_id is null or v_state <> 'active' then
    raise sqlstate 'P0002' using message = 'Listing is not available';
  end if;

  if v_owner_id = v_participant_id then
    raise check_violation using message = 'Cannot reward your own post';
  end if;

  if v_platform in ('youtube', 'x') and p_action_kind <> 'in_app_feedback' then
    raise invalid_parameter_value using message = 'Only in-app feedback is rewarded on this platform';
  end if;

  if p_action_kind = 'in_app_feedback' and (v_clean_feedback is null or char_length(v_clean_feedback) < 10) then
    raise invalid_parameter_value using message = 'Write at least 10 characters of genuine feedback';
  end if;

  insert into public.campaign_engagements (
    campaign_id, participant_id, action_kind, status, feedback_text, settle_after
  )
  values (
    p_campaign_id,
    v_participant_id,
    p_action_kind,
    case when p_action_kind = 'in_app_feedback' then 'approved' else 'pending' end,
    case when p_action_kind = 'in_app_feedback' then v_clean_feedback else null end,
    now() + interval '24 hours'
  )
  on conflict (campaign_id, participant_id, action_kind) do nothing
  returning id into v_engagement_id;

  if v_engagement_id is null then
    return jsonb_build_object('status', 'already_recorded');
  end if;

  if p_action_kind = 'in_app_feedback' then
    update public.wallets set available = available + 2 where user_id = v_participant_id;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_payout', v_engagement_id, v_participant_id, null)
    returning id into v_tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (v_tx_id, null, -2), (v_tx_id, v_participant_id, 2);

    update public.campaign_engagements
       set transfer_id = v_tx_id,
           resolved_at = now()
     where id = v_engagement_id;

    return jsonb_build_object('status', 'rewarded', 'coins', 2);
  end if;

  return jsonb_build_object('status', 'pending', 'coins', 2);
end;
$$;

-- Update review_campaign_engagement: flagging just cancels + records strike (no escrow return needed).
create or replace function public.review_campaign_engagement(
  p_engagement_id uuid,
  p_decision text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_eng record;
  v_tx_id uuid;
  v_strikes integer;
begin
  if v_owner_id is null or not private.member_is_active(v_owner_id) then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  if p_decision not in ('approve', 'flag') then
    raise invalid_parameter_value using message = 'Decision must be approve or flag';
  end if;

  select e.*, c.owner_id as campaign_owner_id
    into v_eng
    from public.campaign_engagements e
    join public.campaigns c on c.id = e.campaign_id
   where e.id = p_engagement_id
   for update of e;

  if not found or v_eng.campaign_owner_id <> v_owner_id then
    raise insufficient_privilege using message = 'Not authorized to review this claim';
  end if;

  if v_eng.status <> 'pending' then
    return jsonb_build_object('status', 'already_resolved');
  end if;

  if p_decision = 'approve' then
    update public.wallets set available = available + 2 where user_id = v_eng.participant_id;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_payout', v_eng.id, v_eng.participant_id, null)
    returning id into v_tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (v_tx_id, null, -2), (v_tx_id, v_eng.participant_id, 2);

    update public.campaign_engagements
       set status = 'approved',
           transfer_id = v_tx_id,
           resolved_at = now(),
           resolved_by = v_owner_id
     where id = v_eng.id;

    return jsonb_build_object('status', 'approved');
  end if;

  update public.campaign_engagements
     set status = 'flagged',
         resolved_at = now(),
         resolved_by = v_owner_id
   where id = v_eng.id;

  update public.users
     set strike_count = strike_count + 1,
         earning_cooldown_until = case
           when strike_count + 1 >= 3 then now() + interval '48 hours'
           else earning_cooldown_until
         end
   where id = v_eng.participant_id
   returning strike_count into v_strikes;

  return jsonb_build_object('status', 'flagged', 'strikes', v_strikes);
end;
$$;

notify pgrst, 'reload schema';
