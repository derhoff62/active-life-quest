# Phone notifications setup (Derek, Dec 20, 2026)

Free only. No paid service, no new dependency. The browser push
services (Apple, Google, Mozilla, Microsoft) are free, Cloudflare
cron triggers are on the free plan, and subscriptions live in the
existing Neon database.

Until Derek finishes the setup below, the app says plainly that
phone notifications are not set up yet, and reminder cards on
Today keep working. Nothing breaks.

## What Derek must do once (about 5 minutes)

1. Generate the key pair (in this repo folder):

   ```sh
   node scripts/generate-vapid.mjs
   ```

   It prints `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and
   `VAPID_SUBJECT`. Treat the private key like a password.

2. In Cloudflare: Workers & Pages > active-life-quest > Settings >
   Variables and secrets. Add:

   | Name | Kind | Value |
   | --- | --- | --- |
   | `VAPID_PUBLIC_KEY` | plain variable | printed public key |
   | `VAPID_PRIVATE_KEY` | **secret** | printed private key |
   | `VAPID_SUBJECT` | plain variable | `mailto:activelifepersonal@gmail.com` |

   Never put the private key in source, chat, or a screenshot.

3. Redeploy (push to main, same as always). The deploy also
   installs the cron trigger from `wrangler.toml`
   (`*/15 * * * *`). After deploy, Cloudflare dashboard >
   active-life-quest > Settings > Triggers should show the cron.

4. Test on Derek's phone:
   - iPhone: open Quest in Safari, Share > Add to Home Screen,
     open Quest from the Home Screen icon (this step is required;
     Safari tabs cannot do push).
   - Settings > Phone notifications > Turn on notifications >
     Allow.
   - Send a test notification. It should arrive in seconds.
   - Send himself a Coach message or approve a test assessment
     and confirm the buzz.

## What clients get

- Optional and off until each client turns it on per device in
  Settings > Phone notifications.
- Kinds, each with its own switch: workout reminder, check-in
  reminder, streak reminder, Derek replies, assessment reviewed.
- No spam defaults: at most one of each timed reminder per day,
  at the reminder times the client picked, never during quiet
  hours (default 9pm to 7am, client time), and only when the
  step is actually still due (no workout buzz after training, on
  a rest day, on a pain block, or before assessment approval).
- Quiet hours hold back timed reminders. A direct reply from
  Derek or an assessment approval still sends, because those are
  answers the client is waiting for. Settings says exactly that.
- Turning off is one tap per device. Per-kind switches stop a
  kind on every device at once.
- Permission denied: Settings shows the exact unblock taps for
  iPhone or browser, because the browser will not ask again.
- Test button is capped at 3 sends an hour per account.

## Honest limits

- iPhone/iPad need iOS 16.4 or newer **and** the installed app
  (Add to Home Screen), opened from the icon. There is no way
  around this on the free web path.
- Timed reminders run from the Worker cron every 15 minutes, so
  a reminder can land up to about 15 minutes after the picked
  time. The Pages fallback has no cron; timed reminders need the
  Worker deploy Derek already uses. Message and assessment
  pushes work on either deploy.
- A reminder picked inside quiet hours expires instead of
  buzzing late. The due window is the picked time plus 3 hours.
- If a phone is off, the push service holds the notification up
  to 24 hours (TTL). Older than that it is dropped, on purpose.
- Rotating the VAPID keys later forces every device to turn
  notifications on again. Generate once and keep the private key
  in Cloudflare secrets only.
- Email and text reminders are still not sent. This build is
  phone push only; the email/phone fields in Settings remain
  saved choices for later, and the copy there still says so.

## Where the code lives

- `src/server/push.ts` — VAPID signing, RFC 8291 encryption,
  subscription storage, reminder decisions, cron runner.
- `src/server/api.ts` — `/api/push/config|subscribe|unsubscribe|test`,
  sends on Coach reply/message/nudge and assessment review.
- `src/worker.ts` — `scheduled` cron handler.
- `src/lib/push.ts` — device state, permission, subscribe/off/test.
- `src/components/Settings.tsx` — Phone notifications section.
- `public/sw.js` — push display, tap-to-open, resubscribe on
  subscription rotation.
- `scripts/generate-vapid.mjs` — one-time key generation.
