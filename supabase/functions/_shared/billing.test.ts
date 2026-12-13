/* Plus billing with Stripe and the database faked.
 *
 * The fake database mirrors apply_stripe_subscription (migration 0009): the
 * event id and the entitlement change happen together or not at all, a known
 * event id changes nothing, and a copy older than the stored one is refused.
 * The fake Stripe honours idempotency keys the way Stripe does: the same key
 * returns the first result. */

import { describe, expect, it } from 'vitest';
import {
  grantsPlus,
  handleWebhookEvent,
  idempotencyKey,
  requestIdFrom,
  startCheckout,
  subscriptionIdOf,
  type CheckoutDeps,
  type EntitlementWrite,
  type StripeEvent,
  type StripeSubscription,
  type WebhookDeps,
} from './billing';

const USER = '11111111-1111-1111-1111-111111111111';

/* ----------------------------------------------------------------- fakes */

function fakeStripe() {
  const byKey = new Map<string, unknown>();
  let n = 0;
  const calls = { customers: 0, sessions: 0 };
  const once = <T>(key: string, make: () => T): T => {
    if (!byKey.has(key)) byKey.set(key, make());
    return byKey.get(key) as T;
  };
  return {
    calls,
    createCustomer: async (_p: Record<string, unknown>, key: string) =>
      once(key, () => (calls.customers++, { id: `cus_${++n}` })),
    createSession: async (_p: Record<string, unknown>, key: string) =>
      once(
        key,
        () => (calls.sessions++, { id: `cs_${++n}`, url: `https://checkout.stripe.com/c/${n}` }),
      ),
  };
}

interface Row {
  status: string;
  synced_at: string | null;
  customer?: string;
  plan: string;
}

function fakeDb() {
  const rows = new Map<string, Row>();
  const events = new Set<string>();
  const users = new Set([USER]);
  return {
    rows,
    events,
    users,
    async apply(w: EntitlementWrite): Promise<'applied' | 'duplicate' | 'stale'> {
      if (events.has(w.eventId)) return 'duplicate';
      /* The foreign key to auth.users: an unknown account fails the whole
         transaction, so the event is not recorded either. */
      if (!users.has(w.userId)) throw new Error('23503');
      events.add(w.eventId);
      const cur = rows.get(w.userId);
      if (cur?.synced_at && cur.synced_at >= w.syncedAt) return 'stale';
      rows.set(w.userId, {
        plan: 'plus',
        status: w.status,
        synced_at: w.syncedAt,
        customer: w.customerId,
      });
      return 'applied';
    },
  };
}

const sub = (status: string, extra: Partial<StripeSubscription> = {}): StripeSubscription => ({
  id: 'sub_1',
  customer: 'cus_1',
  status,
  items: { data: [{ current_period_end: 1_800_000_000 }] },
  metadata: { user_id: USER },
  ...extra,
});

const ev = (id: string, type: string, object: Record<string, unknown>): StripeEvent => ({
  id,
  type,
  data: { object },
});

function webhookDeps(
  db: ReturnType<typeof fakeDb>,
  stripeSub: () => StripeSubscription,
  clock = { t: Date.parse('2026-12-13T12:00:00Z') },
): WebhookDeps {
  return {
    now: () => new Date(clock.t++),
    getSubscription: async () => stripeSub(),
    userForCustomer: async (c) => [...db.rows].find(([, r]) => r.customer === c)?.[0],
    apply: (w) => db.apply(w),
  };
}

/* -------------------------------------------------------------- checkout */

describe('checkout', () => {
  const input = {
    userId: USER,
    email: 'a@example.com',
    requestId: 'req-00000001',
    priceId: 'price_1',
    origin: 'https://act-red.vercel.app',
  };

  function deps(stripe = fakeStripe()) {
    const saved = new Map<string, { customerId?: string; status?: string }>();
    const d: CheckoutDeps = {
      load: async (u) => saved.get(u) ?? null,
      saveCustomer: async (u, c) => void saved.set(u, { ...saved.get(u), customerId: c }),
      createCustomer: stripe.createCustomer,
      createSession: stripe.createSession,
    };
    return { d, stripe, saved };
  }

  it('a retried request gets the same session, and one customer', async () => {
    const { d, stripe } = deps();
    const a = await startCheckout(input, d);
    const b = await startCheckout(input, d);
    expect(a).toEqual(b);
    expect(stripe.calls).toEqual({ customers: 1, sessions: 1 });
  });

  it('a retry after the customer was saved reuses it', async () => {
    const { d, stripe, saved } = deps();
    await startCheckout(input, d);
    expect(saved.get(USER)?.customerId).toBe('cus_1');
    await startCheckout({ ...input, requestId: 'req-00000002' }, d);
    expect(stripe.calls.customers).toBe(1);
    expect(stripe.calls.sessions).toBe(2);
  });

  it('a retry whose first attempt died after Stripe made the customer still gets one customer', async () => {
    const stripe = fakeStripe();
    const { d } = deps(stripe);
    const failing: CheckoutDeps = {
      ...d,
      saveCustomer: async () => {
        throw new Error('db down');
      },
    };
    await expect(startCheckout(input, failing)).rejects.toThrow();
    await startCheckout(input, d);
    expect(stripe.calls.customers).toBe(1);
  });

  it('refuses someone who already has Plus', async () => {
    const { d, saved } = deps();
    saved.set(USER, { customerId: 'cus_9', status: 'active' });
    expect(await startCheckout(input, d)).toEqual({ ok: false, error: 'already_plus' });
  });

  it('uses keys that are scoped to the account and the click', () => {
    expect(idempotencyKey.checkout(USER, 'req-1')).toContain(USER);
    expect(requestIdFrom({ request_id: 'abcd-1234-efgh' })).toBe('abcd-1234-efgh');
    expect(requestIdFrom({ request_id: '../../etc' })).toBeUndefined();
    expect(requestIdFrom(null)).toBeUndefined();
  });
});

/* --------------------------------------------------------------- webhook */

describe('webhook', () => {
  const completed = ev('evt_1', 'checkout.session.completed', {
    mode: 'subscription',
    subscription: 'sub_1',
    client_reference_id: USER,
  });

  it('applies a checkout from the Subscription as Stripe has it now', async () => {
    const db = fakeDb();
    const out = await handleWebhookEvent(
      completed,
      webhookDeps(db, () => sub('active')),
    );
    expect(out).toEqual({ status: 200, result: 'applied' });
    expect(grantsPlus(db.rows.get(USER)!.status)).toBe(true);
  });

  it('a duplicate delivery changes nothing', async () => {
    const db = fakeDb();
    const d = webhookDeps(db, () => sub('active'));
    await handleWebhookEvent(completed, d);
    const before = { ...db.rows.get(USER)! };
    const again = await handleWebhookEvent(completed, d);
    expect(again).toEqual({ status: 200, result: 'duplicate' });
    expect(db.rows.get(USER)).toEqual(before);
  });

  it('an older event that finishes after a newer one cannot undo it', async () => {
    const db = fakeDb();
    const clock = { t: Date.parse('2026-12-13T12:00:00Z') };
    /* The renewal event read Stripe first (still active), then stalled. */
    const oldRead = webhookDeps(db, () => sub('active'), clock);
    const staleWrite = {
      ...oldRead,
      apply: async (w: EntitlementWrite) => {
        /* Meanwhile the cancellation event reads and applies. */
        await handleWebhookEvent(
          ev('evt_cancel', 'customer.subscription.deleted', { id: 'sub_1' }),
          webhookDeps(db, () => sub('canceled'), clock),
        );
        return db.apply(w);
      },
    };
    const out = await handleWebhookEvent(
      ev('evt_paid', 'invoice.paid', {
        parent: { subscription_details: { subscription: 'sub_1' } },
      }),
      staleWrite,
    );
    expect(out.result).toBe('stale');
    expect(db.rows.get(USER)!.status).toBe('canceled');
  });

  it('retries when the account cannot be found yet, and succeeds later', async () => {
    const db = fakeDb();
    const clock = { t: Date.parse('2026-12-13T12:00:00Z') };
    const orphan = () => sub('active', { metadata: {} });
    const early = await handleWebhookEvent(
      ev('evt_2', 'customer.subscription.updated', { id: 'sub_1' }),
      webhookDeps(db, orphan, clock),
    );
    expect(early).toEqual({ status: 500, result: 'no_user' });
    expect(db.events.has('evt_2')).toBe(false);
    /* The checkout event lands and links the customer; Stripe's retry works. */
    await handleWebhookEvent(completed, webhookDeps(db, orphan, clock));
    const retry = await handleWebhookEvent(
      ev('evt_2', 'customer.subscription.updated', { id: 'sub_1' }),
      webhookDeps(db, orphan, clock),
    );
    expect(retry).toEqual({ status: 200, result: 'applied' });
  });

  it('a failed write records nothing, so the retry is processed', async () => {
    const db = fakeDb();
    db.users.clear();
    const out = await handleWebhookEvent(
      completed,
      webhookDeps(db, () => sub('active')),
    );
    expect(out.status).toBe(500);
    expect(db.events.size).toBe(0);
    db.users.add(USER);
    expect(
      (
        await handleWebhookEvent(
          completed,
          webhookDeps(db, () => sub('active')),
        )
      ).result,
    ).toBe('applied');
  });

  it('a failed payment keeps Plus while Stripe retries; unpaid or canceled ends it', async () => {
    const db = fakeDb();
    const failed = ev('evt_f', 'invoice.payment_failed', {
      parent: { subscription_details: { subscription: 'sub_1' } },
    });
    await handleWebhookEvent(
      failed,
      webhookDeps(db, () => sub('past_due')),
    );
    expect(db.rows.get(USER)!.status).toBe('past_due');
    expect(grantsPlus('past_due')).toBe(true);
    for (const s of ['unpaid', 'canceled', 'incomplete_expired', 'paused'])
      expect(grantsPlus(s)).toBe(false);
  });

  it('finds the subscription on every kind of event, and ignores the rest', () => {
    expect(subscriptionIdOf(completed)).toBe('sub_1');
    expect(subscriptionIdOf(ev('e', 'invoice.paid', { subscription: 'sub_old' }))).toBe('sub_old');
    expect(subscriptionIdOf(ev('e', 'customer.subscription.updated', { id: 'sub_9' }))).toBe(
      'sub_9',
    );
    expect(
      subscriptionIdOf(ev('e', 'checkout.session.completed', { mode: 'payment' })),
    ).toBeUndefined();
    expect(subscriptionIdOf(ev('e', 'charge.refunded', {}))).toBeUndefined();
  });
});
