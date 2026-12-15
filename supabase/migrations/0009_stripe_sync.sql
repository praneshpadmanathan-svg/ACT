-- 0009 — apply Stripe's subscription state safely.
--
-- The webhook (supabase/functions/stripe-webhook) reads the Subscription from
-- Stripe for every event and calls apply_stripe_subscription, which:
--
--   1. records the event id in webhook_events, and
--   2. writes the account's entitlement row,
--
-- in ONE transaction. If anything fails, neither happens and the webhook
-- answers 500, so Stripe's retry is processed as if for the first time. A
-- delivery that was already applied finds its id and changes nothing.
--
-- Compare-and-set: each write carries `synced_at`, the moment that copy of the
-- Subscription was read from Stripe. The row only takes a copy newer than the
-- one it holds, so an older event that finishes late cannot undo a newer one
-- (say a renewal landing after a cancellation). Events are deliberately not
-- ordered by event.created, which Stripe does not guarantee.
--
-- Also: the status list now holds every Stripe status the app stores as is
-- (unpaid, incomplete_expired, paused), and the row keeps whether the
-- subscription is set to end at the period's end, so the app can say so.

alter table public.entitlements add column if not exists synced_at timestamptz;
alter table public.entitlements add column if not exists cancel_at_period_end boolean not null default false;

alter table public.entitlements drop constraint if exists entitlements_status_check;
alter table public.entitlements
  add constraint entitlements_status_check
  check (status in ('active', 'trialing', 'past_due', 'canceled', 'unpaid',
                    'incomplete', 'incomplete_expired', 'paused', 'expired'));

create unique index if not exists entitlements_subscription_idx
  on public.entitlements (provider_subscription_id)
  where provider_subscription_id is not null;

create or replace function public.apply_stripe_subscription(
  p_event_id             text,
  p_event_type           text,
  p_user_id              uuid,
  p_status               text,
  p_current_period_end   timestamptz,
  p_cancel_at_period_end boolean,
  p_customer_id          text,
  p_subscription_id      text,
  p_synced_at            timestamptz
)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_rows int;
begin
  insert into public.webhook_events (provider_event_id, provider, kind)
  values (p_event_id, 'stripe', p_event_type)
  on conflict (provider_event_id) do nothing;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    return 'duplicate';
  end if;

  insert into public.entitlements as e (
    user_id, plan, status, current_period_end, cancel_at_period_end, source,
    provider, provider_customer_id, provider_subscription_id, synced_at, updated_at
  )
  values (
    p_user_id, 'plus', p_status, p_current_period_end, p_cancel_at_period_end, 'purchase',
    'stripe', p_customer_id, p_subscription_id, p_synced_at, pg_catalog.now()
  )
  on conflict (user_id) do update
    set plan                     = 'plus',
        status                   = excluded.status,
        current_period_end       = excluded.current_period_end,
        cancel_at_period_end     = excluded.cancel_at_period_end,
        source                   = 'purchase',
        provider                 = 'stripe',
        provider_customer_id     = excluded.provider_customer_id,
        provider_subscription_id = excluded.provider_subscription_id,
        synced_at                = excluded.synced_at,
        updated_at               = pg_catalog.now()
    where e.synced_at is null or e.synced_at < excluded.synced_at;
  get diagnostics v_rows = row_count;

  return case when v_rows = 0 then 'stale' else 'applied' end;
end;
$$;

-- Only the webhook, holding the service_role key, may call it.
revoke all on function public.apply_stripe_subscription(text, text, uuid, text, timestamptz, boolean, text, text, timestamptz)
  from public, anon, authenticated;
grant execute on function public.apply_stripe_subscription(text, text, uuid, text, timestamptz, boolean, text, text, timestamptz)
  to service_role;
