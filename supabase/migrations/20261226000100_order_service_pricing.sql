-- Persist selected services and quantity per campaign order and charge the exact
-- server-computed total (`sum(service coins) * quantity`) instead of a flat 25 coins.

alter table public.campaigns
  add column if not exists requested_services text[] not null default '{}',
  add column if not exists order_quantity integer not null default 1;

alter table public.campaigns
  drop constraint if exists campaigns_order_quantity_range;

alter table public.campaigns
  add constraint campaigns_order_quantity_range
    check (order_quantity >= 1 and order_quantity <= 100);

grant insert (requested_services, order_quantity) on public.campaigns to authenticated;

create or replace function private.campaign_order_fee(
  p_platform text,
  p_services text[],
  p_quantity integer
) returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_service text;
  v_seen text[] := '{}';
  v_unit_total integer := 0;
  v_service_cost integer;
  v_qty integer := coalesce(p_quantity, 1);
begin
  -- Legacy listings without requested_services keep the flat publish fee.
  if p_services is null or coalesce(array_length(p_services, 1), 0) = 0 then
    return 25;
  end if;

  if v_qty < 1 or v_qty > 100 then
    raise sqlstate '22023' using message = 'Order quantity must be between 1 and 100';
  end if;

  foreach v_service in array p_services loop
    if v_service = any(v_seen) then
      continue;
    end if;
    v_seen := array_append(v_seen, v_service);

    v_service_cost := case
      when p_platform = 'instagram' then case v_service
        when 'like' then 2
        when 'view' then 1
        when 'share' then 2
        when 'comment' then 2
        when 'repost' then 2
        when 'save' then 2
        when 'story' then 5
        when 'follow' then 4
        else null
      end
      when p_platform = 'youtube' then case v_service
        when 'like' then 2
        when 'view' then 1
        when 'share' then 2
        when 'comment' then 2
        when 'subscribe' then 5
        else null
      end
      when p_platform = 'facebook' then case v_service
        when 'like' then 2
        when 'view' then 1
        when 'share' then 2
        when 'comment' then 2
        when 'follow' then 4
        else null
      end
      else null
    end;

    if v_service_cost is null then
      raise sqlstate '22023' using message = 'Invalid service for platform';
    end if;

    v_unit_total := v_unit_total + v_service_cost;
  end loop;

  if v_unit_total <= 0 then
    return 25;
  end if;

  return v_unit_total * v_qty;
end;
$$;

revoke all on function private.campaign_order_fee(text, text[], integer)
from public, anon, authenticated, service_role;

create or replace function private.charge_listing_publish_fee() returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fee integer;
  transaction_id uuid;
begin
  -- Existing active listings and resumes were published already.
  if new.state <> 'active' or (tg_op = 'UPDATE' and old.state <> 'draft') then
    return new;
  end if;

  fee := private.campaign_order_fee(new.platform, new.requested_services, new.order_quantity);

  -- The predicate is rechecked against the locked wallet row on concurrent writes.
  update public.wallets set available = available - fee
  where user_id = new.owner_id and available >= fee;
  if not found then
    raise sqlstate 'PT409' using message = 'Publishing requires ' || fee || ' available coins';
  end if;

  insert into public.wallet_transactions(kind, business_key, member_id, source_id)
  values ('campaign_publish_fee', new.id, new.owner_id, new.owner_id)
  returning id into transaction_id;

  insert into public.wallet_postings(transaction_id, account_id, amount)
  values (transaction_id, new.owner_id, -fee), (transaction_id, null, fee);

  return new;
end;
$$;

revoke all on function private.charge_listing_publish_fee()
from public, anon, authenticated, service_role;

notify pgrst, 'reload schema';
