/* What the three Plus functions share: which sites may call them, and a
 * small Stripe client that talks to the REST API with fetch, so there is no
 * SDK version to keep in step.
 *
 * Secrets, set once in Supabase -> Edge Functions -> Secrets:
 *   STRIPE_SECRET_KEY      sk_test_... while testing, sk_live_... at launch
 *   STRIPE_PRICE_ID        price_... for Plus
 *   STRIPE_WEBHOOK_SECRET  whsec_... from the webhook endpoint in Stripe
 *   SITE_URL               optional, comma-separated extra origins
 * SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are injected
 * by the platform. None of these is ever logged or sent to the browser. */

import { STRIPE_VERSION } from './billing.ts';

const DEFAULT_ORIGINS = ['https://act-red.vercel.app', 'http://localhost:5173'];
/* This project's own Vercel previews, so Plus can be tested before launch. */
const PREVIEW = /^https:\/\/act-[a-z0-9-]+-praneshpadmanathan-4534s-projects\.vercel\.app$/;

const EXTRA = (Deno.env.get('SITE_URL') ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/$/, ''))
  .filter(Boolean);

export function allowedOrigin(req: Request): string | null {
  const origin = (req.headers.get('Origin') ?? '').replace(/\/$/, '');
  if (DEFAULT_ORIGINS.includes(origin) || EXTRA.includes(origin) || PREVIEW.test(origin)) {
    return origin;
  }
  return null;
}

export function cors(req: Request): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': allowedOrigin(req) ?? DEFAULT_ORIGINS[0],
    Vary: 'Origin',
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '3600',
  };
}

export function json(req: Request, status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(req), 'Content-Type': 'application/json' },
  });
}

/** Form-encode nested params the way Stripe's API expects. */
function encode(params: Record<string, unknown>, prefix = ''): string[] {
  const out: string[] = [];
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === 'object') out.push(...encode(v as Record<string, unknown>, key));
    else out.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(v))}`);
  }
  return out;
}

export async function stripe<T = Record<string, unknown>>(
  path: string,
  params?: Record<string, unknown>,
  method: 'GET' | 'POST' = 'POST',
  idempotencyKey?: string,
): Promise<T> {
  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) throw new Error('billing_not_configured');
  const body = params ? encode(params).join('&') : undefined;
  const res = await fetch(
    `https://api.stripe.com/v1/${path}${method === 'GET' && body ? `?${body}` : ''}`,
    {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        'Content-Type': 'application/x-www-form-urlencoded',
        'Stripe-Version': STRIPE_VERSION,
        ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
      },
      body: method === 'POST' ? body : undefined,
    },
  );
  const data = await res.json();
  /* Only Stripe's error type and code are surfaced, never the request. */
  if (!res.ok)
    throw new Error(`stripe_${res.status}_${data?.error?.code ?? data?.error?.type ?? 'error'}`);
  return data as T;
}
