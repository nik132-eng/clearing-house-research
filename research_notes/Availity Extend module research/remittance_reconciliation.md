# Payment posting (835/ERA) and reconciliation on Availity Extend (research as of 2026-12-03)

Labels: VERIFIED-IN-DOCS (URL given), FROM-BUNDLE (Postman collection `8696a91b-bundle.json`, read with `python3 -I`; it contains request bodies only, 0 saved responses), UNVERIFIED (general X12/industry knowledge or inference, not confirmed in a fetched source).

IMPORTANT SOURCE CAVEAT. The only Availity remittance documentation I could read is the **partner-portal "Remittance Data API (BETA)"** (paths `/remittance-data-api/v1/...`). That is a different product from Extend (`/api/v1/remittance/...`). The Extend docs site `build.availity.com` could not be fetched (the fetch was blocked pending user approval; I did not retry). So every Extend response-field name below is UNVERIFIED. The partner-beta field names are shown only as a likely analogue and differ from the Extend request names in the bundle.
- Extend is a newer developer portal that links to build.availity.com — [Availity API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS).
- Extend is described as an enhanced developer experience and agent-ready activation layer, currently in an Early Access Program — [Availity Extend page](https://www.availity.com/availity-extend/) (VERIFIED-IN-DOCS). The press release lists "Remittance and Payments" among initial workflows, "sandbox access", and says availability depends on capability, payer participation, approvals, contracts and release status — [Availity news](https://www.availity.com/news/availity-extend-securely-opens-the-nations-largest-health-intelligence-network-to-builders-automation-and-ai-agents/) (VERIFIED-IN-DOCS).
- The older `/availity/v1/...` APIs are a different product; not covered here.

---

## Q0. Extend remittance request fields (from the bundle) and where each value comes from

### Takeaway
The bundle has four POST endpoints under `/api/v1/remittance/` (checks/search, checks/details, claims/search, claims/details). All use Bearer token and JSON bodies. Only the request shape is known; `organizationIdentifier` is the Availity-assigned organization number from Availity Essentials. There is no `/checks/x12` endpoint in the bundle.

### Cited Findings
- Endpoints in folder "Remittance" (6 scenario folders, 7 requests, no responses): `POST {{baseUrl}}/api/v1/remittance/checks/search`, `.../checks/details`, `.../claims/search`, `.../claims/details`. Headers: `Authorization: Bearer {{accessToken}}`, `Content-Type: application/json`. baseUrl `https://build.api.availity.com/sandbox`. Token: `POST https://avlogin.availity.com/oauth/v1/token` — FROM-BUNDLE.
- Token flow per Availity guide: client credentials grant, `scope=hipaa`, token expires after 300 seconds; every call (including polling) counts toward rate limits; Demo 5 TPS / 500 per day, Standard 100 TPS / 100,000 per day — [Availity API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS for the partner portal; whether Extend remittance uses the same scope/limits is UNVERIFIED).
- **checks/search body** — FROM-BUNDLE: `checkDateFrom` ("2024-01-01"), `checkDateTo` ("2024-01-31"), `organizationIdentifier` ("1000123456"), `payerIdentifier` ("EGCH01"), `taxIdentifier` ("000000001"), `npi` ("2154879631"), `checkValue` (175, a JSON number). One sample (the "no remittance found" case) also sends `checkNumber` ("EFT123456") to checks/search, so `checkNumber` is accepted as a search filter — FROM-BUNDLE.
- **checks/details body** — FROM-BUNDLE: `checkNumber` ("EFT123456") plus the same filters as checks/search (`checkDateFrom/To`, `organizationIdentifier`, `payerIdentifier`, `taxIdentifier`, `npi`, `checkValue`). Bundle description: "Retrieve complete check details for the check associated with CLM100201".
- **claims/search body** — FROM-BUNDLE: `checkDateFrom`, `checkDateTo`, `organizationIdentifier`, `serviceDateFrom`, `serviceDateTo`, `payerIdentifier` ("HVH001"), `npi`, `totalPaidValue` (100), `totalChargeValue` (150), `taxIdentifier`; the access-denied sample also sends `claimNumber` ("CLM2024001").
- **claims/details body** — FROM-BUNDLE: `claimNumber` ("CLM200301"), `checkNumber` ("CHK55402"), `checkDateFrom/To`, `organizationIdentifier`, `serviceDateFrom/To`, `payerIdentifier`, `npi`, `taxIdentifier`. Bundle description says it returns "service lines and adjustment reason codes" — FROM-BUNDLE (the description is the author's text, not a schema).
- Error scenarios (requests only, no response saved) — FROM-BUNDLE: (1) "Missing Check Date From": checks/search with `checkDateFrom` omitted. (2) "Date Range Exceeds Two Years": 2021-01-31 to 2024-01-31. (3) "Payee Not Authorized": claims/search with `taxIdentifier` "999999999" and `npi` "1234500000". (4) "No Remittance Found": valid search, payer SCB001, `checkNumber` EFT123456, `checkValue` 1500.
- Date format: bundle uses ISO `YYYY-MM-DD`; the partner-beta doc says `MM/DD/YYYY` — [Remittance Data API (Beta)](https://developer.availity.com/blog/2025/5/21/remittance-api) (VERIFIED-IN-DOCS for beta). For Extend, ISO is FROM-BUNDLE; treat as the working format until a real sandbox call confirms.
- Partner-beta field analogues (VERIFIED-IN-DOCS, same URL): `checkAmount` (String, check/EFT amount), `taxId` (provider TIN), `npi`, `organizationId` ("the unique number that Availity uses to identify your organization", optional on most endpoints), `payerId` ("payer's Availity-specific identifier"), `checkDateFrom/To` required, two-year maximum, `totalPaidAmount`, `totalChargeAmount`. Required there: `checkNumber`+`taxId` for checks/details, `claimNumber`+`taxId` for claims/details, `taxId` for claims/search.
- `organizationIdentifier` location: Availity shows organization identifiers under "View Identifiers / Organization Identifiers" in Availity Essentials (stated for payer sender IDs such as Florida Blue) — [Availity API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS that this screen exists; that the value is the same one the Extend field expects is UNVERIFIED).
- Beta behaviour on ambiguous details requests: "Search returned multiple results. Please include more search criteria to reduce result set." Beta search returns pages (`edges`, `pageInfo`, `totalCount`) — [Remittance Data API (Beta)](https://developer.availity.com/blog/2025/5/21/remittance-api) (VERIFIED-IN-DOCS for beta only).

### Field-by-field: meaning and where the value comes from (platform-side sources)
| Extend field (FROM-BUNDLE) | Meaning | Source in our platform / Availity |
|---|---|---|
| `checkDateFrom`, `checkDateTo` | Payment (check/EFT issue) date window, NOT service date; max 2 years (bundle error case; beta doc). Required (bundle error case). | Our sync job: last successful poll date minus overlap (e.g. 3-5 days) to today. UNVERIFIED design advice. |
| `organizationIdentifier` | Availity-assigned organization number (beta: "unique number Availity uses to identify your organization") | Availity Essentials > organization identifiers; store once per client org in our tenant config. |
| `payerIdentifier` | Availity payer ID (beta: "payer's Availity-specific identifier"); bundle uses codes like EGCH01, HVH001, SCB001 | Same payer ID used for eligibility/claims; from `GET /api/v1/payer-list` (FROM-BUNDLE: payer-list endpoint exists). |
| `taxIdentifier` | Billing provider TIN (payee) | Practice/billing entity record (835 payee REF*TJ). Must be authorized for the token's organization (bundle access-denied case). |
| `npi` | Payee/billing NPI | Billing-provider NPI from the claim. |
| `checkValue` | Check/EFT amount filter (number). Beta analogue is `checkAmount`. | Bank deposit amount when searching from a bank line. |
| `checkNumber` | Check number or EFT trace number as the payer reports it (bundle sample "EFT123456"; the 835 TRN02 mapping is UNVERIFIED) | From bank statement / prior check search result. |
| `claimNumber` | Claim number: whether this is the patient control number (CLP01) or payer claim control number (CLP07) is UNVERIFIED. Beta-doc output has `claimControlNumber` and `patientAccountNumber`. | Our claim record; store both. |
| `serviceDateFrom/To` | Date of service window | Claim header/line DOS. |
| `totalPaidValue`, `totalChargeValue` | Filters on claim paid and charged totals (numbers) | Claim billed amount (CLM02) and expected paid. |

### Inferences
- Request-field names in Extend (`...Identifier`, `...Value`) differ from the partner-beta (`...Id`, `...Amount`). Do not copy beta payloads into Extend code; generate types from the real Extend OpenAPI when access is granted.
- A pull-by-date design (checks/search with a rolling `checkDateFrom/To`) fits the two-year cap; backfill is limited to two years per request, so chunk historical loads.

### Gaps
- No Extend schema, response, pagination, rate limit, or error body for remittance was readable (build.availity.com blocked). Real field paths must be confirmed against an actual sandbox response.
- Whether `checkDateFrom/To` in Extend accept ISO or MM/DD/YYYY, and whether `taxIdentifier` is required on every endpoint, is unconfirmed.
- Exact HTTP status codes/error bodies for the four error scenarios are unknown (no saved responses).

---

## Q1. What does remittance return vs a raw X12 835? Is raw 835 downloadable?

### Takeaway
The partner-beta API says its response fields follow the 835 TR3 and has a dedicated `/checks/x12` endpoint returning raw 835 text; Extend's bundle has no such endpoint, so raw 835 availability in Extend is UNVERIFIED. The beta documentation does not list service lines, CAS, CARC/RARC, PLB or TRN fields; the bundle only asserts claims/details returns "service lines and adjustment reason codes".

### Cited Findings
- Beta: "Response fields follow the ASC X12 TR3 for Health Care Claim Payment/Advice (835)"; five endpoints incl. `POST /remittance-data-api/v1/checks/x12` — [Remittance Data API (Beta)](https://developer.availity.com/blog/2025/5/21/remittance-api) (VERIFIED-IN-DOCS for partner beta).
- Beta checks/x12 returns `x12Responses`: array of objects with `checkNumber`, `checkAmount`, `taxId`, `npi`, `payerId`, and `x12` (raw 835 text beginning with ISA, GS, ST) — same URL (VERIFIED-IN-DOCS, beta). It does not list `organizationId` for that endpoint.
- Beta check node fields: `checkDate`, `checkNumber`, `checkAmount`, `payerName`, `payerPrimaryId`, `payeeName`, `payeeNpi`, `payeeTaxId`, `totalClaimCount`, `transactionType`, `paymentMethodCd`, `currencyCd`, `hasExternalEOB`. Check details add `payerPrimaryIdType`, payer/payee address fields, `transactionHandlingCd`, `paymentFormatCd`, `productionDate`, plus `claimSummaries[]` with `patientAccountNumber`, `claimControlNumber`, `claimPaymentAmount`, `totalClaimChargeAmount`, `patientResponsibilityAmount`, `claimFilingIndicatorCode`, `status`, `hasExternalEOB`, `hasMultipleEOBRemits`. Claims details add `memberIdNumber`, `groupNumber`, `payerAddressLine1`, `payerCityStateZip`, `payerPhoneNumber`. — same URL (VERIFIED-IN-DOCS, beta only).
- The beta page states: service line details, adjustments, CARC/RARC codes are "not in this page"; it refers to the X12 TR3 — same URL (VERIFIED-IN-DOCS that docs are silent). Extend bundle claims/details description mentions "service lines and adjustment reason codes" — FROM-BUNDLE (narrative only).
- Beta purpose: let providers search/view ERA "without X12 connectivity", with JSON intended for building a check/claim PDF — same URL (VERIFIED-IN-DOCS).
- 835 structure for comparison (X12 005010X221A1): BPR (payment method, amount, effective date BPR16), TRN (TRN02 reassociation trace number, TRN03 payer originating company ID) — TRN fields per [CAQH CORE EFT/ERA Reassociation Rule](https://www.caqh.org/hubfs/EFTERA_Reassociation_Rule.pdf) (VERIFIED-IN-DOCS); CLP (claim payment), CAS (adjustments), SVC (service lines), PLB (provider-level adjustments) — [UHC EDI 835 PLB guide](https://ams-gateway.uhcprovider.com/content/dam/provider/docs/public/resources/edi/EDI-835-Provider-Level-Adjustments.pdf) (VERIFIED-IN-DOCS for PLB). CLP/CAS/SVC loop layout is general X12 knowledge (UNVERIFIED in a fetched source).
- Availity lists ASC X12N 835 005010X221A1 as the claim payment/advice standard and calls its REST remittance API "Remittance Data API (BETA)" — [Availity API guide](https://developer.availity.com/blog/2025/10/31/availity-api-guide) (VERIFIED-IN-DOCS).

### Inferences
- Plan for two ingestion modes: (a) JSON claims/details for claim and line data; (b) raw 835 if Extend exposes an x12 endpoint. If it does not, we cannot see PLB or TRN03/BPR directly unless the JSON exposes them; test both in sandbox before designing the schema.
- Because the beta docs say nothing about PLB, treat PLB availability in JSON as unknown. Without PLB, check totals cannot be balanced (claims paid sum != BPR02).
- Consider also enrolling for conventional 835 delivery (SFTP/clearinghouse mailbox) as fallback if Extend JSON lacks PLB/TRN; that is outside "Extend only", so only a risk note.

### Gaps
- Whether Extend has a raw 835 endpoint; Extend response field names for service lines, CAS group/reason/amount, RARC (LQ), PLB, TRN02/TRN03, BPR; whether JSON mirrors 835 loop 2110 (service line CAS).
- Payer coverage list for Extend remittance (which payers return data) — the beta says check Availity Essentials Payer List "REST API: Available".

---

## Q2. Posting formula (Allowed = Paid + Patient Responsibility + Adjustments) from CAS groups; pitfalls

### Takeaway
Implement posting at service-line level from CAS group codes: PR = patient responsibility, CO/OA/PI = adjustments that never go to the patient (CO contractual write-off; OA/PI need payer-specific handling). Allowed is derivable only after you decide which CO/OA/PI amounts are contractual. Reversals (CLP02=22, negated amounts) and PLB must be handled separately from claim posting or the check will not balance.

### Cited Findings
- Reversal rule (005010X221A1 1.10.2.8, RFI 2442): reversal uses status code 22 and negates all original charge, payment and adjustment amounts; it repeats every original CARC, RARC and group code; reversal comes first, then the corrected claim payment — [X12 RFI 2442](https://x12.org/resources/requests-for-interpretation/rfi-2442-processing-reversals-and-corrections-11028) (VERIFIED-IN-DOCS).
- PLB: the dollar amount in the PLB balances the transaction; negative moves a balance forward, positive applies a previous balance; the reference ID identifies the claim except for FB, IR, J1, L6 and CS (provider write-off) — [UHC EDI 835 PLB guide](https://ams-gateway.uhcprovider.com/content/dam/provider/docs/public/resources/edi/EDI-835-Provider-Level-Adjustments.pdf) (VERIFIED-IN-DOCS, UHC-specific conventions).
- PLB codes per the UHC guide (payer-specific usage): FB forward balance; WO overpayment recovery (positive when taken); 72 authorized return (negative), balanced by a positive WO; IR IRS withholding (claim posts, provider does not receive the funds); J1 non-reimbursable (claim posts, funds not received); L6 interest owed (negative, adds to check total; claim interest also in AMT*I of loop 2100); CS adjustment (lost-check reissue or FB write-off) — same URL (VERIFIED-IN-DOCS).
- Reversal/corrected claims in separate transactions: balanced by a negative WO (reversal) and a positive WO (corrected claim) per UHC — same URL (VERIFIED-IN-DOCS, UHC-specific).
- Where PLB codes lack detail, use the EOB/provider remittance advice — same URL (VERIFIED-IN-DOCS).
- CAS group codes CO (contractual obligation), PR (patient responsibility), OA (other adjustment), PI (payer initiated reduction), CR (correction/reversal) and the CAS segment layout (group code, up to six reason/amount/quantity triplets) — general X12 knowledge, UNVERIFIED in a fetched source this session (verify against X12 835 TR3 / WPC claim adjustment group code list).
- CMS: HIPAA requires all health plans incl. Medicare to use CARC and RARC instead of proprietary codes to explain payment adjustments — [CMS EFT/ERA operating rules](https://www.cms.gov/Regulations-and-Guidance/Administrative-Simplification/Operating-Rules/OperatingRulesEFTandRemittanceAdvice) (VERIFIED-IN-DOCS).

### Suggested implementation (UNVERIFIED design, derived from X12 conventions)
- Per service line: `paid = SVC03`; `PR_sum = sum(CAS amounts where group=PR)` split by CARC (1 deductible, 2 coinsurance, 3 copay, others); `CO_sum`, `OA_sum`, `PI_sum` similarly. Check line balance: `SVC02 (charge) = SVC03 (paid) + sum(all CAS)` (use signed amounts; CAS can be negative). If a claim has CAS at claim level (loop 2100) and no line CAS, post at claim level.
- Allowed (expected by contract) = `charge - CO contractual` where CO CARC 45 is the usual contractual write-off; equivalently `paid + PR_sum` plus any non-contractual OA/CO amounts that the payer states are part of allowed. Keep a configurable CARC-to-bucket map (contractual write-off, denial, bundling, timely filing, sequestration, etc.) rather than assuming every CO is a write-off.
- Do not auto-bill PR to patient when the 835 also shows OA23 or CO denials; follow payer EOB rules.
- Pitfalls: (1) CO vs PR: only PR can be transferred to patient; CO denials (e.g. CO-50 not medically necessary) need appeal/denial work rather than write-off. (2) OA/PI semantics are payer-specific; OA-23 means prior payer adjudicated (crossover/COB). (3) Reversals/takebacks: post negative then re-post corrected claim; never overwrite the original. (4) PLB offsets are not claim-specific (FB, WO, 72, CS) and must go to a provider-level ledger. (5) IR and J1 PLBs mean claim posts but money isn't received, so bank amount < sum of claim paid. (6) Crossover to secondary: Medicare 835 can show CAS PR amounts plus MA/Crossover indicators (CLP02=1/2/3 primary/secondary/tertiary; CLP02 values 1-3 and 19-21 for "processed as"; 22 reversal, 23 not our claim), and secondary payer billing creates a new claim from PR amounts — CLP02 values are UNVERIFIED beyond status 22 (RFI above). (7) Sequestration/withholdings reported through CAS CO 253 or similar — UNVERIFIED.

### Inferences
- Because we cannot yet see whether Extend JSON includes CAS group codes per line, the posting engine should accept a canonical internal model (claim -> lines -> adjustments {group, carc, amount, quantity} + RARCs + PLB list) and have an adapter per source. This lets us swap between Extend JSON and parsed raw 835.

### Gaps
- No Extend source confirming how group codes, reasons, RARCs and PLB are returned.
- No authoritative fetched source for CAS segment semantics or CARC bucket mappings; the WPC page fetch failed (client error).
- CORE Code Combinations (CARC/RARC/group code) rules not fetched.

---

## Q3. Matching bank deposits to remittance (TRN02 / check number, amount); suspense queue; enrollment; ERA vs EFT mismatch

### Takeaway
Match on the X12 reassociation trace number (835 TRN02, which must be carried in the CCD+ addenda), with amount (BPR02) and effective date (BPR16) as the minimum keys; the bank must be arranged to deliver those CCD+ elements. Extend/Availity provides the remittance side only; bank feeds, matching, suspense and enrollment follow-up must be built in-house.

### Cited Findings
- The ASC X12 EFT Reassociation Trace Number (TRN02), assigned by the payer, is the only trace number used to match EFT to ERA; it is distinct from the ACH trace number assigned by the ODFI; it sits in CCD+ addenda "Payment Related Information" field — [CAQH CORE EFT/ERA Reassociation Rule](https://www.caqh.org/hubfs/EFTERA_Reassociation_Rule.pdf) (VERIFIED-IN-DOCS).
- Minimum CCD+ data for reassociation: Effective Entry Date (maps to BPR16), amount (maps to BPR02), and Payment Related Information carrying the TRN segment; TRN01, TRN02 and TRN03 (payer originating company ID) required — same source (VERIFIED-IN-DOCS).
- The RDFI must provide the TRN data by opening of business on the second banking day, but only if the provider requests it — same source (VERIFIED-IN-DOCS). HIPAA does not require the bank to pass TRN data in its deposit notification, so the provider must arrange it with the bank — [CMS reassociation basics](https://www.cms.gov/files/document/eft-and-era-payment-remittance-reassociation-basics.pdf) (VERIFIED-IN-DOCS).
- Timing: plan may release the 835 no sooner than 3 business days before and no later than 3 business days after the CCD+ Effective Entry Date; payers must meet this 90% of the time per month; late/missing = four business days after receipt of either the EFT or the 835 — [CAQH CORE rule](https://www.caqh.org/hubfs/EFTERA_Reassociation_Rule.pdf) (VERIFIED-IN-DOCS).
- Payers must provide written Late/Missing EFT and ERA resolution procedures at enrollment; providers should enroll for both EFT and ERA with each plan (CORE 380 EFT enrollment, CORE 283 ERA enrollment) — [CMS reassociation basics](https://www.cms.gov/files/document/eft-and-era-payment-remittance-reassociation-basics.pdf); [CMS operating rules](https://www.cms.gov/Regulations-and-Guidance/Administrative-Simplification/Operating-Rules/OperatingRulesEFTandRemittanceAdvice) (VERIFIED-IN-DOCS). Enrollment needs the TIN and NPIs (CMS operating rules page).
- Availity enrollment for ERA (beta doc): Availity Essentials > More > Payer List > expand payer > if "REST API" shows Available, API is supported; if enrollment required, "Enroll here" in the Enrollment Required column; then Transaction Enrollment > Enroll a provider for Claim Payment/Advice (835) — [Remittance Data API (Beta)](https://developer.availity.com/blog/2025/5/21/remittance-api) (VERIFIED-IN-DOCS, beta). Extend bundle has a Transaction Enrollment folder (`POST /api/v1/transaction-enrollments`, `/upload-attachment`, `GET /api/v1/transaction-enrollment-status`) — FROM-BUNDLE; whether it supports the 835 transaction type is UNVERIFIED.
- CMS tip for mismatch: the doc does not describe steps for mismatched TRNs; use the plan's late/missing procedures — [CMS reassociation basics](https://www.cms.gov/files/document/eft-and-era-payment-remittance-reassociation-basics.pdf) (VERIFIED-IN-DOCS).
- Extend remittance requests accept `checkNumber` and `checkValue` filters (FROM-BUNDLE), so a bank line can drive a search by amount plus date window; whether `checkNumber` equals TRN02 for EFT payments is UNVERIFIED (bundle sample uses "EFT123456").

### Suggested matching algorithm (UNVERIFIED design)
1. Ingest bank lines (statement/CCD+ addenda via the bank's file or API; this is not provided by Availity). Extract amount, effective date, payer name/ID, and TRN02 if present in the addenda.
2. Match tiers: (a) exact TRN02 + amount; (b) payer + amount + date within +/-3 business days (per CORE timing); (c) one deposit to many ERAs (payer batches) or many deposits to one ERA — allow N:M with a tolerance sum; (d) else suspense.
3. Suspense queue states: `deposit_without_era` (age; escalate after 4 business days per CORE "late/missing"), `era_without_deposit`, `amount_mismatch` (diff explained by PLB/IR/J1/WO), `duplicate_trn`. Each has owner, aging, resolution note, link to payer contact.
4. ERA vs EFT mismatch causes (UNVERIFIED but standard): PLB offsets, withholdings, a payer paying by virtual card or check while the 835 says ACH, payer sending a single EFT for several TINs, bank truncating addenda so TRN is missing, payer reissue/void.
5. Payment method code in 835 (BPR01: ACH vs check vs NON payment) tells you whether to expect a deposit — UNVERIFIED in fetched sources; beta check node exposes `paymentMethodCd` (VERIFIED-IN-DOCS, beta).

### Inferences
- The bank-side feed (statement import, CCD+ addenda delivery) is the largest in-house build item and is outside Availity.
- If Extend only exposes JSON without a trace number, matching falls back to amount/date/payer; track the match confidence.

### Gaps
- Which Extend field holds TRN02 / trace number; whether JSON includes BPR16 effective date and TRN03.
- Payer-specific EFT/ERA enrollment requirements (each payer differs; Availity enrollment covers 835 delivery, but EFT bank enrollment is typically with each payer or a payment vendor) — UNVERIFIED for Availity.
- Whether Extend remittance supports virtual-card (VCC) payments.

---

## Q4. Authoritative CARC/RARC lists and how to store/refresh

### Takeaway
X12 is the official publisher of the code lists; CARC is maintained under the X12 external code list process and RARC by CMS; WPC distributes them. Lists change several times a year, so store them as versioned reference tables with start/stop dates and refresh on a schedule.

### Cited Findings
- X12 code-lists page shows Claim Adjustment Reason Codes (ECL 139) and Remittance Advice Remark Codes (ECL 411), both with "Last Modified" 10/30/2026; RARC maintained by CMS; WPC distributes external lists "on behalf of the maintainer"; all X12 work products are copyrighted; use must follow X12 IP policy — [X12 Code Lists](https://x12.org/codes) (VERIFIED-IN-DOCS). Whether licensing allows embedding the lists in a commercial product was not stated: check before redistribution.
- CMS: X12 maintains these code sets, and change requests are reviewed three times a year — [CMS EFT/ERA operating rules](https://www.cms.gov/Regulations-and-Guidance/Administrative-Simplification/Operating-Rules/OperatingRulesEFTandRemittanceAdvice) (VERIFIED-IN-DOCS).
- WPC claim adjustment reason code page (`wpc-edi.com/reference/codelists/healthcare/claim-adjustment-reason-codes/`) failed to fetch; not verified. WPC is the commonly used download site (UNVERIFIED this session).
- Search result for X12 CARC list page exists: [X12 claim adjustment reason codes](https://x12.org/codes/claim-adjustment-reason-codes) (listed in search, not read).

### Suggested storage (UNVERIFIED design)
- Tables: `carc(code, description, start_date, stop_date, last_modified, source_version)`, `rarc(code, description, start_date, stop_date, last_modified, source_version)`, `adj_group(code)`; `carc_bucket_map(tenant_id, carc, group_code, bucket, auto_action)` (our own business rules, separate from the official text).
- Never delete old codes (stopped codes still appear on historical remits); keep `stop_date`. Refresh job: pull the lists after each of the three annual X12 publication cycles (monitor the Last Modified date on x12.org/codes), diff, alert new/changed codes, require review of the bucket map for new CARCs.
- Unknown-code policy: post the amount, flag `unmapped_carc`, queue for review.

### Gaps
- Exact refresh dates and the official download format/licence for each list (the fetched X12 page did not describe download method or fees).
- CARC/RARC/group code combination rules (CORE Code Combinations) not fetched.

---

## Q5. Provider split / EOM reports: what to build, what Availity does not provide

### Takeaway
Availity Extend remittance supplies payer payment data only. Provider split, revenue sharing, EOM roll-ups and unbilled alerts are not described in any Availity source I read, so they have to be built from our own encounter, provider, fee-split and ledger data joined to the remittance data. (Absence of a feature in Extend docs is UNVERIFIED, since build.availity.com was not readable.)

### Cited Findings
- The Extend remittance requests are keyed by payee TIN/NPI, payer, check and claim (FROM-BUNDLE); nothing in the bundle covers rendering provider splits, ledgers, bank data or EOM reports.
- Beta response fields include payee name/NPI/TIN, patient account number, claim control number, claim payment, charge, patient responsibility, status — [Remittance Data API (Beta)](https://developer.availity.com/blog/2025/5/21/remittance-api) (VERIFIED-IN-DOCS, beta). Rendering-provider NPI at claim/line level is not in the listed fields (UNVERIFIED for Extend), so the rendering provider must be resolved from our own claim via patient account number / claim control number.

### Suggested data model (UNVERIFIED, suggestions only)
- `remit_check(id, payer_id, check_no/trn02, payment_method, amount, check_date, tin, npi, source, raw_payload_hash)`
- `remit_claim(id, check_id, our_claim_id, payer_claim_control_no, patient_control_no, status_code, charge, paid, pr_total, reversal_of_id)`
- `remit_line(id, claim_id, our_line_id, proc_code, mods, charge, allowed, paid, units)`
- `remit_adjustment(id, claim_id, line_id, group_code, carc, amount, qty)`, `remit_remark(rarc)`, `remit_plb(check_id, code, ref_id, amount)`
- `bank_deposit(id, amount, eff_date, trn02, payer_hint, match_status)`, `deposit_match(deposit_id, check_id, amount_applied, confidence)`, `suspense_item(...)`
- `provider_split_rule(provider_id, location_id, payer_id, cpt_group, basis[paid|allowed|collected], pct, effective_from/to)`, `ledger_entry(type[payment|writeoff|patient_resp|plb|reversal], provider_id, amount, period)`
- EOM report: per rendering provider and period, sum paid (net of reversals and takebacks), contractual write-offs (CO), patient responsibility (PR) billed vs collected, denials, PLB (provider-level allocated pro rata or to the practice), apply `provider_split_rule`, reconcile to bank deposits (total ERA paid + PLB = deposits) and list unreconciled suspense.
- Decide the basis for splits (cash collected vs allowed vs billed) and the period cut (check date vs posting date) up front; document how reversals in a later month adjust the earlier provider's balance.

### Not provided by Availity (confirmed absence = UNVERIFIED)
- Bank feeds, deposit data, CCD+ addenda; reconciliation/suspense; patient statement/collections; provider compensation splits; unbilled-encounter alerts; GL export.

### Gaps
- No Availity source describing reporting or analytics features on Extend; absence cannot be proven without the Extend docs.

---

## Summary of next verification steps
1. Obtain Extend access (Early Access Program, per [Availity Extend page](https://www.availity.com/availity-extend/)) and read build.availity.com remittance reference (retry once approved).
2. In sandbox, run the 7 bundle requests and save real responses; confirm: date format, response field names, `checkNumber` vs TRN02, raw 835 availability, PLB, rendering NPI, CARC/RARC and CAS group fields, pagination, error codes for the four error cases.
3. Confirm the partner-beta vs Extend difference (field names) before any code is written.
4. Fetch WPC/X12 code list download pages and CORE code-combination rules.
