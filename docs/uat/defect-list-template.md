# Consolidated defect list: template

Issued by the project manager within 2 business days after the last test day of a round (ATOL-710). One list per round. Copy this file to `UAT-round-N-defect-list.md` (or a spreadsheet with the same columns) and fill it in.

## 1. Header

| Field                      | Value                          |
| -------------------------- | ------------------------------ |
| Round                      | 1 / 2                          |
| Test days                  | from dd-Mmm-yyyy to dd-Mmm-yyyy |
| Date issued                | dd-Mmm-yyyy                    |
| Build tested               | release candidate number       |
| Issued by                  | Project manager                |
| Received by                | ATOL UAT coordinator           |

## 2. Summary

| Item                               | Count |
| ---------------------------------- | ----- |
| Scripts assigned                   |       |
| Passed                             |       |
| Failed                             |       |
| Blocked (with reason)              |       |
| Defects raised                     |       |
| Critical open                      |       |
| High open                          |       |
| Medium open                        |       |
| Low open                           |       |
| Duplicates and rejected            |       |
| Fixed and verified                 |       |

By module:

| Module | Scripts run | Pass | Fail | Blocked | Critical | High | Medium | Low |
| ------ | ----------- | ---- | ---- | ------- | -------- | ---- | ------ | --- |
| M01    |             |      |      |         |          |      |        |     |
| M02    |             |      |      |         |          |      |        |     |
| E2E    |             |      |      |         |          |      |        |     |

(One row per module that has scripts in the round.)

## 3. Defect table

ID format: `UAT<round>-<number>`, for example `UAT1-001`. Sort by severity (Critical first), then module.

| ID       | Severity | Module / ticket | Script ID and step | Title | App, version, language | Reported by (role, branch) | Raised on | Status | Owner | Fix batch | Verified on | Notes |
| -------- | -------- | --------------- | ------------------ | ----- | ---------------------- | -------------------------- | --------- | ------ | ----- | --------- | ----------- | ----- |
| UAT1-001 |          |                 |                    |       |                        |                            |           |        |       |           |             |       |

Column rules:

- **Severity:** Critical, High, Medium or Low, as in [defect-triage.md](defect-triage.md).
- **Status:** New, Needs info, Confirmed, In fix, Ready to test, Verified, Closed, Deferred, Rejected, Duplicate.
- **Fix batch:** the batch number or "support period" or "next release".
- Keep a link to the full bug report (steps, expected, actual, screenshot) for each row.

## 4. Blocked scripts

| Script ID | Reason (what ATOL must provide or what is not built) | Owner | Date expected | Planned in round |
| --------- | ---------------------------------------------------- | ----- | ------------- | ---------------- |

## 5. Decisions needed from ATOL

| # | Decision                                  | Related defects | Needed by | Decision and date |
| - | ----------------------------------------- | --------------- | --------- | ----------------- |

## 6. Round result

| Check                                                              | Result |
| ------------------------------------------------------------------ | ------ |
| All assigned scripts have a result                                 |        |
| No open Critical or High on a P1 script (for go-live)              |        |
| Medium and Low listed with a decision                              |        |
| Regression green before promotion of the fix batch                 |        |

Signed for ATOL (name, date): ____________________

Signed for the delivery team (name, date): ____________________
