# Replicating the eligibility report with live Availity APIs (nothing hardcoded)

## 1. Report buttons and sections mapped to APIs

| Report element | Availity API in the bundle | Status |
|---|---|---|
| Header, member, group, plan, payer, messages, secondary payer | `POST /api/v1/coverages` then `GET /api/v1/coverages/{identifier}` | Core. Same 271 data as the portal. |
| Plan Maximums and Deductibles; Benefit Information | Same coverages result, benefit entries | Core. |
| Payer validation (does this payer support eligibility) | `GET /api/v1/payer-list?payerIdentifier=` | Use before every first check per payer. |
| **Member ID Card** button | `POST /api/v1/member-card`, `GET /api/v1/member-card/{key}` | Available. Inputs mostly come from the coverages result. |
| **Check Claim Status** button | `POST /api/v1/claim-status/detailSearch` and `/summarySearch` (+ `GET` to retrieve) | Available. Needs a claim reference from our own claims table. |
| Care gaps (extra) | `POST /api/v1/care-reminders` | Optional. |
| Patient cost estimate (extra) | `POST /api/v1/patient-cost-estimates/professionals` with `coverageIdentifier` | Optional, builds on the same inquiry. |
| Certificate of Coverage, View Member's Language Preference, Patient Attribution | none in the bundle | These look portal-only. Confirm with Availity before promising them. |
| Date of Service, Transaction ID, Time, Customer ID | our own data: `asOfDate`, returned `identifier`, our timestamp, org config | Not an API field. |

## 2. What "no hardcoding" means here

| Value | Where it must come from |
|---|---|
| Provider NPI, TIN, name, submitter ID | Organization/provider tables or config. Never literals in code. |
| Payer ID | Payer mapping table (insurance company in our system to Availity payer ID), validated with `payer-list`. |
| Patient name, DOB, gender, state, member ID, relationship | Patient and insurance records in the database. |
| Date of service, place of service, procedure codes | The encounter/booking record. |
| Service types to request | A configurable list per claim type (table or config), not constants in code. |
| Benefit amounts, percentages, network flags, dates, messages | **Only from the API response.** The report never contains a value the payer did not return. |
| Service type labels (for example "Ambulatory Service Center Facility - 13") | A reference table seeded from the official X12 service type code list, looked up by the code in the response. |
| Client ID, secret, base URL, scope | Environment or secret manager. |

Anything the response does not contain is shown as "not returned by payer", not guessed.

## 3. Steps to get real data

1. **Availity access.** Create a developer application in the Availity developer portal (Extend). That gives `client_id` and `client_secret`. Confirm with Availity which APIs (Coverages, Claim Status, Member Card) your plan includes.
2. **Sandbox first.** Import the Postman bundle, set the sandbox credentials, run the Coverages folders, and save every raw response (active, terminated, not found, procedure-specific). The sandbox returns canned data for the test members only.
3. **Production onboarding.** The organization needs an Availity account with the provider NPI and TIN registered, and transaction enrollment for eligibility where a payer requires it (the bundle has `/transaction-enrollments` for this). Ask Availity for the production token scope and the `submitterIdentifier` value.
4. **Real payers.** Look up each payer's Availity ID through `payer-list`. Do not guess IDs from payer names.
5. **First live checks** on a few real patients with a known coverage status, compared against the Availity Essentials portal print (your current screenshot). Differences show mapper gaps.

I cannot call Availity from this workspace (no credentials, restricted network), so steps 1 to 5 are yours. Send me the saved sandbox JSON and I will write the mapper against it.

## 4. Build order

1. **Auth + submit + poll** (done in `nestjs-availity`). Add retries, timeout handling, and a rate limit.
2. **Persist** every inquiry: request JSON, raw response JSON, identifier, status, `asOfDate`, who ran it, when. Suggested table `eligibility_inquiry`; link it to patient, encounter and claim.
3. **Normalize** the raw JSON into `EligibilityReport` (mapper, pending real responses). Optionally store benefits as rows (`eligibility_benefit`) so reports and claim scrubbing can query them.
4. **Hold rules** (done) running on the normalized result at claim creation.
5. **Render** the report as HTML, then PDF, in the screenshot layout. All text comes from `EligibilityReport`.
6. **Auto summary lines** (the purple notes) generated per service type from the normalized benefits.
7. **Refresh policy**: rerun when the date of service changes or the saved result is older than your limit.
8. **Buttons**: wire Member ID Card and Check Claim Status to their APIs; hide the portal-only buttons.

## 5. Risks to settle early

- Payers differ in which benefits they return for which service types. Expect some payers to return only general coverage for `30`.
- Dependent patients (spouse or child) may need the subscriber's details; test with a real dependent before relying on it.
- Eligibility responses contain PHI. Encrypt at rest, restrict access, and do not log raw payloads.
