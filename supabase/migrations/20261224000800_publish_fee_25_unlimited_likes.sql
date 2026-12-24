-- Final D-06 Economy Rule (confirmed by owner on 24 December 2026):
-- 1. Publishing a post costs 25 coins (one-time fee, balanced double-entry).
-- 2. Once published, a post receives UNLIMITED likes/shares/feedback with NO cap
--    and NO owner-balance check. Liker always earns +2 coins.
drop trigger if exists enforce_publish_oauth_only on public.campaigns;

create or replace function private.enforce_publish_fee_and_oauth() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fee constant integer := 25;
  tx_id uuid;
begin
  if (tg_op = 'INSERT' and new.state = 'active')
     or (tg_op = 'UPDATE' and old.state = 'draft' and new.state = 'active') then
    if not private.member_has_oauth(new.owner_id) then
      raise sqlstate 'PT403' using message = 'Connect an Instagram, Facebook, or YouTube account first';
    end if;

    update public.wallets
       set available = available - fee
     where user_id = new.owner_id and available >= fee;
    if not found then
      raise sqlstate 'PT409' using message = 'Publishing requires 25 available coins';
    end if;

    insert into public.wallet_transactions (kind, business_key, member_id, source_id)
    values ('campaign_publish_fee', gen_random_uuid(), new.owner_id, new.owner_id)
    returning id into tx_id;

    insert into public.wallet_postings (transaction_id, account_id, amount)
    values (tx_id, new.owner_id, -fee), (tx_id, null, fee);
  end if;
  return new;
end;
$$;

revoke all on function private.enforce_publish_fee_and_oauth() from public, anon, authenticated, service_role;

drop trigger if exists enforce_publish_fee_and_oauth on public.campaigns;
create trigger enforce_publish_fee_and_oauth
after insert or update of state on public.campaigns
for each row execute function private.enforce_publish_fee_and_oauth();

notify pgrst, 'reload schema';
