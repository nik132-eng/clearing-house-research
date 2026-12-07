# Cursor Composer prompt: eligibility benefit report on Availity Extend

Paste everything below the line into Cursor Composer, in the main application repository (the one that already has the clearinghouse module and an Availity integration).

---

## Role

You are working in our existing NestJS / React / PostgreSQL medical billing application. It already has a clearinghouse module with some Availity integration. Your job is to add the **eligibility benefit report**: the same content as the Availity Essentials eligibility and benefits print, built only from Availity Extend API responses.

Work in three phases and stop at the end of phases 1 and 2.

1. **Inspect and plan.** Read the existing code and configuration. Write a plan. List your questions. Stop and wait for my answers.
2. **Implement** only after I answer. Small commits.
3. **Report back**: what is done, what is not covered, what needs real sandbox responses.

## How to work (read first)

1. **Think first, then check, then implement.** In this order: understand the request, check the existing code, say what you will do, then build. Do not write code before you have checked how the app already does the same kind of thing.
2. **Follow our existing code base, not a new design.** Copy the structure we already use: module layout, naming, DTO and entity style, config service, error handling, logging, queue or cron patterns, API response format, frontend components and routing. If the existing Availity integration or an existing "pull from Availity" page or flow already does part of this, extend it instead of adding a parallel one. Only add a new pattern when nothing existing fits, and say why.
3. **Reuse the clearinghouse integration module and add the eligibility work there.** We have already built an eligibility check inside the clearinghouse integration module. Do not create a new module or a second Availity client. Find the existing eligibility check (request building, Availity call, stored result, endpoints, screen), reuse it, and add the missing pieces to it: the full request builder with mandatory-field validation, raw response storage, the mapper, the report model, hold rules, and the report screen. In the plan, list what that existing eligibility code already does and what is missing, so we change only the gaps. Do not rewrite working code.
4. **Do not overthink.** Pick the simplest option that fits the existing code. Do not add layers, abstractions or generic frameworks we do not already use.
5. **Ask when you need guidance.** If two options are reasonable, or the code does not show the answer, ask me with a short question and your recommended option. Do not stall on small things: decide, note the decision in the plan, and continue.
6. **Before you implement, tell me in the plan:** where you think each piece should live (files and modules), what you will implement, what you will reuse, and what you will not touch. Wait for my answer, then implement.

## Hard rules

- **No hardcoded values on the report.** Every value shown comes from an Availity API response, from our own database or settings, or from a clearly named configuration value.
- **Requests may be constants for now; responses may not.** Keep sample requests in one fixtures file (`eligibility.sandbox-requests.ts` or similar). They are placeholders that the caller replaces with real HCFA values later. Never hardcode a response in service or mapper code.
- **No guessing response shapes.** We do not have saved Availity Extend responses yet. Do not invent field names. Write the mapper against a typed "raw response" object that we fill from saved sandbox responses. Until then, every field path comes from one mapping file and is marked `// UNVERIFIED: confirm against saved sandbox response`.
- **Missing data is shown as "Not returned"** (or the section is hidden), never invented and never silently defaulted.
- **Do not put patient names, member IDs, dates of birth or real NPIs in code, tests, fixtures, comments or commit messages.** Use obviously fake values.
- **Do not use the client's name in code, comments or commit messages.** Refer to "the client" or "the organization".
- **Where something is not covered, add a comment**, in the exact form: `// NOT COVERED (revisit later): <what> - <why>`.
- **Do not add MCP, AI or claim scrubbing.**
- If anything is unclear, **ask me**. Do not decide silently.

## Phase 1: inspect and plan

Read, do not change:

1. The clearinghouse integration module, especially the existing eligibility check, and any other Availity code: modules, services, controllers, DTOs, entities, migrations, queue or cron jobs.
2. Configuration: env files and config service, how Availity credentials, base URL and token caching are handled today, which environment variables exist, how secrets are stored.
3. Existing data model: patient, insurance policy, claim (HCFA or CMS-1500 data), organization or provider settings (NPI, tax ID, name), and anything that already stores eligibility results.
4. How the frontend shows existing eligibility or insurance information, and what UI library and patterns it uses.
5. Existing tests, logging and error handling conventions.

Then produce a written plan (`docs/eligibility-report-plan.md` in the application repo) with:

- What the existing eligibility check in the clearinghouse module already does, what can be reused as is, and what is missing (a gap table).
- For each part of the report: the exact existing file or module you will extend or copy the pattern from, or a short reason there is none.
- Proposed module and file layout, following existing conventions.
- A short "what I will implement / what I will not" list.
- Data model changes (migrations) if any: store the raw Availity response (JSON), the request, a timestamp, a status, and the link to patient, policy and date of service.
- API design (our own endpoints) and the frontend screen.
- Test plan.
- A list of questions for me.

**Stop after the plan and questions.**

## Availity Extend facts you can rely on

Evidence level: taken from the Extend sandbox Postman collection (request bodies only). The collection has no saved responses.

- Sandbox base URL `https://build.api.availity.com/sandbox`, paths under `/api/v1/`.
- Token: `POST https://avlogin.availity.com/oauth/v1/token`, grant `client_credentials`, scope `auth_extend_m2m`. Cache the token and refresh before expiry (lifetime unverified, assume short).
- Eligibility: `POST /api/v1/coverages`, then `GET /api/v1/coverages/{identifier}` until complete. The identifier location and the "pending" signal are unverified: check the saved response and the `Location` header.
- Also available: `GET /api/v1/payer-list`, `POST /api/v1/member-card`, `/api/v1/claim-status/*`.
- Mandatory request fields for `/coverages` (sent in every sample): `payerIdentifier`, `memberIdentifier`, `patientFirstName`, `patientLastName`, `patientBirthDate` (YYYY-MM-DD), `patientGender`, `patientState`, `subscriberRelationshipCode` (18 self, 01 spouse, 19 child, G8 other), `asOfDate`, `placeOfServiceCode`, `serviceTypes` (array), `providerNpi`, `providerLastName`, `providerTaxIdentifier`, `providerType`, `submitterIdentifier`. Optional: `procedureCodes[]`.
- Service type codes for the benefit sections: 13 ambulatory surgery center facility, 30 general, 98 professional office, CC and CD surgical, 42 home health, AE physical medicine, 12 DME purchase, 7 anesthesia.
- Sandbox is canned: it returns results keyed to fixed test values (payer `EGCH01` with member `MBR1001` active; `BPHP01` with `MBR1002` terminated; `SCB001` with `MBR1006` procedure-specific; `HVH001` with `MBR1004` estimate; `NSBP01` with `NOTFOUND-1001` not found).
- Open (ask me, do not assume): whether one request can carry several `serviceTypes`, whether secondary payer (COB) is returned, the exact response field names, Customer ID versus submitter ID versus organization ID.

## What the report must contain

Source key: **API** = Availity coverage response (field paths unverified), **OURS** = our database or settings, **CALC** = computed from API values, **STATIC** = fixed text we write, **NONE** = no API found, comment it as not covered.

### Header
| Item | Source |
|---|---|
| Date of service | OURS (the `asOfDate` we sent) |
| Transaction ID | API (returned identifier) |
| Transaction time | OURS (timestamp of our call) |
| Customer ID | OURS (account configuration) |

### Member block
| Item | Source |
|---|---|
| Name | API, fall back to what we sent |
| Member status (Active, Inactive) | API |
| Date of birth, gender | API, fall back to what we sent |
| Current plan effective date range | API |
| Relationship to subscriber | API, fall back to what we sent |
| Buttons: Check Claim Status | OURS, uses `/claim-status/*` |
| Button: Member ID Card | API (`POST /member-card`) |
| Buttons: Member's Language Preference, Certificate of Coverage, Patient Attribution | NONE |

### Plan identification
| Item | Source |
|---|---|
| Member ID, subscriber, contract code or case number | API |
| Group number, group name, plan number | API |
| Messages (payer free text) | API |
| Payer name | API, `GET /payer-list` |
| Payer logo | OURS: a logo per payer stored in our own table, optional |

### Other or additional payer
| Item | Source |
|---|---|
| Secondary payer flag, payer name, service type, member identification number, COB date range | API if returned, otherwise "Not returned" and a `NOT COVERED` comment |

### Provider information
| Item | Source |
|---|---|
| Requesting provider name, category, NPI | OURS (organization settings) |
| Per-service-type summary lines (for example "FAC: deductible applies, 10% coinsurance of allowed amount, no copay") | CALC: generated from the benefit entries for each service type. Never typed by hand. |

### Plan maximums and deductibles
| Item | Source |
|---|---|
| Network filter: Out of Network, In Network, All Networks | UI filter over API data |
| Active coverage badge, plan / product, coverage level | API |
| Annual deductible: network, coverage start and end date, amount per calendar year, year to date, remaining, percent | API for limit and remaining, CALC for used and percent |
| Out of pocket, in network: benefit start and end date, limit, year to date, remaining, percent | same |
| Out of pocket, out of network: same fields | same |
| Benefit descriptions (for example "self insured") | API |

### Benefit information (one collapsible section per service type, for example "Ambulatory Service Center Facility - 13")
| Item | Source |
|---|---|
| Network (in or out), coverage level, benefit start and end date | API |
| Name, category, type | API |
| Contact information (for example utilization management phone) | API |
| Coinsurance (percent), copayment (amount) | API |
| Benefit deductible | API |
| Limitations | API |
| Authorization (required, not required, unknown) | API; if the response has no indicator, show "Auth info unknown" |
| In-network and out-of-network rows both, per service type | API |

### Footer
| Item | Source |
|---|---|
| Benefit disclaimer | STATIC, wording written by us (not a copy of Availity's text) |

## Design requirements

1. **One request builder.** Takes patient, policy, claim and organization data and returns the `/coverages` body. Validates all mandatory fields (and NPI is 10 digits, date valid) before calling, and fails with a clear error listing missing fields. No call is spent on an invalid request.
2. **One client service** for Availity: token cache, request, poll with timeout and back-off, structured errors (auth, validation, not found, timeout). Reuse the existing Availity code if it fits; otherwise explain why in the plan.
3. **Store raw.** Save the raw request and raw response JSON for each check, with timestamps. The report is always rebuilt from the stored raw response, so a mapper fix never needs a new payer call.
4. **One mapper file** from raw response to a typed `EligibilityReport` model. All field paths live in this file only. Tag each with `// UNVERIFIED` until confirmed. Unknown fields map to `undefined`, never to a guess.
5. **Hold rules** as a pure function over the report: inactive or not found, authorization required or unknown for the service type, secondary payer present, deductible remaining. Output: proceed, hold or correct, plus reasons.
6. **Our own endpoints**, for example `POST /eligibility/checks` (create and run) and `GET /eligibility/checks/:id` (report JSON). Follow the app's existing auth and validation.
7. **Frontend**: a report screen laid out in the same order as the sections above, with in-network and out-of-network filter, expandable service-type sections, and "Not returned" for missing data. Reuse existing components.
8. **Tests**: unit tests for the request builder and hold rules; mapper tests that read fixture files under `test/fixtures/availity/` (fake data only); a sandbox integration test, skipped unless credentials are set, that runs the five sandbox cases and writes the raw responses to a gitignored folder.
9. **Configuration**: environment variables only for credentials, base URL, scope, timeouts, polling interval. Fail fast at startup if missing. Never log secrets, tokens, or patient data.

## Questions you must ask me before implementing (add any more you find)

1. Where in the clearinghouse integration module should each new piece go? (Default: reuse and extend the existing eligibility check there; ask me before replacing anything.)
2. Is there an existing "pull from Availity" page or flow that this report should extend, and which one? Which database table holds policy and claim (HCFA) data, and which fields map to the mandatory request fields?
3. How is the organization (surgical center) NPI and tax ID stored, and is there one record per center?
4. Which Availity IDs (customer, submitter, organization) are already stored, and where?
5. Should the stored raw response contain patient data, and what is the retention rule?
6. Which frontend screen should show the report, and is a print or PDF version required?
7. Do we have saved sandbox responses yet? If yes, where, so the mapper can be written against them.

## Output of phase 3

- Summary: what was built, which files, which migrations.
- A list of every `NOT COVERED (revisit later)` comment, in a table.
- A list of every `UNVERIFIED` field path, so we can confirm each against real responses.
- Exactly how to run the sandbox test and where the saved responses go.
