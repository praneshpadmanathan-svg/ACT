/* Open Stripe's customer portal for the signed-in caller, where they change
 * card, see invoices or cancel (at the end of the paid period). The customer
 * is looked up from the caller's own account, never taken from the request.
 *
 * Deploy: npm run supabase:deploy-billing
 * Needs STRIPE_SECRET_KEY, and the portal set up once in Stripe
 * (Settings -> Billing -> Customer portal). */

import { createClient } from 'jsr:@supabase/supabase-js@2';
import { allowedOrigin, cors, json, stripe } from '../_shared/stripe.ts';
import { idempotencyKey, requestIdFrom } from '../_shared/billing.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json(req, 405, { error: 'method_not_allowed' });
  const origin = allowedOrigin(req);
  if (!origin) return json(req, 403, { error: 'origin_not_allowed' });
  if (!Deno.env.get('STRIPE_SECRET_KEY'))
    return json(req, 503, { error: 'billing_not_configured' });

  const userClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    },
  );
  const { data: who } = await userClient.auth.getUser();
  if (!who?.user) return json(req, 401, { error: 'not_signed_in' });

  const admin = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
  );
  const { data: ent } = await admin
    .from('entitlements')
    .select('provider_customer_id')
    .eq('user_id', who.user.id)
    .maybeSingle();
  if (!ent?.provider_customer_id) return json(req, 404, { error: 'no_subscription' });

  const body = await req.json().catch(() => null);
  const requestId = requestIdFrom(body) ?? crypto.randomUUID();

  try {
    const portal = await stripe<{ url: string }>(
      'billing_portal/sessions',
      { customer: ent.provider_customer_id, return_url: `${origin}/#/settings` },
      'POST',
      idempotencyKey.portal(who.user.id, requestId),
    );
    return json(req, 200, { url: portal.url });
  } catch (e) {
    console.error('portal failed', e instanceof Error ? e.message : 'unknown');
    return json(req, 502, { error: 'portal_failed' });
  }
});
