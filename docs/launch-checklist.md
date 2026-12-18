# Launch checklist

Everything here is configuration rather than code, which is exactly why it needs
writing down: none of it is visible in the repo, none of it is caught by a
typecheck, and getting it wrong fails quietly. Work top to bottom.

---

## 1. Create the Supabase project

Free tier, and the limits are worth knowing before you pick a region:

|                      | Free plan                                |
| -------------------- | ---------------------------------------- |
| Monthly active users | 50,000                                   |
| Database             | 500 MB                                   |
| Egress               | 5 GB                                     |
| Projects             | 2 active                                 |
| Inactivity           | **Paused after 7 days with no requests** |

That last row matters in the quiet week between deploying and telling anyone —
a paused project has to be restored by hand from the dashboard. Once real people
are using it, it never triggers.

**The database is the binding limit, not the user count.** Measured against a
deliberately heavy account — 2,000 answers, all 37 zones cleared, 86 topics
touched, 754 questions in the review queue, 60 tests sat:

|                                  | Row size  | Gzipped  | Users per 500 MB |
| -------------------------------- | --------- | -------- | ---------------- |
| Syncing the raw answer log (old) | 302 KB    | 25 KB    | ~1,700           |
| Syncing the summary (now)        | **54 KB** | **7 KB** | **~9,400**       |

Uncompressed, ~9,400 heavy users fill the free database. Postgres TOAST-compresses
large `jsonb` and this data is extremely repetitive, so the practical number is
several times that — comfortably past the 50,000-user auth ceiling, which is
where you want the binding limit to sit.

What is left is mostly irreducible: 31 KB of it is the spaced-repetition queue,
which holds one entry per question you have answered and not yet retired, and 13 KB
is your last 50 test results. Both are real data someone would miss.

Don't undo this by syncing `attempts` — see the note on `CloudProgress` in
`src/lib/supabase.ts`. The `progress_data_size` constraint in the schema caps a
row at 256 KB, about five times the realistic worst case, so a bug cannot quietly
fill the database for everyone else.

## 2. Run the migrations

Paste each file in [`supabase/migrations/`](../supabase/migrations/) into the SQL
editor and run them **in filename order**. There are **seven**. `0001` creates the
table and its policies and `0002` adds the compare-and-set write that stops one
device silently overwriting another's work; `0003` and `0004` built the paywall
and `0005` removes it again, because everything is free now. `0006` adds the
`feedback` table behind the in-app Send feedback page: anyone can add a report,
nobody can read one back through the API, and you read them in Table editor →
`feedback`. `0007` puts a rate cap on both publicly-writable tables and adds the
second one, `client_errors`, where the app's crash reports land (see
[Crash reports](#crash-reports-client_errors) below).

On a fresh project `0003`–`0005` cancel out, so running only `0001`, `0002`,
`0006` and `0007` reaches the same schema. Run all seven anyway — the point of a
numbered directory is that the database can say which migrations it has seen,
and a project that skipped three of them cannot.

### Crash reports (`client_errors`)

Uncaught errors, unhandled promise rejections and render crashes are sent from
the browser to `client_errors` (`src/lib/report.ts`): at most five per page load,
each distinct message once per browser session, with URLs' query strings and
fragments, email addresses and token-shaped strings stripped first. Read them in
Table editor → `client_errors`; the API refuses anyone a select.

**Caps** (migration `0007`, enforced by a `BEFORE INSERT` trigger, so a script
holding the public anon key cannot get round them):

| Table           | Per signed-in account | Everyone together |
| --------------- | --------------------- | ----------------- |
| `feedback`      | 5 an hour, 20 a day   | 500 a day         |
| `client_errors` | 20 an hour, 100 a day | 1,000 a day       |

Guests have no id to count, so only the global ceiling bounds them. A flood can
therefore use up a day's allowance and block real reports until it rolls over —
that is the accepted trade for the database never growing past a known size. To
change a number, edit it in `0007` and re-run the file; it is re-runnable.

**Retention is 30 days**, and the privacy policy says so. `pg_cron` is not
enabled, so the trigger prunes rows older than 30 days on about one insert in
twenty. If no crash has been reported for a while, old rows stay until the next
one; to clear them by hand, run in the SQL editor:

```sql
delete from public.client_errors where created_at < now() - interval '30 days';
```

To confirm the triggers are installed (the doctor cannot see this with the anon
key):

```sql
select tgname, tgrelid::regclass from pg_trigger
where tgname in ('feedback_rate_cap', 'client_errors_rate_cap');
```

Two rows means both are in place.

They are written to be re-runnable, so a project that already has the table can
adopt the migration history without dropping anything. Order still matters —
`0002` defines a function against the table `0001` creates.

Then **confirm RLS is actually on**: Table editor → `progress` → the shield should
read "RLS enabled". The anon key is public by design, so these policies are the
only thing separating one student's progress from another's.

### Then check it, rather than believing it

```bash
npm run supabase:doctor
```

Every other line on this page is a box you tick by hand, and a ticked box is a
claim. This one asks the live project. It reads `.env`, uses nothing but the anon
key, writes nothing, and reports on the things that have actually gone wrong here
before — the table missing, `push_progress` missing, RLS not filtering, email
confirmation quietly off, the delete-account function never deployed. Each failure
comes with its fix.

It earns its keep because the alternative already happened: the project ran live
with neither migration applied, so every sync write failed server-side and nothing
in the repo could say so. Run it after any dashboard change and after any
migration.

It cannot see the _deployment_ either — whether the build that is live was
given those variables at the moment it was built. `npm run check:deploy` asks
the shipped bundle that question.

Three things it cannot see, because they need the Management API and a personal
access token rather than the anon key: the redirect allowlist, whether custom
SMTP is on, and the email templates. Those stay hand-checked below.

It needs no setup: with no `.env` it reads the public URL and key from the live
site, which ships both by design.

## 3. Auth settings

### 3.0 Email delivery comes first — nothing else here works without it

Supabase's built-in mailer **delivers only to members of the project's own
team**, at **2 messages an hour**, and Supabase describes it as not meant for
production. So until a custom SMTP sender is configured:

- no student receives a **confirmation** email,
- no student receives a **password reset** — forget it, and the account is gone,
- the **six-digit login code** never arrives.

All three keep working for whoever tests them from a team account, which is
exactly who would test them. That is why this was invisible.

The order matters: **SMTP first, then Confirm email ON.** Turn confirmation on
with the built-in mailer and nobody outside the team can ever sign up.

The free route is the dedicated Gmail from §7. Dashboard → Authentication →
Emails → SMTP Settings → enable custom SMTP:

| Field        | Value                                    |
| ------------ | ---------------------------------------- |
| Host         | `smtp.gmail.com`                         |
| Port         | `465`                                    |
| Username     | the dedicated Gmail address              |
| Password     | a Gmail **app password** (not the login) |
| Sender email | the same address                         |
| Sender name  | `ACT Command`                            |

An app password needs 2-Step Verification on that Gmail account first (Google
Account → Security → 2-Step Verification, then App passwords). Gmail allows
roughly 500 messages a day, which is ample at launch scale. If you outgrow it,
a transactional sender (Resend, Brevo) slots into the same form.

- [ ] Custom SMTP on, and a test email from the dashboard reaches an address that is **not** on the team.

### 3a. The ones that are now code

[`supabase/config.toml`](../supabase/config.toml) declares them, so they are
reviewable and diffable instead of being someone's memory of a dashboard visit.
Sign in once, link, **read the diff**, then push:

```bash
npx --yes supabase@2 login
npm run supabase:link
npm run supabase:config-diff
npm run supabase:config-push
```

Only the first one needs a human: it opens a browser and stores a token. Every
command after it, here and in §4, runs off that token. **Do not push until §3.0
is done** — the file turns confirmation on.

No CLI is required. Every value in the file can be set in the dashboard instead
(Authentication → Providers → Email, Authentication → URL Configuration), and
`config-diff` afterwards should come back empty; that is the check the two
agree.

Do not skip the diff. `config push` leaves undeclared properties alone — that is
what makes it safe against a live project — but a non-interactive run proceeds
without asking, so the diff is the only review step there is.

That applies: **Confirm email ON**, **minimum password length 8**, **Site URL**
`https://act-red.vercel.app`, the **redirect allowlist** (exact URLs, no
wildcards), confirm-both-addresses on an email change, reauth before a password
change, and a six-digit OTP. Each one is commented in the file with the reason.

- [ ] Pushed, and `npm run supabase:doctor` now reports Email confirmation as a pass.

### 3b. Two switches this list used to ask for, and must not

- **Leaked password protection** is **Pro-plan only**. On Free the switch does not exist. The client's password rules and `minimum_password_length = 8` are the stopgap until an upgrade.
- **Do not turn on bot protection (Turnstile).** The app sends no `captchaToken` with any auth call, so enabling it server-side makes every sign-up, sign-in and password reset fail at once. It needs client code and a Cloudflare site key first. This list used to say "ON for sign-up", and following it would have broken the app.

### Email templates

The app asks Supabase to send a **six-digit code** as well as a link
(`sendLoginCode` in `src/lib/supabase.ts`). The default template only contains a
link. To make the code path work, edit the **Magic Link** template and include:

```
{{ .Token }}
```

The link keeps working either way — the code is the nicer option on a phone,
where following a link means leaving the browser and coming back.

## 4. Deploy the delete-account function

Account deletion needs the `service_role` key, which must never be in the
browser bundle. It lives in an Edge Function instead:

```bash
npm run supabase:deploy-fn
```

Or with no CLI at all: Dashboard → Edge Functions → Deploy a new function → Via
editor, name it exactly `delete-account`, paste the whole of
[`index.ts`](../supabase/functions/delete-account/index.ts), deploy.

**No secret to set.** The function accepts exactly `https://act-red.vercel.app`
and `http://localhost:5173` by default, and refuses every other origin. It used
to accept localhost only until a `SITE_URL` secret was set by hand; it never
was, so the production delete button could not reach its own function. A
wildcard is still never the default: this is the one endpoint that permanently
destroys an account. Set `SITE_URL` only to override the list, and you must
when the domain moves.

`SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are injected
by the platform — do not set them yourself, and do not put the service role key
anywhere near `.env`.

**Verify it before launch.** Make a throwaway account, delete it from the profile
screen, and confirm both that the `progress` row is gone and that the user is
gone from Authentication → Users. An account-deletion button that only appears to
work is worse than not having one.

## 5. Vercel

- [ ] Environment variables: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Set them for **all** environments, or preview builds silently fall back to local-only mode and you will test the wrong thing.
- [ ] **The `VITE_` prefix is the whole thing.** Vite only exposes variables carrying it, so `SUPABASE_URL` and `SUPABASE_ANON_KEY` — the names Supabase's own Vercel integration writes when you connect the two — are invisible to this app. Every name present, none of them matching, and `cloudEnabled` comes out false with no error: the app is built to degrade to local-only, so it does, while the sign-in button stays on screen. Do not assume the integration configured anything.
- [ ] **Delete the keys nothing uses.** That integration also writes `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_SECRET_KEY`, `SUPABASE_JWT_SECRET` and `POSTGRES_PASSWORD` into the production environment. This is a static build with no server-side code, so nothing legitimate reads them — but the build process can, which means so can anything in the dependency tree at build time. Remove them, and rotate any that have sat there.
- [ ] **Contact addresses**: `VITE_CONTACT_SUPPORT`, and optionally `VITE_CONTACT_PRIVACY` and `VITE_CONTACT_SECURITY` (each falls back to support, which falls back to the personal Gmail in `src/lib/contact.ts`). The privacy policy and terms render whichever address is live, so until these are set the deployment publishes a personal inbox on a public page aimed at minors.
- [ ] **`public/.well-known/security.txt` is static** — no environment variable reaches it, because it is copied verbatim into the build. Edit its `Contact:` line by hand to match, in the same change. `check:deploy` fails when the two disagree, which is the only reason they can be trusted to agree.
- [ ] Prove all of it from outside, rather than from the dashboard:

      npm run check:deploy

  It walks the deployed bundle — every lazily-loaded route chunk, not just the ones the document names — and reports whether a Supabase host is actually in it, whether a `service_role` or secret key leaked into it, which contact address it publishes, whether `security.txt` is served and unexpired and agrees with the bundle, and whether the edge is really sending the headers `vercel.json` declares. A header declared in a repo is not a header on a response, and a variable present in the dashboard is not a variable the build read.

**Vercel Hobby is non-commercial only.** A free study app with no ads and no
payments is fine. The day it earns money — ads, subscriptions, sponsorship — it
has to move to Pro, and this is enforced by account suspension rather than a
polite email.

**Launching on `act-red.vercel.app`, deliberately.** A custom domain is the one
decision here that gets harder after launch rather than easier: links get shared
and indexed, and moving breaks them. The trade was made with that known. Two
things that do _not_ argue against it, so nobody relitigates them later: sessions
live in `localStorage`, which is scoped to this exact origin, so sharing the
`vercel.app` suffix with every other Hobby deployment does not expose them — that
argument is about cookies, and this app sets none; and the redirect allowlist
above is pinned to the full host, not the suffix. When the domain does move, the
list of things to change is exactly: Site URL, the redirect allowlist,
`DEFAULT_ORIGINS` in the delete-account function (or a `SITE_URL` secret that
overrides it), `Canonical` and `Policy` in `security.txt`, and `DEFAULT_SITE` in
`scripts/check-deploy.mjs` and `scripts/public-config.mjs`.

## 6. GitHub repository secrets

One secret, for the backup. It was not on this list until now, which is most of
the reason it was never set.

- [ ] **`SUPABASE_DB_URL`** → the nightly `Backup` workflow. Project Settings → Database → Connection string → URI, then substitute the database password. It must be the **session pooler (port 5432)** URI; the transaction pooler on 6543 does not support the statements `pg_dump` issues. It carries the database password, so a person has to paste it — no agent should carry a password into a form.

The `Keepalive` workflow needs **nothing**: it reads the public URL and
publishable key from the live site, the same pair every visitor's browser
downloads. **Never put the `service_role` key in CI** — the backup dumps the
`public` schema only, on purpose, and nothing in CI should be able to read
`auth.users`.

```bash
gh secret set SUPABASE_DB_URL
```

**Both workflows used to skip silently when their secrets were missing**, on the
reasoning that a nightly red trains people to ignore the Actions tab. What it
actually produced was 44 consecutive green `Backup` runs that dumped nothing and
left the artifact list empty from the day it was written — a backup and the
absence of a backup looked exactly alike. They now fail, with the fix written
into the run summary. That is a one-time red: set the secret and it never fires
again.

A useful consequence: **the next scheduled run of each is now a test.** Green
means the job really did the work; red means it never has. Neither question
could be answered from the run list before.

## 7. Before you tell anyone

- [ ] Point the contact addresses at an inbox you are happy to have scraped off a public page — the Vercel variables in §5, plus `security.txt` by hand. There is no longer an address to edit in `src/screens/Legal.tsx`; it reads `src/lib/contact.ts` like everything else. Until you do, `npm run check:deploy` warns and the deployed policy names a personal Gmail.
- [ ] Whichever address you choose, **make sure it is monitored**. The privacy policy offers it for data access, correction and deletion requests, and several state privacy laws attach a response window to those. An address that bounces or is never read is a worse position than the personal Gmail, not a better one.
- [ ] Read the privacy policy and terms end to end and check every sentence is still true of the build you are shipping. A policy that over-promises is a false statement, not a missing one.
- [ ] Have someone qualified look at both. They describe real obligations to real minors, and I am not a lawyer.
- [ ] Sign up, confirm the email, sign out, sign in, reset the password, sign in with the new one — on the actual deployed domain, not localhost. This is where the redirect allowlist and the PKCE round trip fail if they are going to.
- [ ] Enter a birthday under 13 and confirm you land in guest mode with no email field on screen.
- [ ] Open the network tab during the age gate and confirm no request carries a date of birth.

---

## The trademark line

"ACT" is a registered trademark of ACT Education Corp. (formerly ACT, Inc.). This app is not affiliated with
them, and the terms page says so plainly. Keep it that way: describing what the
material covers is fine, implying endorsement or using their branding is not.

## Visitor counts (Vercel Web Analytics)

The app ships the Vercel Analytics script, but it records nothing until you turn
it on: Vercel dashboard → the project → **Analytics** → **Enable**. It is
cookieless and first-party (`/_vercel/insights`), so the CSP needs no change.
Every URL is reduced to the screen name before sending, because Supabase puts
login tokens in the hash. Accounts, as opposed to visitors, are listed in
Supabase → Authentication → Users.
