-- Allow owners to re-list a post URL after removing their previous listing.
-- Global uniqueness for non-removed listings is enforced by
-- campaigns_global_canonical_url_idx (where state <> 'removed').
alter table public.campaigns
  drop constraint if exists campaigns_owner_id_canonical_url_key;
