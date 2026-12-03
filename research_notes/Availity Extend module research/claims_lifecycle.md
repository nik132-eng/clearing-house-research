# Availity Extend claims lifecycle (validation, 837P/837I submission, TA1/999/277CA, claim status)

Research status (as of 2026-12-03): the Extend API reference (build.availity.com) is behind a login / JavaScript wall and was not readable from this workspace; one follow-up web fetch round was blocked by a permission prompt that went unanswered. So almost everything below is FROM-BUNDLE (request bodies and request descriptions in the Postman collection, which has no saved responses). Labels used: VERIFIED-IN-DOCS (with URL), FROM-BUNDLE, UNVERIFIED. No response field names are asserted anywhere. Legacy partner-portal APIs (`https://api.availity.com/availity/v1/...`, developer.availity.com/partner/...) are a different product and are not used as evidence.

Bundle facts used throughout: variable `baseUrl` = `https://build.api.availity.com/sandbox`; token = `POST https://avlogin.availity.com/oauth/v1/token`, form fields `grant_type=client_credentials`, `client_id`, `client_secret`, `scope=auth_extend_m2m`; collection says the token expires after 15 minutes; every call sends `Authorization: Bearer {{accessToken}}` and `Content-Type: application/json` (FROM-BUNDLE). The "Claims Lifecycle" folder holds 6 groups: X12 validation (4 requests), claim submission (2 groups: accepted, duplicate), and claim status (payer discovery, detailSearch variants, summarySearch, searchBy276 plus valueAdds277).

---

## 1. Which Extend endpoints cover 837P (X12 and JSON), 837I, claim validation / NCCI-style edits, and what do edit results look like?

### Takeaway
Extend (per the bundle) exposes three claim-side calls: X12 edit validation (`POST /api/v1/payment-accuracy/x12/edits`, raw X12 in a JSON string), JSON professional claim submission (`POST /api/v1/claims` with `type: "PC"`) and retrieval (`GET /api/v1/claims`). There is no 837I (institutional) request anywhere in the bundle, no raw-X12 submission endpoint, and no saved edit-result example, so 837I submission, NCCI-style edit content and the edit response shape are all UNVERIFIED.

### Cited Findings
- Availity Extend is the newer developer experience, in an Early Access Program ahead of general availability; the marketing page names claims and claim status as workflow areas but lists no endpoints, docs URL, or customer identifier details — [Availity Extend page](https://www.availity.com/availity-extend/) (VERIFIED-IN-DOCS for the early-access status only)
- The legacy developer.availity.com portal banner points to Extend as the "new developer portal" at build.availity.com, and the legacy portal documents separate products (Claim Statuses 1.0.0, Enhanced Claim Status, Claim Attachments, Patient Cost Estimator) under `/availity/v1`; that legacy page mentions no X12 edits API and no 999/TA1 — [Availity API Guide (legacy portal)](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS; only evidence that the legacy product differs)
- X12 validation endpoint: `POST {{baseUrl}}/api/v1/payment-accuracy/x12/edits`. Body fields, all FROM-BUNDLE:
  - `payload` (string): raw X12 interchange as a JSON string. Source: your own 837P generator output. NOTE: every sample in the bundle contains only the ISA segment (`ISA*00*          *00*          *ZZ*SENDER         *ZZ*RECEIVER       *230101*1200*^*00501*000000001*0*P*:~`), so a full ST/GS/837 sample is not shown. The bundle descriptions say the payload is "a complete X12 professional claim", so the intended content is an 837P, but the bundle does not prove it.
  - `traceIdentifier` (string, UUID in samples e.g. `a1b2c3d4-e5f6-7890-abcd-ef2154879631`): caller-generated correlation ID. Source: generate a UUID per validation call in your platform and store it on the claim record. It is omitted in the "Missing Required Field" sample, whose description says "traceId and formatType omitted", which implies traceIdentifier is required (inferred; the error response is not in the bundle) and hints at a `formatType` field that is NOT in any sample body (UNVERIFIED whether it exists or what values it takes).
  - `customerIdentifier` (string, sample `"25918"`): Availity customer ID of the organization the call is made for. Same value is used in the claims POST. Source: the Availity account/organization onboarding record (see section 5). Meaning is UNVERIFIED beyond the bundle.
  - `payerIdentifier` (string): Availity payer ID. Samples: `EGCH01` (clean), `BPHP01` (active edit error), `HVH001` (warning, non-blocking), `EGCH01` again with traceIdentifier omitted (missing field). Source: payer list (`GET /api/v1/payer-list?payerIdentifier=...`) or the payer-ID printed on the card/clearinghouse payer list. Edits are described as "payer-specific" so payer drives which rule set runs (FROM-BUNDLE description: "required identifiers for payer-specific validation").
  - `lineOfBusiness` (string): sample `"COM1"` in all four requests. See section 5.
- The four sample intents (FROM-BUNDLE descriptions): clean claim (member MBR1001 Michael Smith, no edits expected); "triggers payer-specific or syntax validation feedback" (Diane Wells MBR1013, BPHP01); "triggers a non-blocking warning" (Ethan Parker MBR1004, HVH001); missing required field. This shows the response distinguishes blocking errors from non-blocking warnings; the actual response field names, severity values, segment/element locators and edit codes are UNVERIFIED (no responses saved).
- JSON professional claim submit: `POST {{baseUrl}}/api/v1/claims`. Top-level body FROM-BUNDLE: `claim` (object), `type` = `"PC"` (professional claim; the value for institutional is UNVERIFIED), `customerIdentifier` `"25918"`, `payerIdentifier` `"EGCH01"`. Request description: "Submit the validated professional claim. The response returns the claim ID and confirms that Availity received the transaction." (response field name for the claim ID UNVERIFIED.)
- `claim` object fields, all FROM-BUNDLE, with meaning inferred from X12 837P (005010X222A1) element names and the source in your system:
  - `patient`: `lastName`, `firstName`, `middleName`, `birthDate` (`YYYY-MM-DD`), `genderCode` (`F` in sample; DMG03 values M/F/U), `subscriberRelationshipCode` (`18` = self; SBR02/PAT01 code set), `addressLine1`, `city`, `stateCode`, `zipCode` (9 digits no dash, `303010000`), `countryCode` (`US`). Source: patient demographics table. Note: sample pairs first name Michael with genderCode F, so the sandbox does not validate cross-field sanity.
  - `subscriber`: `memberIdentifier` (insurance ID from card, e.g. `MBR1001`), `groupNumber`. Source: patient insurance record. (No separate subscriber name/DOB block in the sample, consistent with subscriber = patient when relationship code is 18; behaviour for dependents is UNVERIFIED.)
  - `billingProvider`: `lastName` (organization name `Sunrise Family Medicine`), `npi` (10-digit, `2154879631`), `taxIdentifier.ein` (`581234567`), `specialtyCode` (taxonomy `207Q00000X`, Family Medicine), `addressLine1`, `addressLine2`, `city`, `stateCode`, `zipCode`, `countryCode`, `contactInformation.contactName`, `contactInformation.methods.phone|fax|email`. Source: organization/provider record (NPPES for NPI/taxonomy, W-9 for EIN). Billing address in X12 must be a street address, not a PO box (X12 rule, not from bundle).
  - `payer`: `identifier` (Availity payer ID, `EGCH01`), `claimFilingIndicatorCode` (`CI` = commercial insurance, SBR09 code set), `responsibilitySequenceCode` (`P` = primary; S/T for secondary/tertiary). Source: patient coverage record and COB order.
  - `claimInformation`: `controlNumber` (`PAT-20260710-001`; patient control number, CLM01; your own unique claim ID, see section 4), `placeOfServiceCode` (`11`), `frequencyTypeCode` (`1` = original; 7 replacement, 8 void per CLM05-3 code set), `benefitsAssignmentCertification` (`Y`), `providerAcceptAssignmentCode` (`A`), `informationReleaseCode` (`Y`), `providerSignatureOnFile` (`Y`), `diagnoses[]` of `{code}` (ICD-10-CM without decimal in X12; bundle sends `J06.9` WITH a dot, so whether Availity strips it is UNVERIFIED), `serviceLines[]`.
  - `serviceLines[]` item: `procedureCode` (`99213`), `amount` (`"150.00"`, charge, string), `quantity` (`"1"`), `quantityTypeCode` (`UN` units), `fromDate`, `toDate` (`YYYY-MM-DD`), `placeOfServiceCode`, `diagnosisCodePointer1`, `diagnosisCodePointer2` (sample values are the diagnosis codes themselves `J06.9`/`R05.9`, not numeric pointers 1/2 as in X12 SV107). No `modifiers` field appears in the sample; whether a modifier array exists (needed for 59/25/etc.) is UNVERIFIED. No rendering provider, referring provider, prior auth, NDC, or anesthesia fields appear in the sample; their existence is UNVERIFIED.
  - `submitter`: `{}` empty in both samples, so submitter details appear optional or defaulted from the customer record (UNVERIFIED).
- Retrieve: `GET {{baseUrl}}/api/v1/claims?type=PC&payerIdentifier=EGCH01`, query params `type` and `payerIdentifier` FROM-BUNDLE. The request description says to retrieve "using the claim ID returned by the POST response, claim type, and payer" but the claim ID is not shown as a query parameter in the saved URL (parameter name and whether it is a path/query value UNVERIFIED; may be set by a Postman script not stored in the bundle, which has no event scripts for these requests).
- Duplicate case (FROM-BUNDLE): a second POST for a different patient (Karen Diaz, MBR1008) reuses `controlNumber` `PAT-20260710-001` and the same billing provider; its retrieve description says "The response identifies the transaction as a duplicate". This suggests duplicate detection is keyed on at least the claim control number (and/or provider/payer), and that duplicate is reported on the retrieve call rather than the POST (inferred; key fields UNVERIFIED).
- 837I / UB-04: the bundle contains no institutional claim request, no bill type (CLM05-1 + frequency), no facility NPI/attending/operating provider, revenue-code, or condition/occurrence/value-code fields. The `type` enum value for institutional is therefore UNVERIFIED (do not assume `"IC"`). Whether `POST /payment-accuracy/x12/edits` accepts an 837I payload is UNVERIFIED (its `lineOfBusiness` and `payer` params are professional-agnostic).
- NCCI / MUE-style edits: the endpoint path is `payment-accuracy` and Availity markets "payment accuracy" as pre-bill claim editing, but the bundle gives no edit catalog, no NCCI mention, and no edit codes. Treat NCCI coverage as UNVERIFIED. Marketing page: [Availity payment accuracy](https://www.availity.com/payment-accuracy/) was returned in search but not opened, so no claim is made from it.

### Inferences
- Because `claim` is JSON with named fields and not X12, Extend's claims endpoint most likely converts to 837P server-side and submits to the payer; your platform does not need to emit X12 to submit, only to use the edits endpoint (inference).
- The two paths are separate: edits take X12 text, submission takes JSON. A platform that generates 837P X12 for validation must also map the same data to the JSON model for submission, or accept that validated-X12 and submitted-JSON can diverge. This is a design risk to test in sandbox.
- Safest plan: validate with `/payment-accuracy/x12/edits`, submit with `/claims`, and keep in-house rules for anything the edit response does not return.

### Gaps
- Edit response schema (error vs warning, codes, locators), whether a pass/fail flag exists, and whether warnings still allow submit: no saved responses, docs not readable.
- Whether the X12 edits endpoint accepts a full ISA-IEA interchange with multiple claims, and the maximum payload size.
- Institutional claim support (type code, JSON model, bill type, facility NPI, revenue codes) and whether Extend has any 837I or 837D endpoint at all.
- Modifier array name in `serviceLines`, rendering/referring provider blocks, claim-level notes, attachments (PWK).
- NCCI/MUE/LCD edit coverage and which payers have "payer-specific" edits (BPHP01, HVH001 are sandbox payers only).
- Meaning and allowed values of `formatType` (only hinted by one request description).

---

## 2. How are TA1, 999 and 277CA acknowledgments delivered in Extend? Is there a "No response" timeout pattern?

### Takeaway
Nothing in the bundle exposes TA1, 999, or 277CA as separate endpoints or fields. The only post-submission signals visible are: the POST /claims response (claim ID plus "Availity received the transaction"), the GET /claims retrieve (which can report a duplicate), and claim-status calls. Delivery mechanism for acknowledgments (response, polling, files, webhook) is UNVERIFIED, and no "No response" timeout pattern is documented in anything I could read.

### Cited Findings
- Bundle: no request path contains `ack`, `999`, `TA1`, `277ca`, `report`, `transactions` or `files` in the Claims Lifecycle folder; the only claim-side retrievals are `GET /api/v1/claims?type=PC&payerIdentifier=...` and the claim-status GETs (FROM-BUNDLE, based on enumerating every request in the folder).
- POST /claims description: "The response returns the claim ID and confirms that Availity received the transaction." This is the Availity-receipt stage, not an X12 acknowledgment (FROM-BUNDLE description).
- GET /claims description for the duplicate case: "Request the claim submission result using the claim ID from POST response, professional claim type, and payer. The response identifies the transaction as a duplicate." So the GET is a "claim submission result" lookup that can carry a duplicate outcome, i.e. a rejection-like status is retrievable by polling GET (FROM-BUNDLE description). Whether it also carries 277CA-derived accepted/rejected-at-payer statuses is UNVERIFIED.
- The `searchBy276` and `valueAdds277` calls are claim status (276/277), not 277CA; the 277CA is a claim acknowledgment (005010X214) from the payer to the submitter after the claim is accepted/rejected at the front end, while the 277 status response (005010X212) answers a 276 inquiry. This is X12 background from the implementation guide naming, not from Extend docs, so it is UNVERIFIED as to how Extend surfaces it.
- Claim status sandbox scenario "Rejected at Payer" (payer `HVH001`, claimNumber `CLMREJECT`) has retrieve description "Retrieve rejected-at-payer status and payer correction message." So a payer-side front-end rejection is observable through `detailSearch` as status plus a correction message (FROM-BUNDLE description; field names UNVERIFIED).
- Legacy partner portal documents a separate acknowledgment concept only for 278 service reviews and nothing for 999/TA1 on the page I read — [legacy API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS that this legacy page lacks it; not evidence about Extend).

### Inferences
- Because the claims POST is JSON and Availity builds the 837 itself, TA1/999 (interchange/functional syntax acknowledgments from Availity's EDI gateway) may be irrelevant for the JSON path: syntax errors would surface as a 4xx on POST or in the edits call. This is inference only.
- A "No response" pattern, if it exists, is probably something you must build: record submit time on your claim, then poll GET /claims and later claim status until a terminal status or a configurable age (for example payers commonly expect a 277CA within about 1 business day, and a claim not found by status after about 7 days, but those numbers are industry rules of thumb, not Extend facts, UNVERIFIED).

### Gaps
- Whether Extend returns TA1/999/277CA as raw X12, as parsed JSON, via a polling endpoint, as files, or via webhook/event subscription.
- Whether GET /claims without a claim ID lists claims for a payer (the bundle URL has only `type` and `payerIdentifier`) and what status values and timestamps it returns.
- Any Extend-documented timeout, retention window, or "no response" status value.
- Whether payer front-end rejections (277CA "A3/A7/A8" category codes) appear as claim status, and with what CARC/RARC-like codes.

---

## 3. How do claim status calls (detailSearch, summarySearch, searchBy276, valueAdds277) relate to 276/277, and what identifiers must be supplied?

### Takeaway
All four are async-looking POST then GET pairs under `/api/v1/claim-status/`. The bundle shows the POST bodies and a bare GET (no id in the URL). detailSearch is "Claim Status Plus" keyed by payer claim number; summarySearch lists claims by member and date range; searchBy276 submits a real HIPAA 276 inquiry keyed by patient, dates and account number; valueAdds277 enriches an earlier 276 result. The patient control number (your CLM01) is supplied only in searchBy276 as `patientAccountNumber`; detailSearch and valueAdds277 take `claimNumber`.

### Cited Findings
- Payer pre-check (FROM-BUNDLE): `GET /api/v1/payer-list?payerIdentifier=EGCH01`, description: "Confirm the payer supports 276 claim status through API submission before sending an claim status inquiry." Call it before status calls and cache per payer.
- `POST /api/v1/claim-status/detailSearch` (FROM-BUNDLE) fields:
  - `payerIdentifier` (e.g. `EGCH01`, `NSBP01`, `HVH001`, `SCB001`): Availity payer ID.
  - `requestType` = `"CLAIM_NUMBER"`: search mode. Other modes for detailSearch are UNVERIFIED.
  - `claimNumber` (`CLM100201`): the claim number the PAYER issued (ICN/DCN/payer claim control number), or possibly the submitter's number; description says only "claim CLM100201". Scenario names (CLMREVIEW1002, CLMREJECT, CLMDUP100201, CLMNOTFOUND) are sandbox triggers that drive the canned outcome (in review, rejected with correction message, duplicate with "original claim reference", no match). Whether a patient control number can be supplied here is UNVERIFIED.
  - `parentTransactionIdentifier` (UUID, `550e8400-e29b-41d4-a716-446655440001`): same value in every detailSearch sample. Meaning UNVERIFIED; the valueAdds277 description says it is "parent transaction identifier ... from 276 result", suggesting it is an ID returned by an earlier call (summary result or 276 result) used to chain a detail lookup. For a first call in production you probably cannot invent it (UNVERIFIED).
  - `claimIndex` (`0`): index of the chosen claim within the parent result (inferred from summary then "detail search for the selected claim"; UNVERIFIED).
  - `providerNpi` (`2154879631`), `providerTaxIdentifier` (`345678966`; note the claims samples use EIN `581234567` for the same NPI, so sandbox does not cross-check): the billing provider NPI and TIN. Source: organization record.
- `GET /api/v1/claim-status/detailSearch` has no query or path parameters in the bundle. Description: "Retrieve the completed claim status result." How a result is correlated to your POST (response id, Location header, query param) is UNVERIFIED. By analogy, the sibling eligibility flow in this bundle uses `GET /api/v1/coverages/{identifier}`, but claim-status GETs do not show an identifier.
- detailSearch result content from descriptions only (FROM-BUNDLE): full adjudication including "financials, remittance, and remark codes" (selected claim detail), rejected status plus "payer correction message", duplicate status plus "original claim reference", "no-match result", "still reviewing". Remark/remittance codes imply CARC/RARC-type data may be present in status results (field names and which code lists UNVERIFIED).
- `POST /api/v1/claim-status/summarySearch` (FROM-BUNDLE): `payerIdentifier`, `requestType` = `"MEMBER_ID"`, `memberIdentifier` (`MBR1001`), `providerNpi`, `providerTaxIdentifier`, `fromDate`, `toDate` (`2026-07-01` to `2026-07-15`, service date range presumably; UNVERIFIED whether service or received dates). Description: "Search claims for Michael Smith (MBR1001) by given date range ... Retrieve matching claims in the searched range." Use this when you do NOT have the payer claim number; then call detailSearch for the chosen claim.
- `POST /api/v1/claim-status/searchBy276` (FROM-BUNDLE): `payerIdentifier`, `requestType` = `"HIPAA_276"`, `fromDate`/`toDate` (service dates), `patientLastName`, `patientFirstName`, `patientBirthDate`, `patientGender` (`"Male"`, spelled out, unlike claims `genderCode` `F`), `patientSameAsSubscriber` (`true`), `providerLastName` (`Availity Clinic`), `providerNpi`, `providerTaxIdentifier`, `subscriberMemberIdentifier`, `submitterIdentifier` (`111999888`), `submitterLastName` (`Demo Health Services`), `claimNumber` (`CLM2761001`), `patientAccountNumber` (`ACC-2024-78901`), `patientMemberIdentifier`. Description: "Submit HIPAA 276 claim status inquiry ... Retrieve normalized status from 276 inquiry." This matches the 276 (005010X212) structure: payer, information receiver (provider), subscriber/patient, claim identifiers (payer claim number TRN/REF1K, patient account number REF*EJ, service dates). `patientAccountNumber` is where your patient control number (CLM01) belongs (inferred from X12 REF*EJ, UNVERIFIED in Extend). `submitterIdentifier` comes from Availity onboarding (unknown source; matches an open item in `docs/replication-plan.md`).
- `POST /api/v1/claim-status/valueAdds277` (FROM-BUNDLE): `parentTransactionIdentifier` (`...446655440003`, different from the detailSearch UUID), `payerIdentifier`, `requestType` = `"VALUE_ADDS_277"`, `claimNumber` (`EFT77621`, different from the 276 sample claim `CLM2761001`), `claimIndex` (`0`), `providerTaxIdentifier`, `processedDate` (`2026-01-20`). Description: "Request enriched 277 using parent transaction identifier, payer identifier, claim number from 276 result." then "Retrieve enriched 277 response." Interpretation: after the 276 result returns payer claim info, request additional 277 data (the "value-added" content, exact content UNVERIFIED) for a specific claim in that result using the parent transaction ID and index. `processedDate` is likely the claim processed/paid date from the 276 result (UNVERIFIED).
- Relationship to X12 (background, not Extend docs): 276 = request, 277 = response in 005010X212; 277CA (005010X214) is a different transaction answering a submitted claim. Extend's names ("HIPAA_276", "VALUE_ADDS_277") confirm the 276/277 mapping for searchBy276 and valueAdds277; detailSearch and summarySearch are described as "Claim Status Plus" (a proprietary-style search) and not explicitly as 276/277 (FROM-BUNDLE folder names).
- The legacy Enhanced Claim Status product is described as supporting 276/277 plus "proprietary summary and detail calls" — [legacy API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS for the legacy product only). The Extend names look conceptually parallel, but do not carry over legacy request/response shapes.

### Inferences
- Identifier ladder for your platform: (a) after submit, store Availity claim ID and your `controlNumber`; (b) status by payer claim number only works once you know it, which comes from summarySearch/276 results or the 835; (c) before that, use summarySearch (member, NPI, TIN, date range) or searchBy276 with `patientAccountNumber` = your control number.
- `parentTransactionIdentifier` and `claimIndex` look like pagination/selection handles tying detail calls to a prior result. If so, detailSearch is two-step in practice (summary then detail) unless the ID can be self-generated; test in sandbox.
- Status calls are the only visible Extend route to payer-side rejection text, so poll them after claims POST for the "No response" and "Rejected" workflow.

### Gaps
- Response schemas for all four GETs; how the GET finds your POST (no ID in URL); polling interval, TTL, and rate limits.
- Whether detailSearch accepts patient control number, and valid `requestType` values beyond `CLAIM_NUMBER`, `MEMBER_ID`, `HIPAA_276`, `VALUE_ADDS_277`.
- Real meaning and source of `parentTransactionIdentifier`.
- What "value-added" adds (clarification of denial reasons, CARC/RARC text, payment info) and which payers support it.

---

## 4. What is "customerIdentifier" and where is it found? What are lineOfBusiness values? (also: control number handling)

### Takeaway
`customerIdentifier` appears only in the validation and claims POST bodies (always `"25918"` in the bundle). Its definition, and where to find it, are not in the bundle or in any Extend page I could read. `lineOfBusiness` appears only as `"COM1"`; the allowed list is UNVERIFIED.

### Cited Findings
- `customerIdentifier` is present in 5 bodies: 3 X12 edit requests with a traceIdentifier, the missing-trace request, and both `POST /claims` bodies; value `"25918"` everywhere (FROM-BUNDLE). It is absent from all claim-status bodies, which instead take NPI/TIN (FROM-BUNDLE).
- The legacy partner FAQ refers to an "Availity Customer ID" and legacy response examples use `customerId` — [legacy API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS for legacy wording only; the Extend `customerIdentifier` is probably the same concept but that is UNVERIFIED). In the Availity Essentials portal the customer ID is associated with the organization record (UNVERIFIED here; confirm in Essentials under organization/admin pages or with your Availity account manager).
- `lineOfBusiness` = `"COM1"` in all four validation calls (FROM-BUNDLE). Meaning is UNVERIFIED; by name it likely denotes commercial. The bundle uses claim filing indicator `CI` (commercial) in the claims POST, which is consistent but separate. Other values for Medicare, Medicaid, etc. are UNVERIFIED and must not be guessed.
- Control number: `claimInformation.controlNumber` (FROM-BUNDLE, `PAT-20260710-001`) is the patient control number. The duplicate scenario reuses it for a different patient/member, producing a duplicate result (FROM-BUNDLE description), so use globally unique control numbers per claim (one per submission, new for replacements per payer rules).

### Inferences
- Treat `customerIdentifier` as a per-tenant configuration value (one per Availity customer org), not per claim; store it on the billing organization record.
- For a multi-practice platform, expect one customerIdentifier per client organization (UNVERIFIED).

### Gaps
- Official definition and the exact UI path or API call that returns the customer identifier; whether it equals the Availity "customer ID" in Essentials.
- Full `lineOfBusiness` enum and how it affects edit sets.
- Whether the token scope or client app is tied to a customerIdentifier in production.

---

## 5. Which parts of the user's modules are covered by Extend and which must be built in-house?

### Takeaway
Extend covers (per the bundle): X12 edit validation, JSON 837P-style submission and retrieval, and four claim-status lookups. It does not visibly cover 837I, 837P X12 file generation, acknowledgment parsing (TA1/999/277CA), 835/CARC rejection handling, or any named scrubbing rule for modifiers. Those, plus your claim lifecycle state machine, remain in-house until Availity docs prove otherwise.

### Cited Findings
Module coverage table (status of each is FROM-BUNDLE for what exists, UNVERIFIED for what the bundle lacks):

| Your module | Extend coverage | Build in-house |
|---|---|---|
| 837P generation | Not needed for JSON path (`POST /claims` accepts JSON, type `PC`). Needed only if you use `POST /payment-accuracy/x12/edits`, whose input is raw X12 (FROM-BUNDLE) | X12 837P writer (ISA/GS/ST, loops 2000A/B, 2300, 2400), JSON mapper for `/claims`, data model to feed both |
| 837I generation | Not in bundle (UNVERIFIED) | Everything, until an institutional endpoint is confirmed: UB-04 bill type, facility NPI, revenue codes, condition/occurrence/value codes |
| Control number tracking | Only echoes `controlNumber` in the claim JSON and uses it for duplicate rejection (FROM-BUNDLE); returns a claim ID on POST (name UNVERIFIED) | Own table mapping claim to controlNumber, Availity claim ID, ISA/GS/ST control numbers (if raw X12 is used), payer claim number, trace identifiers; uniqueness generation |
| Response parsing | Normalized JSON from GETs (`claims`, `claim-status/*`); exact schema UNVERIFIED | Mappers/parsers for every response; storage of raw JSON; status state machine |
| Acknowledgments (TA1/999/277CA) | Not exposed in bundle | Poll GET /claims and claim status; treat as UNVERIFIED until acknowledgments are found in Extend docs |
| CARC / RARC rejection handling | Claim status detail description mentions "remittance, and remark codes" (FROM-BUNDLE); no 835 endpoint in Claims Lifecycle | CARC/RARC lookup tables (WPC code lists), denial reason mapping, rejection worklists, 835 ingestion (Extend 835/remittance availability UNVERIFIED) |
| Scrubbing rules (modifiers 59, 33, 24, 25, 26, 78, 79) | Payer-specific X12 edits (FROM-BUNDLE: `payment-accuracy`, "payer-specific"). Which modifier edits run is UNVERIFIED; no NCCI evidence | Your own rules engine; see background below |

- Modifier rule background (general industry knowledge, not from Extend; UNVERIFIED as an Extend feature): 59 distinct procedural service (NCCI bypass), 25 significant separately identifiable E/M same day as procedure, 24 unrelated E/M in post-op period, 26 professional component, 78 unplanned return to OR in global period, 79 unrelated procedure in global period, 33 preventive service (commercial payers, ACA no-cost-share). Rules must check procedure pairs against the NCCI PTP table, MUE values, global periods and payer policy; none of this is shown as an Extend capability.
- Extend sandbox is canned: scenario triggers are specific member IDs and claim numbers (MBR1001, MBR1004, MBR1008, MBR1013, CLMREJECT, etc.), so sandbox validation outcomes do not prove real rule coverage (FROM-BUNDLE).
- Other bundle claim-adjacent endpoints, useful but out of scope here: `POST/GET /api/v1/patient-cost-estimates/professionals` and `payer-list` (FROM-BUNDLE).

### Inferences
- Minimum viable flow on Extend only: (1) in-house scrubber, (2) `x12/edits` for payer-specific validation (needs X12), (3) `POST /claims` JSON, (4) poll `GET /claims`, (5) `summarySearch` then `detailSearch`, `searchBy276` for stuck claims, (6) `valueAdds277` for denials.
- The dual representation (X12 for edits, JSON for submission) argues for a canonical internal claim model with two serializers and a test that compares them.

### Gaps
- Whether Extend has 835/ERA, claim attachments, claim file upload, or claim list endpoints (a 835 endpoint would change the CARC row).
- Whether the claims endpoint supports modifiers, rendering provider, prior auth, or secondary claims (COB loops 2320/2330).
- Official Extend docs access: needs a logged-in Extend portal session or an Extend onboarding contact; recommended next step is to run the bundle in the sandbox and save every response JSON, then re-run this research against those responses.
