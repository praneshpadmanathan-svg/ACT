/* Stripe -> entitlements. The only writer of who has Plus.
 *
 * Stripe calls this, not a browser, so it is deployed with JWT checking off
 * (config.toml) and instead verifies Stripe's signature on every request.
 * Each event id is recorded first in `webhook_events`; a retried delivery
 * finds its id already there and changes nothing.
 *
 * Events to send it (Stripe -> Developers -> Webhooks -> Add endpoint,
 * https://<project>.supabase.co/functions/v1/stripe-webhook):
 *   checkout.session.completed
 *   customer.subscription.created
 *   customer.subscription.updated
 *   customer.subscription.deleted
 *
 * Deploy: npm run supabase:deploy-fn -- stripe-webhook --no-verify-jwt
 * Needs STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET. */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { stripe } from '../_shared/stripe.ts';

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

interface Subscription {
  id: string;
  customer: string;
  status: string;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
  metadata?: { user_id?: string };
}

const STATUS: Record<string, string> = {
  active: 'active',
  trialing: 'trialing',
  past_due: 'past_due',
  unpaid: 'past_due',
  canceled: 'canceled',
  incomplete: 'incomplete',
  incomplete_expired: 'expired',
  paused: 'canceled',
};

Deno.serve(async (req) => {
  if (req.method !== 'POST') return new Response('method not allowed', { status: 405 });
  const secret = Deno.env.get('STRIPE_WEBHOOK_SECRET');
  if (!secret) return new Response('not configured', { status: 503 });

  const payload = await req.text();
  const sig = req.headers.get('Stripe-Signature') ?? '';
  if (!(await verify(payload, sig, secret))) return new Response('bad signature', { status: 400 });

  const event = JSON.parse(payload) as {
    id: string;
    type: string;
    data: { object: Record<string, unknown> };
  };
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  const { error: seen } = await admin
    .from('webhook_events')
    .insert({ provider_event_id: event.id, provider: 'stripe', kind: event.type });
  if (seen) {
    /* 23505: already handled. Anything else: let Stripe retry. */
    return seen.code === '23505'
      ? new Response('duplicate', { status: 200 })
      : new Response('ledger error', { status: 500 });
  }

  try {
    let sub: Subscription | null = null;
    let userId: string | undefined;

    if (event.type === 'checkout.session.completed') {
      const s = event.data.object as { subscription?: string; client_reference_id?: string };
      userId = s.client_reference_id;
      if (s.subscription)
        sub = await stripe<Subscription>(`subscriptions/${s.subscription}`, undefined, 'GET');
    } else if (event.type.startsWith('customer.subscription.')) {
      sub = event.data.object as unknown as Subscription;
    }

    if (sub) {
      userId = userId ?? sub.metadata?.user_id;
      if (!userId) {
        const { data } = await admin
          .from('entitlements')
          .select('user_id')
          .eq('provider_customer_id', sub.customer)
          .maybeSingle();
        userId = data?.user_id;
      }
      if (!userId) throw new Error(`no user for ${sub.id}`);

      const end = sub.current_period_end ?? sub.items?.data?.[0]?.current_period_end;
      const status = STATUS[sub.status] ?? 'expired';
      const { error } = await admin.from('entitlements').upsert({
        user_id: userId,
        plan: 'plus',
        status,
        current_period_end: end ? new Date(end * 1000).toISOString() : null,
        source: 'purchase',
        provider: 'stripe',
        provider_customer_id: sub.customer,
        provider_subscription_id: sub.id,
        updated_at: new Date().toISOString(),
      });
      if (error) throw error;
    }
    return new Response('ok', { status: 200 });
  } catch (e) {
    console.error('webhook failed', event.type, e);
    /* Let Stripe retry: forget the event so the retry is not a duplicate. */
    await admin.from('webhook_events').delete().eq('provider_event_id', event.id);
    return new Response('error', { status: 500 });
  }
});
