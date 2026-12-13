/* Start a Stripe Checkout for Plus, for the signed-in caller only.
 *
 * The caller's id comes from their own JWT, never from the request body, and
 * goes to Stripe as `client_reference_id` and subscription metadata, which is
 * how the webhook knows whose account to upgrade. The browser is only ever
 * given Stripe's hosted page to open; no card details pass through here.
 *
 * Deploy: npm run supabase:deploy-fn -- create-checkout
 * Needs STRIPE_SECRET_KEY and STRIPE_PRICE_ID (see ../_shared/stripe.ts). */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { allowedOrigin, cors, json, stripe } from '../_shared/stripe.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' });

  const origin = allowedOrigin(req);
  if (!origin) return json(req, 403, { error: 'origin_not_allowed' });

  const price = Deno.env.get('STRIPE_PRICE_ID');
  if (!Deno.env.get('STRIPE_SECRET_KEY') || !price) {
    return json(req, 503, { error: 'billing_not_configured' });
  }

  const auth = req.headers.get('Authorization') ?? '';
  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: auth } },
    },
  );
  const { data: who, error: whoErr } = await userClient.auth.getUser();
  if (whoErr || !who.user) return json(req, 401, { error: 'not_signed_in' });
  const user = who.user;

  /* Reuse their Stripe customer if they have bought before, so a returning
     subscriber does not end up with two customers and two histories. */
  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data: ent } = await admin
    .from('entitlements')
    .select('provider_customer_id, plan, status, current_period_end')
    .eq('user_id', user.id)
    .maybeSingle();

  if (
    ent?.plan === 'plus' &&
    ['active', 'trialing', 'past_due'].includes(ent.status) &&
    (!ent.current_period_end || new Date(ent.current_period_end) > new Date())
  ) {
    return json(req, 409, { error: 'already_plus' });
  }

  try {
    const session = await stripe<{ url: string }>('checkout/sessions', {
      mode: 'subscription',
      line_items: { 0: { price, quantity: 1 } },
      client_reference_id: user.id,
      customer: ent?.provider_customer_id ?? undefined,
      customer_email: ent?.provider_customer_id ? undefined : user.email,
      subscription_data: { metadata: { user_id: user.id } },
      metadata: { user_id: user.id },
      allow_promotion_codes: 'true',
      success_url: `${origin}/#/upgrade?checkout=success`,
      cancel_url: `${origin}/#/upgrade?checkout=cancelled`,
    });
    return json(req, 200, { url: session.url });
  } catch (e) {
    console.error('checkout failed', e);
    return json(req, 502, { error: 'checkout_failed' });
  }
});
