/* Stripe -> entitlements. The only writer of who has Plus.
 *
 * Stripe calls this, not a browser, so it is deployed with JWT checking off
 * (config.toml) and verifies Stripe's signature on the raw body instead.
 *
 * For every event it reads the Subscription from Stripe as it is now (never
 * trusting the payload, which can be old or out of order) and hands it to
 * apply_stripe_subscription (migration 0009), which records the event id and
 * applies the change in one transaction, and refuses a copy older than the
 * one it holds. Any failure records nothing and answers 500, so Stripe
 * retries. The decisions live in ../_shared/billing.ts (billing.test.ts).
 *
 * Events to send it (Stripe -> Developers -> Webhooks -> Add destination,
 * https://<project>.supabase.co/functions/v1/stripe-webhook):
 *   checkout.session.completed, invoice.paid, invoice.payment_failed,
 *   customer.subscription.created, customer.subscription.updated,
 *   customer.subscription.deleted
 *
 * Deploy: npm run supabase:deploy-billing
 * Needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { stripe } from '../_shared/stripe.ts';
import {
  handleWebhookEvent,
  type StripeEvent,
  type StripeSubscription,
} from '../_shared/billing.ts';

const TOLERANCE_S = 300;

async function verify(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(
    header.split(',').map((p) => {
      const i = p.indexOf('=');
      return [p.slice(0, i), p.slice(i + 1)];
    }),
  ) as Record<string, string>;
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > TOLERANCE_S) return false;
  const signatures = header
    .split(',')
    .filter((p) => p.startsWith('v1='))
    .map((p) => p.slice(3));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${t}.${payload}`));
  const expected = Array.from(new Uint8Array(mac), (b) => b.toString(16).padStart(2, '0')).join('');
  /* Constant-time compare against each v1 signature. */
  return signatures.some((s) => {
    if (s.length !== expected.length) return false;
    let diff = 0;
    for (let i = 0; i < s.length; i++) diff |= s.charCodeAt(i) ^ expected.charCodeAt(i);
    return diff === 0;
  });
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret || !Deno.env.get('STRIPE_SECRET_KEY'))
    return new Response('not configured', { status: 503 });

  /* The raw body, exactly as sent: the signature is over these bytes. */
  const payload = await req.text();
  const sig = req.headers.get('Stripe-Signature') ?? '';
  if (!(await verify(payload, sig, secret))) return new Response('bad signature', { status: 400 });

  const event = JSON.parse(payload) as StripeEvent;
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const out = await handleWebhookEvent(event, {
    now: () => new Date(),
    getSubscription: (id) =>
      stripe<StripeSubscription>(`subscriptions/${encodeURIComponent(id)}`, undefined, 'GET'),
    async userForCustomer(customerId) {
      const { data } = await admin
        .from('entitlements')
        .select('user_id')
        .eq('provider_customer_id', customerId)
        .maybeSingle();
      return data?.user_id ?? undefined;
    },
    async apply(w) {
      const { data, error } = await admin.rpc('apply_stripe_subscription', {
        p_event_id: w.eventId,
        p_event_type: w.eventType,
        p_user_id: w.userId,
        p_status: w.status,
        p_current_period_end: w.currentPeriodEnd,
        p_cancel_at_period_end: w.cancelAtPeriodEnd,
        p_customer_id: w.customerId,
        p_subscription_id: w.subscriptionId,
        p_synced_at: w.syncedAt,
      });
      if (error) throw new Error(error.code ?? 'rpc_failed');
      return data as 'applied' | 'duplicate' | 'stale';
    },
  });

  if (out.status !== 200) console.error('webhook not applied', event.type, out.result);
  return new Response(out.result, { status: out.status });
});
