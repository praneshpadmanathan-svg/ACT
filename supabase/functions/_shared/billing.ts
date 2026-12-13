/* The decisions behind Plus billing, kept free of Deno, Supabase and fetch so
 * they can be tested with Stripe faked (billing.test.ts). The three Edge
 * Functions wire these to the real Stripe API and the real database.
 *
 * Who has Plus follows the Stripe Subscription's status, read fresh from
 * Stripe each time, never from a webhook payload:
 *
 *   active, trialing   Plus
 *   past_due           Plus, while Stripe retries the card (Smart Retries).
 *                      The app asks them to update their card. When the
 *                      retries run out Stripe moves the subscription to
 *                      canceled or unpaid, and Plus ends then.
 *   everything else    Free: canceled, unpaid, incomplete,
 *                      incomplete_expired, paused.
 *
 * Someone who cancels in the portal keeps Plus to the end of the period they
 * paid for, because Stripe keeps the subscription `active` with
 * cancel_at_period_end until then and only then marks it canceled. */

export const PLUS_STATUSES = ['active', 'trialing', 'past_due'] as const;

/** The status values the entitlements table accepts (migration 0009). */
export const STATUSES = [
  'active',
  'trialing',
  'past_due',
  'canceled',
  'unpaid',
  'incomplete',
  'incomplete_expired',
  'paused',
] as const;
export type Status = (typeof STATUSES)[number];

/** The Stripe API version every call is pinned to, so the shape of what comes
 *  back cannot change under the code when the account's default moves.
 *  2025-09-30.clover: flexible billing mode, period ends on subscription
 *  items, an invoice's subscription under parent.subscription_details. */
export const STRIPE_VERSION = '2025-09-30.clover';

/** Events the webhook endpoint should send. */
export const WEBHOOK_EVENTS = [
  'checkout.session.completed',
  'invoice.paid',
  'invoice.payment_failed',
  'customer.subscription.created',
  'customer.subscription.updated',
  'customer.subscription.deleted',
] as const;

export interface StripeSubscription {
  id: string;
  customer: string | { id: string };
  status: string;
  cancel_at_period_end?: boolean;
  current_period_end?: number;
  items?: { data?: { current_period_end?: number }[] };
  metadata?: Record<string, string | undefined>;
}

export interface StripeEvent {
  id: string;
  type: string;
  data: { object: Record<string, unknown> };
}

export function grantsPlus(status: string): boolean {
  return (PLUS_STATUSES as readonly string[]).includes(status);
}

export function normaliseStatus(status: string): Status {
  return (STATUSES as readonly string[]).includes(status) ? (status as Status) : 'incomplete';
}

const idOf = (v: unknown): string | undefined =>
  typeof v === 'string'
    ? v
    : v && typeof v === 'object' && 'id' in v
      ? String((v as { id: unknown }).id)
      : undefined;

/** The Subscription an event is about, whichever kind of event it is. */
export function subscriptionIdOf(event: StripeEvent): string | undefined {
  const o = event.data.object;
  if (event.type === 'checkout.session.completed') {
    return o.mode === 'subscription' ? idOf(o.subscription) : undefined;
  }
  if (event.type.startsWith('invoice.')) {
    const parent = o.parent as { subscription_details?: { subscription?: unknown } } | undefined;
    /* Older API versions put it at the top level. */
    return idOf(parent?.subscription_details?.subscription) ?? idOf(o.subscription);
  }
  if (event.type.startsWith('customer.subscription.')) return idOf(o.id);
  return undefined;
}

/** The account a checkout belongs to: client_reference_id, set server-side
 *  from the caller's own session when the checkout was created. */
export function userIdOfCheckout(event: StripeEvent): string | undefined {
  if (event.type !== 'checkout.session.completed') return undefined;
  const ref = event.data.object.client_reference_id;
  return typeof ref === 'string' && ref ? ref : undefined;
}

export interface EntitlementWrite {
  eventId: string;
  eventType: string;
  userId: string;
  status: Status;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  customerId: string;
  subscriptionId: string;
  /** When this copy of the Subscription was read from Stripe. The database
   *  only accepts a write whose copy is newer than the one it holds, so an
   *  older event finishing late cannot overwrite newer state. */
  syncedAt: string;
}

export function toWrite(
  event: StripeEvent,
  userId: string,
  sub: StripeSubscription,
  syncedAt: Date,
): EntitlementWrite {
  const end = sub.items?.data?.[0]?.current_period_end ?? sub.current_period_end;
  return {
    eventId: event.id,
    eventType: event.type,
    userId,
    status: normaliseStatus(sub.status),
    currentPeriodEnd: end ? new Date(end * 1000).toISOString() : null,
    cancelAtPeriodEnd: Boolean(sub.cancel_at_period_end),
    customerId: idOf(sub.customer) ?? '',
    subscriptionId: sub.id,
    syncedAt: syncedAt.toISOString(),
  };
}

export interface WebhookDeps {
  getSubscription(id: string): Promise<StripeSubscription>;
  /** The account that already holds this Stripe customer, if any. */
  userForCustomer(customerId: string): Promise<string | undefined>;
  /** Records the event and applies the write in ONE database transaction.
   *  'duplicate': the event was already applied, nothing changed.
   *  'stale': recorded, but the database holds a newer copy.
   *  Throws (and records nothing) on any failure, so Stripe retries. */
  apply(write: EntitlementWrite): Promise<'applied' | 'duplicate' | 'stale'>;
  now(): Date;
}

export type WebhookOutcome =
  | { status: 200; result: 'applied' | 'duplicate' | 'stale' | 'ignored' }
  | { status: 500; result: 'no_user' | 'error' };

export async function handleWebhookEvent(
  event: StripeEvent,
  deps: WebhookDeps,
): Promise<WebhookOutcome> {
  const subId = subscriptionIdOf(event);
  if (!subId) return { status: 200, result: 'ignored' };
  try {
    /* The payload may be minutes old and may arrive out of order: read the
       Subscription as it is now. */
    const syncedAt = deps.now();
    const sub = await deps.getSubscription(subId);
    const customerId = idOf(sub.customer) ?? '';
    const userId =
      userIdOfCheckout(event) ??
      sub.metadata?.user_id ??
      (customerId ? await deps.userForCustomer(customerId) : undefined);
    /* Not linked to an account yet (say the subscription event beat the
       checkout event, and metadata is missing): fail so Stripe retries. */
    if (!userId) return { status: 500, result: 'no_user' };
    const result = await deps.apply(toWrite(event, userId, sub, syncedAt));
    return { status: 200, result };
  } catch {
    return { status: 500, result: 'error' };
  }
}

/* --------------------------------------------------------- checkout/portal */

const REQUEST_ID = /^[A-Za-z0-9-]{8,64}$/;

/** The browser sends one id per click and reuses it if it has to retry, so a
 *  retried request reaches Stripe with the same idempotency key and gets the
 *  same Checkout Session back instead of a second one. */
export function requestIdFrom(body: unknown): string | undefined {
  const id = (body as { request_id?: unknown } | null)?.request_id;
  return typeof id === 'string' && REQUEST_ID.test(id) ? id : undefined;
}

export const idempotencyKey = {
  customer: (userId: string) => `act-customer-${userId}`,
  checkout: (userId: string, requestId: string) => `act-checkout-${userId}-${requestId}`,
  portal: (userId: string, requestId: string) => `act-portal-${userId}-${requestId}`,
};

export function checkoutParams(opts: {
  userId: string;
  customerId: string;
  priceId: string;
  origin: string;
}): Record<string, unknown> {
  return {
    mode: 'subscription',
    ui_mode: 'hosted',
    customer: opts.customerId,
    client_reference_id: opts.userId,
    line_items: { 0: { price: opts.priceId, quantity: 1 } },
    subscription_data: {
      metadata: { user_id: opts.userId },
      billing_mode: { type: 'flexible' },
    },
    metadata: { user_id: opts.userId },
    allow_promotion_codes: 'true',
    success_url: `${opts.origin}/#/upgrade?checkout=success`,
    cancel_url: `${opts.origin}/#/upgrade?checkout=cancelled`,
  };
}

export interface CheckoutDeps {
  /** The account's saved Stripe customer and plan, if any. */
  load(userId: string): Promise<{ customerId?: string; status?: string } | null>;
  /** Saves the customer id the moment Stripe returns it. */
  saveCustomer(userId: string, customerId: string): Promise<void>;
  createCustomer(params: Record<string, unknown>, idempotencyKey: string): Promise<{ id: string }>;
  createSession(
    params: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<{ id: string; url: string }>;
}

export type CheckoutOutcome = { ok: true; url: string } | { ok: false; error: 'already_plus' };

export async function startCheckout(
  input: { userId: string; email?: string; requestId: string; priceId: string; origin: string },
  deps: CheckoutDeps,
): Promise<CheckoutOutcome> {
  const saved = await deps.load(input.userId);
  if (saved?.status && grantsPlus(saved.status)) return { ok: false, error: 'already_plus' };

  /* One Stripe customer per account, ever: the key is the account id, and the
     id is stored before the checkout is created, so a retry or a second tab
     finds it instead of making another. */
  let customerId = saved?.customerId;
  if (!customerId) {
    const customer = await deps.createCustomer(
      { email: input.email, metadata: { user_id: input.userId } },
      idempotencyKey.customer(input.userId),
    );
    customerId = customer.id;
    await deps.saveCustomer(input.userId, customerId);
  }

  const session = await deps.createSession(
    checkoutParams({
      userId: input.userId,
      customerId,
      priceId: input.priceId,
      origin: input.origin,
    }),
    idempotencyKey.checkout(input.userId, input.requestId),
  );
  return { ok: true, url: session.url };
}
