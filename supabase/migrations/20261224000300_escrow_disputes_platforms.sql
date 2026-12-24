-- Phase A: 25-coin refundable Campaign Escrow, 24h Owner-Verified Claims,
-- In-App Feedback (YouTube & X), 3-Strike Trust Rule, OAuth Connect Gate,
-- global unique canonical URLs, and all 11 India-available platforms.

-- 1. Expand wallet_transactions allowed kinds for escrow + feedback.
alter table public.wallet_transactions
  drop constraint if exists wallet_transactions_valid_transfer,
  add constraint wallet_transactions_valid_transfer check (
    (kind = 'welcome_grant' and source_id is null and business_key = member_id)
    or (kind in ('eligible_like', 'eligible_share', 'in_app_feedback') and source_id is not null and source_id <> member_id)
    or (kind = 'campaign_publish_fee' and source_id is not null and source_id = member_id)
    or (kind = 'campaign_escrow_lock' and source_id is not null and source_id = member_id)
    or (kind = 'campaign_escrow_refund' and source_id is null)
    or (kind = 'campaign_escrow_payout' and source_id is null)
  );

-- 2. Expand campaigns platform allowlist to 11 India-available platforms (TikTok hidden).
alter table public.campaigns
  drop constraint if exists campaigns_check,
  drop constraint if exists campaigns_platform_check;

alter table public.campaigns
  add column if not exists escrow_balance integer not null default 0 check (escrow_balance >= 0),
  add constraint campaigns_platform_allowlist check (
    platform in (
      'instagram', 'facebook', 'youtube', 'threads', 'linkedin',
      'snapchat', 'pinterest', 'reddit', 'x', 'moj', 'sharechat'
    )
    and canonical_url ~ '^https://'
  );

-- Global unique canonical URL across non-removed listings (D-07).
create unique index if not exists campaigns_global_canonical_url_idx
  on public.campaigns (canonical_url)
  where state <> 'removed';

-- Backfill existing active listings with initial 25-coin escrow so live feed stays active.
update public.campaigns
   set escrow_balance = 25
 where state = 'active' and escrow_balance = 0;

-- 3. Add 3-Strike Trust Rule fields on public.users.
alter table public.users
  add column if not exists strike_count integer not null default 0 check (strike_count >= 0),
  add column if not exists earning_cooldown_until timestamptz;

-- 4. Upgrade campaign_engagements for 24h pending escrow + in-app feedback + disputes.
alter table public.campaign_engagements
  drop constraint if exists campaign_engagements_action_kind_check;

alter table public.campaign_engagements
  add constraint campaign_engagements_action_kind_check
    check (action_kind in ('eligible_like', 'eligible_share', 'in_app_feedback')),
  add column if not exists status text not null default 'pending'
    check (status in ('pending', 'approved', 'auto_settled', 'flagged', 'cancelled')),
  add column if not exists feedback_text text
    check (feedback_text is null or char_length(trim(feedback_text)) between 10 and 500),
  add column if not exists settle_after timestamptz not null default (now() + interval '24 hours'),
  add column if not exists resolved_at timestamptz,
  add column if not exists resolved_by uuid references public.users (id);

-- Existing already-settled claims stay approved.
update public.campaign_engagements
   set status = 'approved',
       resolved_at = coalesce(resolved_at, created_at)
 where transfer_id is not null and status = 'pending';

create index if not exists campaign_engagements_pending_settle_idx
  on public.campaign_engagements (settle_after)
  where status = 'pending';

-- 5. Helper: check if member has connected OAuth account (IG / FB / YT).
create or replace function private.member_has_oauth(member_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.social_connections sc
     where sc.user_id = member_id
       and sc.provider in ('instagram', 'facebook', 'youtube')
  )
$$;

-- 6. Replace publish fee trigger with refundable 25-coin Campaign Escrow lock/refund.
drop trigger if exists charge_listing_publish_fee on public.campaigns;

create or replace function private.manage_campaign_escrow() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  escrow_chunk constant integer := 25;
  tx_id uuid;
  refund_amount integer := 0;
  pending_row record;
begin
  -- Publishing a new active listing (or draft -> active): lock 25 coins into escrow.
  if (tg_op = 'INSERT' and new.state = 'active')
     or (tg_op = 'UPDATE' and old.state = 'draft' and new.state = 'active') then
    if not private.member_has_oauth(new.owner_id) then
      raise sqlstate 'PT403' using message = 'Connect an Instagram, Facebook, or YouTube account first';
    end if;

    update public.wallets
       set available = available - escrow_chunk
     where user_id = new.owner_id and available >= escrow_chunk;
    if not found then
      raise sqlstate 'PT409' using message = 'Publishing requires 25 available coins for refundable escrow';
    end if;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_lock', gen_random_uuid(), new.owner_id, new.owner_id)
    returning id into tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (tx_id, new.owner_id, -escrow_chunk), (tx_id, null, escrow_chunk);

    update public.campaigns
       set escrow_balance = escrow_balance + escrow_chunk
     where id = new.id;
    return new;
  end if;

  -- Resuming a paused listing requires at least 2 coins in escrow.
  if tg_op = 'UPDATE' and old.state = 'paused' and new.state = 'active' and new.escrow_balance < 2 then
    raise sqlstate 'PT409' using message = 'Add 25 coins escrow to resume this listing';
  end if;

  -- Pausing or removing a listing refunds unused escrow + cancels pending claims (D-07).
  if tg_op = 'UPDATE' and old.state = 'active' and new.state in ('paused', 'removed') then
    for pending_row in
      update public.campaign_engagements
         set status = 'cancelled',
             resolved_at = now(),
             resolved_by = new.owner_id
       where campaign_id = new.id and status = 'pending'
       returning id
    loop
      refund_amount := refund_amount + 2;
    end loop;

    refund_amount := refund_amount + old.escrow_balance;
    if refund_amount > 0 then
      update public.campaigns set escrow_balance = 0 where id = new.id;
      update public.wallets set available = available + refund_amount where user_id = new.owner_id;

      insert into public.wallet_transactions (kind, business_key, member_id, source_id)
      values ('campaign_escrow_refund', gen_random_uuid(), new.owner_id, null)
      returning id into tx_id;

      insert into public.wallet_postings (transaction_id, account_id, amount)
      values (tx_id, null, -refund_amount), (tx_id, new.owner_id, refund_amount);
    end if;
  end if;

  return new;
end;
$$;

revoke all on function private.manage_campaign_escrow() from public, anon, authenticated, service_role;

create trigger manage_campaign_escrow
after insert or update of state on public.campaigns
for each row execute function private.manage_campaign_escrow();

-- 7. Top up campaign escrow (+25 coins from owner wallet, auto-resumes if paused).
create or replace function public.top_up_campaign_escrow(p_campaign_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_owner_id uuid := auth.uid();
  v_state text;
  v_new_escrow integer;
  v_tx_id uuid;
  escrow_chunk constant integer := 25;
begin
  if v_owner_id is null or not private.member_is_active(v_owner_id) then
    raise insufficient_privilege using message = 'Authentication required';
  end if;

  select state into v_state
    from public.campaigns
   where id = p_campaign_id and owner_id = v_owner_id and state <> 'removed'
   for update;
  if not found then
    raise sqlstate 'P0002' using message = 'Listing not found';
  end if;

  update public.wallets
     set available = available - escrow_chunk
   where user_id = v_owner_id and available >= escrow_chunk;
  if not found then
    raise sqlstate 'PT409' using message = 'Top-up requires 25 available coins';
  end if;

  insert into public.wallet_transactions (kind, business_key, member_id, source_id)
  values ('campaign_escrow_lock', gen_random_uuid(), v_owner_id, v_owner_id)
  returning id into v_tx_id;

  insert into public.wallet_postings (transaction_id, account_id, amount)
  values (v_tx_id, v_owner_id, -escrow_chunk), (v_tx_id, null, escrow_chunk);

  update public.campaigns
     set escrow_balance = escrow_balance + escrow_chunk,
         state = case when state = 'paused' then 'active' else state end
   where id = p_campaign_id
   returning escrow_balance into v_new_escrow;

  return jsonb_build_object('status', 'topped_up', 'escrow_balance', v_new_escrow);
end;
$$;

revoke all on function public.top_up_campaign_escrow(uuid) from public, anon;
grant execute on function public.top_up_campaign_escrow(uuid) to authenticated;

-- 8. Replace record_campaign_engagement:
--    - Enforces OAuth Connect Gate (IG/FB/YT connected)
--    - Enforces 3-Strike cooldown
--    - Enforces YouTube/X = in_app_feedback only
--    - Moves 2 coins from campaign.escrow_balance into pending 24h claim (auto-pauses when escrow < 2)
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
  v_escrow integer;
  v_cooldown timestamptz;
  v_engagement_id uuid;
  v_remaining_escrow integer;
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

  select owner_id, state, platform, escrow_balance
    into v_owner_id, v_state, v_platform, v_escrow
    from public.campaigns
   where id = p_campaign_id
   for update;

  if v_owner_id is null or v_state <> 'active' then
    raise sqlstate 'P0002' using message = 'Listing is not available';
  end if;

  if v_owner_id = v_participant_id then
    raise check_violation using message = 'Cannot reward your own post';
  end if;

  -- YouTube and X allow ONLY in-app feedback (policy-safe, D-04).
  if v_platform in ('youtube', 'x') and p_action_kind <> 'in_app_feedback' then
    raise invalid_parameter_value using message = 'Only in-app feedback is rewarded on this platform';
  end if;

  if p_action_kind = 'in_app_feedback' and (v_clean_feedback is null or char_length(v_clean_feedback) < 10) then
    raise invalid_parameter_value using message = 'Write at least 10 characters of genuine feedback';
  end if;

  if v_escrow < 2 then
    update public.campaigns set state = 'paused' where id = p_campaign_id;
    raise sqlstate 'PT409' using message = 'This listing escrow is empty and has been paused';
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

  update public.campaigns
     set escrow_balance = escrow_balance - 2,
         state = case when escrow_balance - 2 < 2 then 'paused' else state end
   where id = p_campaign_id
   returning escrow_balance into v_remaining_escrow;

  -- In-app feedback is 100% verifiable inside Like It Out → settle +2 immediately!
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

    return jsonb_build_object(
      'status', 'rewarded',
      'coins', 2,
      'escrow_left', v_remaining_escrow
    );
  end if;

  return jsonb_build_object(
    'status', 'pending',
    'coins', 2,
    'escrow_left', v_remaining_escrow
  );
end;
$$;

revoke all on function public.record_campaign_engagement(uuid, text, text) from public, anon;
grant execute on function public.record_campaign_engagement(uuid, text, text) to authenticated;

-- 9. Owner review RPC: approve pending claim (+2 payout) OR flag fake (3-strike rule + refund 2 to escrow).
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

  select e.*, c.owner_id as campaign_owner_id, c.state as campaign_state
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

  -- Flag fake: return 2 coins to escrow (or owner wallet if paused/removed) + 3-strike rule.
  update public.campaign_engagements
     set status = 'flagged',
         resolved_at = now(),
         resolved_by = v_owner_id
   where id = v_eng.id;

  if v_eng.campaign_state = 'active' then
    update public.campaigns set escrow_balance = escrow_balance + 2 where id = v_eng.campaign_id;
  else
    update public.wallets set available = available + 2 where user_id = v_owner_id;
    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_refund', v_eng.id, v_owner_id, null)
    returning id into v_tx_id;
    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (v_tx_id, null, -2), (v_tx_id, v_owner_id, 2);
  end if;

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

revoke all on function public.review_campaign_engagement(uuid, text) from public, anon;
grant execute on function public.review_campaign_engagement(uuid, text) to authenticated;

-- 10. Auto-settle uncontested pending claims past 24 hours.
create or replace function public.settle_due_engagements()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row record;
  v_tx_id uuid;
  v_count integer := 0;
begin
  for v_row in
    select id, participant_id
      from public.campaign_engagements
     where status = 'pending' and settle_after <= now()
     for update skip locked
  loop
    update public.wallets set available = available + 2 where user_id = v_row.participant_id;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_escrow_payout', v_row.id, v_row.participant_id, null)
    returning id into v_tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (v_tx_id, null, -2), (v_tx_id, v_row.participant_id, 2);

    update public.campaign_engagements
       set status = 'auto_settled',
           transfer_id = v_tx_id,
           resolved_at = now()
     where id = v_row.id;

    v_count := v_count + 1;
  end loop;
  return v_count;
end;
$$;

revoke all on function public.settle_due_engagements() from public, anon;
grant execute on function public.settle_due_engagements() to authenticated;
