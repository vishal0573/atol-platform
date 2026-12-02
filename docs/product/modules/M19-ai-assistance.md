# M19 - AI assistance
| Item | Value |
|---|---|
| Phase | 1: US-M19-01 to 08. Phase 2: US-M19-09 to 12 |
| Annexure A | A17 (Phase 1), A22 (Phase 2) |
| Requirements | R-60, R-62 (also R-23, R-24, R-55, R-56) |
| Backend module (folder) | ai (N2); other modules call AiService only |
| Apps | Web, Desktop, Team, Management (Partner app: voice input only) |

## 1. Purpose and requirements covered
AI saves time by reading, sorting, drafting, translating and summarising. People keep every decision: AI never sends a message, selects a vendor or changes a rate by itself.

| Req | How this module satisfies it |
|---|---|
| R-60 | AI sorts emails, extracts enquiry details and drafts replies for a person to check and send (consumed by M18). |
| R-62 | AI assistance in enquiry entry, voice, translation, briefings, quote check (Phase 1); vendor suggestion, plain-language questions, promise tracking, trend outlook (Phase 2). |

## 2. Screens per app
| Screen | Purpose | Web | Desktop | Partner | Team | Mgmt |
|---|---|---|---|---|---|---|
| Paste-to-enquiry panel | Paste text, get prefilled enquiry form | Y | Y | - | Y | - |
| Voice input button | Speech to text in any text or rate field | Y | Y | Y | Y | Y |
| Translate action | Hindi/English toggle on messages and drafts | Y | Y | - | Y | Y |
| Daily briefing | Morning summary | Y | - | - | - | Y |
| Quote check badge | Warning on quote rows | Y | Y | - | Y | Y |
| AI settings | Usage limit, source approval, kill switch | Y | - | - | - | - |
| AI usage report | Feature, user, month, accepted % | Y | - | - | - | Y |
| Vendor suggestion list (P2) | Suggested vendors on a requirement | Y | Y | - | Y | - |
| Ask box (P2) | Plain-language question | Y | - | - | - | Y |
| Promise list (P2) | Promises due | Y | Y | - | Y | Y |
| Rate trend card (P2) | Outlook on route | Y | Y | - | - | Y |

- Paste-to-enquiry fields: route, vehicle type, quantity, loading date, client, confidence per field.
- AI usage report: feature, provider, tokens, cost (paise), accepted/edited/rejected.

## 3. User stories

### US-M19-01 - Paste a message and get the enquiry form filled
**As a** Marketing executive, **I want** to paste or forward a customer message and have the enquiry form filled in, **so that** I only check and post instead of typing.
- Phase: 1 | Requirements: R-62 | Priority: Must
**Acceptance criteria**
1. **Given** I paste "2 x 32 ft container Mumbai to Delhi tomorrow 6 pm" **When** I tap "Fill with AI" **Then** the enquiry form opens with route, vehicle type, quantity 2 and loading date prefilled, each field marked as AI-filled.
2. **Given** a field could not be read **When** the form opens **Then** that field is empty and highlighted; nothing is guessed silently.
3. **Given** AI has filled the form **When** I have not pressed Save or Post **Then** no enquiry is created (status stays unsaved; no DRAFT row).
4. **Given** the text mentions Bangalore **When** AI maps it **Then** it resolves through location aliases to Bengaluru (M22).
5. **Given** the AI service is down or the limit is reached **When** I tap the button **Then** I see "AI is not available, fill the form manually" and the form still works.
**Validations and edge cases:** text over 10,000 characters is truncated with a notice; unknown city is left blank; the original text is stored as a remark only if I choose.

### US-M19-02 - Dictate in Hindi or English
**As a** Staff user, **I want** to speak a rate, remark or search, **so that** I type less.
- Phase: 1 | Requirements: R-62, R-55 | Priority: Must
**Acceptance criteria**
1. **Given** a rate field is focused **When** I tap the microphone and say "pachees hazaar" **Then** the field shows 25000 for me to confirm; it is not submitted automatically.
2. **Given** a remark field **When** I speak in Hindi **Then** text appears in Devanagari, editable before saving.
3. **Given** microphone permission is denied **When** I tap the microphone **Then** a plain message asks to allow it, and typing still works.
4. **Given** no network **When** I tap the microphone **Then** I see "Voice needs internet" and nothing is lost.
**Validations and edge cases:** numeric fields accept only a parsed number; if parsing fails the raw text is not inserted; audio is not stored (Assumed), only the text result.

### US-M19-03 - Translate between Hindi and English
**As a** Staff user, **I want** to translate a message or draft, **so that** I can read and reply in the other language.
- Phase: 1 | Requirements: R-62, R-56 | Priority: Must
**Acceptance criteria**
1. **Given** an incoming Hindi WhatsApp message or email **When** I tap Translate **Then** the English text is shown beneath it and the original is kept.
2. **Given** I wrote an English reply **When** I choose "Translate to Hindi" **Then** the Hindi version replaces the draft only after I accept it.
3. **Given** a quote number or vehicle plate in the text **When** translated **Then** numbers, plates and amounts are unchanged.
4. **Given** the service fails **When** I tap Translate **Then** the original stays and a retry option appears.
**Validations and edge cases:** only English and Hindi in Phase 1 (Q-14); other scripts return "not supported".

### US-M19-04 - Daily AI briefing
**As a** Managing Director, **I want** a morning summary, **so that** I see what needs attention without opening reports.
- Phase: 1 | Requirements: R-62 | Priority: Should
**Acceptance criteria**
1. **Given** it is 8:00 am (default, configurable) **When** the job runs **Then** I get a briefing with pending work, red items, unusual rates and unanswered emails for my scope.
2. **Given** I am a Director with scope COMPANY **When** the briefing is built **Then** only fields my role may see are used; margin and client rates are excluded unless my role holds them.
3. **Given** an item is mentioned **When** I tap it **Then** it opens the record behind it.
4. **Given** the AI service is down **When** the job runs **Then** a plain numeric summary (no prose) is sent instead.
**Validations and edge cases:** a user with no scope data gets no briefing; delivery is via Management app push and email (Assumed); can be muted.

### US-M19-05 - Quote check
**As a** System, **I want** to flag quotes far above or below the usual rate, **so that** staff notice odd quotes before selecting.
- Phase: 1 | Requirements: R-62, R-23 | Priority: Must
**Acceptance criteria**
1. **Given** the 3-month average for a route and vehicle is Rs 40,000 with at least 5 placements **When** a quote of Rs 62,000 arrives **Then** the grid row shows "high vs usual" with variance +55%.
2. **Given** fewer than 3 placements exist **When** a quote arrives **Then** no flag is shown, only "low sample".
3. **Given** a flagged quote **When** I select it **Then** selection is allowed; the flag never blocks or auto-rejects (M06).
4. **Given** a quote below 50% of average **When** it arrives **Then** it is flagged "unusually low" for possible entry error.
**Validations and edge cases:** thresholds default +-25% warn, +-50% strong (Assumed, in M16); own-fleet rates excluded (US-M09-06).

### US-M19-06 - AI safety rules
**As a** System, **I want** AI to never act alone and to log every suggestion, **so that** people stay accountable.
- Phase: 1 | Requirements: R-60, R-62 | Priority: Must
**Acceptance criteria**
1. **Given** any AI output **When** it is shown **Then** it is a suggestion; sending, selecting a vendor or changing a rate requires a user action.
2. **Given** a request **When** it is sent to the provider **Then** phone numbers, emails and names not needed are masked, and an ai_requests row stores feature, user, tokens, cost_paise, latency, masked prompt hash and outcome.
3. **Given** a user without margin access **When** AI builds context **Then** confidential fields are never included.
4. **Given** I accept, edit or reject a suggestion **When** I act **Then** ai_requests.outcome is set to accepted, edited or rejected.
**Validations and edge cases:** provider responses failing schema validation are discarded; prompts never include other users' unrelated data.

### US-M19-07 - Usage limit and graceful degradation
**As a** System administrator, **I want** a monthly usage limit and alerts, **so that** AI cost stays controlled and the platform works without AI.
- Phase: 1 | Requirements: R-62 | Priority: Must
**Acceptance criteria**
1. **Given** a limit of Rs 5,000 (Assumed default) **When** usage reaches 80% **Then** administrators receive an alert.
2. **Given** usage reaches 100% **When** a user calls an AI feature **Then** it shows "monthly AI limit reached" and manual flows keep working.
3. **Given** the provider is down **When** any non-AI flow runs **Then** it is unaffected.
4. **Given** I change the limit **When** I save **Then** the change is audited (M14).
**Validations and edge cases:** limit must be a positive amount; per-feature kill switch available.

### US-M19-08 - Approve which sources AI may read
**As a** System administrator, **I want** to approve which emails and messages AI may process, **so that** client privacy is respected.
- Phase: 1 | Requirements: R-62 | Priority: Must
**Acceptance criteria**
1. **Given** a mailbox is not approved **When** an email arrives **Then** no AI classification or draft is run; it is handled manually.
2. **Given** WhatsApp reading is disabled **When** a vendor replies **Then** no rate is extracted (M17).
3. **Given** I approve a source **When** I save **Then** the approver, time and source are audited.
4. **Given** the default state **When** the system is first installed **Then** all sources are off until ATOL decides (Q-26).
**Validations and edge cases:** approvals can be revoked; revoking stops future processing but keeps history.

### US-M19-09 - AI vendor suggestions
**As a** Marketing executive, **I want** suggested vendors for a requirement, **so that** I do not miss a good broker.
- Phase: 2 | Requirements: R-62 | Priority: Should
**Acceptance criteria**
1. **Given** an open requirement **When** I open "Suggest" **Then** up to 10 vendors are listed with reasons (past rates, response speed, reliability).
2. **Given** a blacklisted or suspended vendor **When** the list is built **Then** it is never included.
3. **Given** I add a suggested vendor **When** I confirm **Then** they join the recipient list; nothing is sent automatically.
4. **Given** I lack vendor-rate permission **When** suggestions load **Then** rates are hidden but reasons remain.
**Validations and edge cases:** fewer than 3 history rows returns "not enough history".

### US-M19-10 - Ask in plain language
**As a** Director, **I want** to ask "lowest rate Mumbai to Delhi 32 ft in last 3 months?", **so that** I get the answer with the list behind it.
- Phase: 2 | Requirements: R-62 | Priority: Should
**Acceptance criteria**
1. **Given** I type or speak the question **When** I submit **Then** I get an answer and a table of the records used.
2. **Given** my role cannot see client rates **When** I ask about margin **Then** the answer says it is not available to my role.
3. **Given** the question is unclear **When** I submit **Then** AI asks one clarifying question instead of guessing.
4. **Given** the answer **When** I tap a row **Then** it opens the placement.
**Validations and edge cases:** answers use only data within my scope; read-only, never edits.

### US-M19-11 - Promise tracking
**As a** Staff user, **I want** promises noted from emails and messages, **so that** I am reminded to keep them.
- Phase: 2 | Requirements: R-60, R-62 | Priority: Should
**Acceptance criteria**
1. **Given** my reply says "will send the rate by 5 pm" **When** I send it **Then** a promise is proposed with due time 5:00 pm today; I confirm or dismiss it.
2. **Given** a confirmed promise **When** 30 minutes remain **Then** I get a reminder; if overdue the manager is notified (M07 ladder).
3. **Given** I complete the action **When** I mark it done **Then** the promise closes.
4. **Given** the time is ambiguous **When** proposed **Then** AI asks me to set the time.
**Validations and edge cases:** only my own outgoing messages create promises (Assumed).

### US-M19-12 - Rate trend outlook
**As a** Marketing executive, **I want** to see whether rates on a route usually rise or fall soon, **so that** I advise clients better.
- Phase: 2 | Requirements: R-62, R-24 | Priority: Could
**Acceptance criteria**
1. **Given** at least 24 months of history **When** I open a route **Then** I see "usually rises in the next 4 weeks" with the seasonal chart as evidence.
2. **Given** less than 12 months of history **When** I open the card **Then** it says "not enough history".
3. **Given** the card **When** shown **Then** it is labelled indicative, not a forecast guarantee.
**Validations and edge cases:** uses completed placements only; shows sample size.

## 4. Module-level validations and edge cases
- All AI calls go through AiService; no module calls a provider directly.
- Provider adapter is swappable; outputs are validated against a schema.
- Hindi/English only; language chosen per user.

## 5. Phase
Phase 1: stories 01-08. Phase 2: stories 09-12.

## 6. Dependencies
M03 (enquiry form), M06 (quote grid), M09 (rate history), M12 (field groups), M16 (AI settings), M17/M18 (inputs), M14 (audit), external AI provider.

## 7. Open questions
- Q-26: AI reading client emails and messages and the usage limit. Default: sources off, limit Rs 5,000/month, personal data masked.
- Q-14: extra languages. Default: English and Hindi only.
