/* Start a Stripe Checkout for Plus, for the signed-in caller only.
 *
 * The caller's id comes from their own JWT, never from the request body. It
 * goes to Stripe as `client_reference_id` and subscription metadata, which is
 * how the webhook knows whose account to upgrade. The browser is only given
 * the URL of Stripe's hosted page; no card details pass through here.
 *
 * Idempotent: the Stripe customer is created once per account (keyed by the
 * account id and saved before the session is made), and the session is keyed
 * by the browser's request id, so a retried request returns the same session.
 * The decisions live in ../_shared/billing.ts, tested in billing.test.ts.
 *
 * Deploy: npm run supabase:deploy-billing
 * Needs STRIPE_SECRET_KEY and STRIPE_PRICE_ID (see ../_shared/stripe.ts). */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { allowedOrigin, cors, json, stripe } from '../_shared/stripe.ts';
import { requestIdFrom, startCheckout } from '../_shared/billing.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' });

  const origin = allowedOrigin(req);
  if (!origin) return json(req, 403, { error: 'origin_not_allowed' });

  const priceId = Deno.env.get('STRIPE_PRICE_ID');
  if (!Deno.env.get('STRIPE_SECRET_KEY') || !priceId) {
    return json(req, 503, { error: 'billing_not_configured' });
  }

  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    },
  );
  const { data: who, error: whoErr } = await userClient.auth.getUser();
  if (whoErr || !who.user) return json(req, 401, { error: 'not_signed_in' });
  const user = who.user;

  const body = await req.json().catch(() => null);
  const requestId = requestIdFrom(body) ?? crypto.randomUUID();

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );

  try {
    const out = await startCheckout(
      { userId: user.id, email: user.email, requestId, priceId, origin },
      {
        async load(userId) {
          const { data, error } = await admin
            .from('entitlements')
            .select('provider_customer_id, status, plan')
            .eq('user_id', userId)
            .maybeSingle();
          if (error) throw error;
          if (!data) return null;
          return {
            customerId: data.provider_customer_id ?? undefined,
            status: data.plan === 'plus' ? data.status : undefined,
          };
        },
        async saveCustomer(userId, customerId) {
          /* Remember the customer on the account's row, making a free row if
             there is none. It grants nothing; the webhook turns it into Plus. */
          const { data: updated, error } = await admin
            .from('entitlements')
            .update({ provider: 'stripe', provider_customer_id: customerId })
            .eq('user_id', userId)
            .select('user_id');
          if (error) throw error;
          if (updated && updated.length > 0) return;
          const { error: insErr } = await admin.from('entitlements').insert({
            user_id: userId,
            plan: 'free',
            status: 'incomplete',
            provider: 'stripe',
            provider_customer_id: customerId,
          });
          /* 23505: a second tab got there first with the same customer. */
          if (insErr && insErr.code !== '23505') throw insErr;
        },
        createCustomer: (params, key) => stripe<{ id: string }>('customers', params, 'POST', key),
        createSession: (params, key) =>
          stripe<{ id: string; url: string }>('checkout/sessions', params, 'POST', key),
      },
    );
    return out.ok ? json(req, 200, { url: out.url }) : json(req, 409, { error: out.error });
  } catch (e) {
    console.error('checkout failed', e instanceof Error ? e.message : 'unknown');
    return json(req, 502, { error: 'checkout_failed' });
  }
});
