# Ontrack Web Push

The GitHub Pages build starts with `push-config.json` set to `null`. Reminder dates work locally in Ontrack without an account; switching on native browser delivery requires a deployed HTTPS Worker, D1 and user permission.

The website calculates an optional suggested date from an explicitly matched Egyptian reference, applicable items and linked maintenance. It never estimates future odometer readings. Mileage comparisons use the latest entry available on this device. The user reviews and saves the proposed date. One pending notification is supported per browser installation; local data is not submitted to the Worker.

## Deploy to an authorized Cloudflare account

1. In this directory run `npm ci` and `npm test`. Sign in to the authorized account with `npx wrangler login` in the owner's terminal (no credentials in GitHub or chat).
2. Create D1 with `npx wrangler d1 create ontrack-push`, copy `wrangler.example.jsonc` to `wrangler.jsonc`, put the returned database ID into the copy, and apply `npx wrangler d1 execute ontrack-push --remote --file=schema.sql`. Keep the CORS origin restricted to the actual Ontrack origin.
3. Generate the Web Push application keys once using the installed library, e.g. `npx web-push generate-vapid-keys --json` in a private terminal. Keep the private key secret and preserve it across deployments. Set Worker secrets using Wrangler for `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, and `VAPID_SUBJECT` (a mailto contact for this service). Never commit these values or print the private key in shared logs.
4. Deploy with `npx wrangler deploy`. Check `GET /v1/config` with the Ontrack Origin header. Set `push-config.json` to `{"api":"https://YOUR_WORKER.workers.dev"}` with the verified production origin and deploy GitHub Pages. This file contains only the public service URL.
5. On Android Chrome, open **المزيد → تذكير معاد الصيانة → فعّل إشعارات Ontrack** and grant permission. Use **جرّب إشعار**. Then schedule a future test, close the app tab and verify the notification. Turn off notifications after the test if not wanted.

The cron runs every five minutes. Push timing is approximate and needs Internet/browser delivery permission. Payloads contain the generic event and scheduled time only. The Worker stores subscription keys, a hash of a browser-generated management token and one deadline. Clients cannot supply arbitrary messages or push URLs outside known browser delivery origins. Requests have size and rate limits; tests are rate limited by device. After successful delivery the deadline is cleared; revoked endpoints and stale registrations are removed. A notification accepted by the push transport is not proof that it was displayed. Normal crash/retry delivery can be at least once; the browser groups delivery by a single reminder tag.
