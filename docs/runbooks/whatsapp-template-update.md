# WhatsApp template update

Who: ATOL ops with the `comms.templates` permission (portal), the developer for changes to the seeded catalogue. Rules: only templates **approved by Meta** can be sent outside the 24-hour customer window, and Meta reviews every new or changed wording (CLAUDE.md, doc 05, `docs/design/05-notification-catalog.md`).

How the system treats a template (code: `apps/api/src/modules/whatsapp/templates.service.ts`):

- Each template has a `code` (lowercase letters, digits, underscore, 3 to 60 characters), a language (English or Hindi, kept as separate rows), a category, a body with `{{variable}}` placeholders, up to 3 buttons, and a Meta status: `DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `PAUSED`, `DISABLED`.
- Wording, category and buttons can be edited only while the status is `DRAFT` or `REJECTED`. An `APPROVED` template cannot be edited; to change the wording you create a **new version** (new `code`, or a new Meta name) and retire the old one.
- Submitting sends it to Meta. The result (approved or rejected, with a reason) comes back by webhook and is shown on the Templates page. Review usually takes minutes to a couple of days.
- The 31 catalogue templates, in English and Hindi, are seeded as `DRAFT` (`apps/api/prisma/seed-whatsapp.ts`, data in `prisma/seed-data/wa-templates.ts`). The seed refreshes only draft wording and never touches status, Meta ids or rejection reasons.

## Before you start

- WhatsApp is switched on for the environment (`WHATSAPP_ENABLED=true`, business account id and access token set). If not, **Submit** returns "provider unavailable".
- Write Hindi and English together. Both rows must exist and keep the same variables.
- Do not put personal data, rates or confidential figures in a template body.

## Change the wording of an existing approved template

1. Portal > **WhatsApp > Templates** (`/whatsapp/templates`).
2. Open the template, note its code, body, variables and buttons.
3. Click **New**: use a new code that shows the version, for example `quote_received_v2`, for **both** English and Hindi. Paste the new body (variables written `{{name}}`), choose the category (Utility for transactional messages), add buttons if the old one had them.
4. Use **Preview** with sample values for each variable and read it in both languages.
5. Click **Submit** on each. Status becomes `PENDING`.
6. Wait for `APPROVED` on both rows. If `REJECTED`, read the reason on the template, edit (now allowed), and submit again. Common reasons: variables at the very start or end, two variables next to each other, promotional wording under the Utility category.
7. Switch the messages over: sending code picks templates by `code`. A new code needs a developer change to use it (the notification catalogue maps each event to a template code). Until then the old template stays in use; do not disable it early.
8. After the new one is live and confirmed in the message log, set the old template inactive (edit > **Active** off) so nobody picks it by mistake. Never delete a template that appears in history.

## Fix a draft or a rejected template

Open it, edit, **Submit**. Nothing else needed.

## Add a new notification template

Same as above, but also tell the developer which event it is for. The developer adds the template to the catalogue (`docs/design/05-notification-catalog.md`, `seed-data/wa-templates.ts`), and the code that sends it. Run `pnpm --filter @atol/api db:seed` on staging to create the draft rows (safe to re-run), then ops submits them.

## Check it worked

- Status `APPROVED` on both languages.
- Send a test to a test number on staging: it arrives in the right language with the variables filled; the **Message log** (`/whatsapp/log`) shows the template code, status and cost line.
- Check the quality rating on the WhatsApp status panel afterwards: many blocks or reports pause a template (`PAUSED`); pause means stop using that wording and write a new one.

## Not done by the system

The template catalogue is not synced from Meta on a schedule; changes made directly in the Meta console arrive only through the webhook events. Always change templates through the portal so the audit log records who did it.
