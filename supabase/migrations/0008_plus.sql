-- 0008 — Plus: the paid plan, and the server record of who has it.
--
-- 0005 removed the old paywall when the app was free. The app now has a free
-- plan (25 questions a day, counted in the browser) and Plus, sold through
-- Stripe. What someone has paid for is the one piece of state they must not
-- be able to write, so the shape is the one 0003 used: an `entitlements` row
-- per paying account, readable by its owner, writable only by the Stripe
-- webhook running with the service_role key (supabase/functions/stripe-webhook).
--
-- What this keeps from 0003: the `entitlements` table and the `webhook_events`
-- ledger that makes webhook deliveries idempotent. What it removes: the
-- automatic 7-day trial on sign-up (nobody decided to give one) and the
-- redemption codes, which nothing in the app calls any more.
--
-- Re-runnable, and safe on both kinds of project: one where 0005 already
-- dropped these tables, and one (like production in December 2026) where
-- 0005 was never run and they are still there.

-- ---------------------------------------------------------- the old pieces

drop trigger if exists on_auth_user_created on auth.users;
drop function if exists public.start_trial();
drop function if exists public.claim_code(uuid, uuid);
drop table if exists public.redemption_attempts;
drop table if exists public.redemptions;
drop table if exists public.redemption_codes;

-- ------------------------------------------------------------ entitlements

create table if not exists public.entitlements (
  user_id                  uuid primary key references auth.users on delete cascade,
  plan                     text not null default 'free',
  status                   text not null default 'active',
  trial_ends_at            timestamptz,
  current_period_end       timestamptz,
  source                   text,
  provider                 text,
  provider_customer_id     text,
  provider_subscription_id text,
  updated_at               timestamptz not null default now()
);

-- Trial rows the old trigger wrote grant nothing now. Remove them so the
-- only rows left are ones Stripe confirmed.
delete from public.entitlements where source = 'trial' or source is null;

alter table public.entitlements drop constraint if exists entitlements_plan_check;
alter table public.entitlements
  add constraint entitlements_plan_check check (plan in ('free', 'plus'));

alter table public.entitlements drop constraint if exists entitlements_status_check;
alter table public.entitlements
  add constraint entitlements_status_check
  check (status in ('trialing', 'active', 'past_due', 'canceled', 'incomplete', 'expired'));

alter table public.entitlements drop constraint if exists entitlements_source_check;
alter table public.entitlements
  add constraint entitlements_source_check
  check (source is null or source in ('purchase', 'grant'));

alter table public.entitlements alter column status set default 'active';

alter table public.entitlements enable row level security;

-- Read your own row. No insert, update or delete policy: that is the point.
drop policy if exists "read own entitlement" on public.entitlements;
create policy "read own entitlement" on public.entitlements
  for select to authenticated using ((select auth.uid()) = user_id);

create index if not exists entitlements_customer_idx
  on public.entitlements (provider_customer_id);

-- -------------------------------------------------------------- webhook log

create table if not exists public.webhook_events (
  provider_event_id text primary key,
  provider          text not null,
  kind              text,
  received_at       timestamptz not null default now()
);
alter table public.webhook_events enable row level security;
-- Deliberately no policies: only the service_role key, inside the webhook,
-- reads or writes it.
