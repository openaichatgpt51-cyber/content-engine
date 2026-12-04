-- Admin client summary: add all-time and 30-day published counts.
-- "Published" = at least one platform went out (status DONE/PARTIAL, or any
-- *_posted = 'YES'), so a post that published on LinkedIn or X counts even if
-- its overall status ended up as something else.
-- Requires 20261119000000_usage_metering.sql to have been run first.

create or replace view public.admin_client_summary as
select
  c.id as client_id,
  c.email,
  c.company_name,
  c.contact_name,
  c.lifecycle,
  coalesce(c.max_brands, 1) as max_brands,
  c.created_at,
  (select count(*) from public.brands b where b.client_id = c.id)::int as brands,
  (select max(p.created_at) from public.posts p where p.client_id = c.id) as last_post_at,
  (select count(*) from public.posts p
     where p.client_id = c.id and p.created_at > now() - interval '30 days')::int as posts_30d,
  (select count(*) from public.posts p
     where p.client_id = c.id and p.posting_status = 'AWAITING_APPROVAL'
       and p.created_at < now() - interval '48 hours')::int as stale_approvals,
  (select count(*) from public.posts p
     where p.client_id = c.id and p.posting_status in ('PENDING','HALTED')
       and least(
         coalesce(p.linkedin_scheduled_time, 'infinity'),
         coalesce(p.instagram_scheduled_time, 'infinity'),
         coalesce(p.twitter_scheduled_time, 'infinity')
       ) between now() and now() + interval '7 days')::int as scheduled_7d,
  coalesce(s.posting_paused, false) as posting_paused,
  -- added 2026-11-19
  (select count(*) from public.posts p
     where p.client_id = c.id and p.created_at >= public.lagos_day_start())::int as posts_today,
  (select count(*) from public.posts p
     where p.client_id = c.id and p.created_at >= public.lagos_month_start())::int as posts_month,
  (select count(*) from public.posts p where p.client_id = c.id)::int as posts_total,
  (select count(*) from public.generation_events g
     where g.client_id = c.id and g.status = 'accepted' and g.created_at >= public.lagos_day_start())::int as generations_today,
  (select count(*) from public.generation_events g
     where g.client_id = c.id and g.status = 'accepted' and g.created_at >= public.lagos_month_start())::int as generations_month,
  c.usage_metering,
  c.monthly_post_limit,
  -- added 2026-12-04: published counts (any platform went out)
  (select count(*) from public.posts p where p.client_id = c.id and (p.posting_status in ('DONE','PARTIAL') or p.linkedin_posted = 'YES' or p.twitter_posted = 'YES' or p.instagram_posted = 'YES'))::int as published_total,
  (select count(*) from public.posts p where p.client_id = c.id and (p.posting_status in ('DONE','PARTIAL') or p.linkedin_posted = 'YES' or p.twitter_posted = 'YES' or p.instagram_posted = 'YES')
     and p.created_at > now() - interval '30 days')::int as published_30d,
  (select max(greatest(p.linkedin_posted_at, p.twitter_posted_at, p.instagram_posted_at))
     from public.posts p where p.client_id = c.id and (p.posting_status in ('DONE','PARTIAL') or p.linkedin_posted = 'YES' or p.twitter_posted = 'YES' or p.instagram_posted = 'YES')) as last_published_at
from public.clients c
left join public.account_settings s on s.client_id = c.id
where not exists (select 1 from public.admin_users a where a.user_id = c.id);

revoke all on public.admin_client_summary from anon, authenticated;
