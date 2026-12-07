# ATOL training material

Tickets: ATOL-709 (guides per role in English and Hindi, about 15 short help videos linked in the apps), ATOL-807 (training delivery and quick cards).

All Hindi files are **Draft — pending native Hindi review** (मसौदा — हिंदी समीक्षा बाकी). An ATOL branch person who uses the app every day must review them before they are given to staff.

## Guides per role

Each guide is about 4 to 6 printed pages. It covers what the role can and cannot see, first sign-in, the daily tasks as numbered steps, and a "what to do when" table (not sent or no internet, forgot password or OTP, wrong data, who to call). What each role can do follows the permission matrix as it is set up now (reviewed December 2026).

| Role                                                    | English                                                                | Hindi                                                                  | Apps                                |
| ------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------- |
| Broker, lorry owner, broker-cum-owner                   | [en/01-broker-owner-guide.md](en/01-broker-owner-guide.md)             | [hi/01-broker-owner-guide.md](hi/01-broker-owner-guide.md)             | Partner app                         |
| Operations (traffic) executive                          | [en/02-operations-executive-guide.md](en/02-operations-executive-guide.md) | [hi/02-operations-executive-guide.md](hi/02-operations-executive-guide.md) | Team app, web portal, desktop app |
| Marketing executive                                     | [en/03-marketing-executive-guide.md](en/03-marketing-executive-guide.md) | [hi/03-marketing-executive-guide.md](hi/03-marketing-executive-guide.md) | Team app, web portal              |
| Branch Manager, Regional Manager, Zonal Head            | [en/04-branch-regional-manager-guide.md](en/04-branch-regional-manager-guide.md) | [hi/04-branch-regional-manager-guide.md](hi/04-branch-regional-manager-guide.md) | Management app, web portal |
| Management (MD, Directors, CMO, CFO, VP, GM; Finance read-only) | [en/05-management-guide.md](en/05-management-guide.md)         | [hi/05-management-guide.md](hi/05-management-guide.md)                 | Management app, web portal          |
| System administrator                                    | [en/06-administrator-guide.md](en/06-administrator-guide.md)           | [hi/06-administrator-guide.md](hi/06-administrator-guide.md)           | Web portal, Management app          |

## Other material

| File                                       | What it is                                                                                                     |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------- |
| [video-scripts.md](video-scripts.md)       | 15 help video scripts (English and Hindi narration, shot lists) and where each video is linked in the apps. The videos are listed in the apps now; each plays once it is recorded    |
| [quick-cards.md](quick-cards.md)           | One-page cards per role, English and Hindi, to print for training sessions                                    |

## How the material is used

1. Training delivery (ATOL-807): administrators, management, RM and BM, marketing, operations, and brokers at the pilot branches. Record attendance and hand out the quick card for the role.
2. Guides are also uploaded to the Help area of the apps so the latest version replaces the old one (US-M23-09).
3. Videos are recorded on the staging environment with sample data, Hindi first, then English, with captions in the same language.
4. The UAT testers use the same sample load as the guides (Mumbai to Bengaluru, 32 ft container, ₹23,500). All names, numbers and rates in the material are fictional samples.

## Content rules followed

- Plain words. Short sentences, one task per section, numbered steps, icons and colours described in words.
- The material says "the ATOL app", "maps", "AI suggestions", "SMS" and "email". WhatsApp is named only as the channel staff and brokers already use.
- Button and screen names are taken from the real apps. Hindi terms follow `docs/design/04-i18n-and-hindi-glossary.md`; the few exceptions are listed in the hand-over note to the project manager.
- Features that are not built yet are left out or marked "coming later".

## Review status

| Item                                   | Status                          |
| -------------------------------------- | ------------------------------- |
| English guides                         | Draft for ATOL review           |
| Hindi guides                           | Draft, pending native Hindi review |
| Video scripts                          | Draft, Hindi pending native review |
| Quick cards                            | Draft, Hindi pending native review |
