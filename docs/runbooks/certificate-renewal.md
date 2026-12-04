# Certificate renewal (TLS, Let's Encrypt via aaPanel)

Who: ATOL ops. Applies to `app.<domain>` and `staging.<domain>` (doc 07 sections 4 and 6). aaPanel requests the Let's Encrypt certificate and renews it automatically about 30 days before expiry. Uptime Kuma warns at 14 days left. Nothing in the repository handles certificates; this is all aaPanel and Nginx.

**Status:** the `certcheck.sh` cron script of doc 07 section 9 (daily 06:00, alert under 21 days) is a listing, not a file in the repo. The one-line check below is what it does.

## Check the expiry date

On any machine: `echo | openssl s_client -connect app.<domain>:443 -servername app.<domain> 2>/dev/null | openssl x509 -noout -enddate`

Healthy: more than 21 days left. Under 21 days means automatic renewal is not working: renew by hand now.

## Renew by hand in aaPanel

1. Log in to aaPanel (office IP, with 2FA). Open **Website**, find `app.<domain>`, open **Settings**, then **SSL**, then the **Let's Encrypt** tab.
2. Choose **File verification** (or **DNS verification** if the domain DNS is on a provider aaPanel can reach). Tick the domain and click **Apply**.
3. If the request fails with a validation error: the domain must point to this server (`dig +short app.<domain>`), port 80 must be open in `ufw` and the host firewall, and the site's `.well-known/acme-challenge/` must not be blocked by the Nginx rules (the `limit_req` and redirect rules in doc 07 section 6 must still let that path through on port 80).
4. After it succeeds make sure **Force HTTPS** is on and the **Auto renew** schedule exists (aaPanel > Cron: a "Renew Let's Encrypt certificate" task, daily). Re-create it if missing.
5. Reload Nginx if aaPanel did not: `nginx -t && nginx -s reload` (root).

## Check it worked

- Run the `openssl` check again: the new end date is about 90 days away.
- Open the portal in a browser: padlock shown, no warning. The WebSocket connection (live updates) still works after a reload.
- The Meta WhatsApp webhook uses the same certificate chain: in the Meta developer console confirm the webhook still verifies, or send a test message and check that a delivery status arrives in the message log.
- Uptime Kuma certificate monitor is green again.

## If renewal keeps failing

Do not let the certificate expire: browsers and the mobile apps will refuse to connect. Escalate to the developer with the aaPanel error text. As a stop-gap issue a certificate with DNS verification, or temporarily request it for the bare domain only. Rate limits: Let's Encrypt allows only a few failed validations per hour, so fix the cause before retrying.

## After a server rebuild

Request a new certificate (step 1 to 4) as soon as DNS points to the new server, before announcing it. See [backup and restore](backup-and-restore.md), full restore.
