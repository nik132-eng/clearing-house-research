# clearing-house-research

Research and reference implementation for integrating our medical billing platform with the **Availity** clearinghouse, replacing the EZClaim + TriZetto flow.

## Contents

| Path | What it is |
|---|---|
| `presentation.md` | Presentation: requirements, HCFA-to-eligibility mapping, findings, data sources, demo plan, questions for Availity |
| `docs/cursor-prompt-eligibility-report.md` | Prompt for Cursor Composer: inspect the main app, plan and build the eligibility benefit report |
| `docs/cursor-prompt-eligibility-report-second.md` | Second Cursor prompt: answers to the plan questions, re-pull rule, PDF, template values, sample responses, build order |
| `docs/cursor-prompt-eligibility-report-third.md` | Third Cursor prompt: hardcoded request list, response-driven report, collection as contract, redesigned report and PDF |
| `docs/cursor-prompt-eligibility-report-fourth.md` | Fourth Cursor prompt: portal-matching layout, service type panels and meanings, provider auto-fill, request constants, API activity panel, PDF |
| `docs/availity-integration-brief.md` | One-page brief: requirements, plan, findings, and the questions to confirm with Availity |
| `docs/eligibility-guide.md` | End-to-end guide: how to run an eligibility check (270/271) with Availity and build the eligibility report |
| `docs/field-dictionary.md` | Every request field: meaning, format, and where to get it in the billing system |
| `docs/replication-plan.md` | Live (no hardcoding) eligibility report plan |
| `reports/Availity Extend module research.md` | Deep research: all five modules mapped to Availity Extend, ID lookup, AI/MCP integration |
| `research_notes/` | Per-topic notes behind that report (claims, remittance, eligibility/auth/IDs, MCP and AI) |
| `nestjs-availity/` | NestJS skeleton: auth, eligibility call + polling, hold rules |

Source of the API inventory: the **Availity Extend Sandbox Bundle** (Postman collection, base URL `https://build.api.availity.com/sandbox`). That bundle contains request bodies only, with no saved responses, so response field paths still have to be confirmed against a real sandbox response (see "Open items" in the guide).

## Scope of the Availity integration objective

Current focus: **eligibility (270/271)** from HCFA values and the eligibility report built from API data. Provider inbox, patient creation screens, claim scrubbing, MCP and AI are out of scope for now (see `presentation.md`).

1. **Eligibility**: use HCFA values to check coverage for the date of service; auto-attach and refresh the 271 during claim creation; out-of-network warnings; supervising and ordering/referring NPIs.
2. **Submission and EDI responses**: 837P generation; patient control number vs payer claim control number; TA1, 999 and 277CA parsing; CARC handling and no-response polling.
3. **Payment posting (835 / ERA)**: fetch ERAs; Allowed = Paid + Patient Responsibility + Adjustments; map CARC and RARC.
4. **Reconciliation and EOM**: EFT trace matching; suspense queue for deposits without an ERA; unbilled alerts; provider split reports.

## Availity APIs in the bundle, by area

| Area | Endpoints |
|---|---|
| Auth | `POST avlogin.availity.com/oauth/v1/token` |
| Eligibility | `GET /api/v1/payer-list`, `POST /api/v1/coverages`, `GET /api/v1/coverages/{identifier}`, `POST /api/v1/member-card`, `POST /api/v1/care-reminders`, `POST /api/v1/patient-cost-estimates/professionals` |
| Claims | `POST /api/v1/payment-accuracy/x12/edits`, `POST /api/v1/claims`, `/api/v1/claim-status/*` |
| Remittance | `POST /api/v1/remittance/checks/search`, `/checks/details`, `/claims/search`, `/claims/details` |
| Enrollment | `/api/v1/transaction-enrollments*` |
| Interoperability (FHIR) | payer catalog, P2P member match, bulk export, prior auth (CRD/DTR/PAS) |

## Secrets

Never commit client IDs or secrets. Copy `nestjs-availity/.env.example` to `.env`.
