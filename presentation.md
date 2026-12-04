# Availity Extend integration: what we need, what we found, what we must confirm

December 2026 · Replacing EZClaim with direct Availity APIs · Focus: surgical centers

---

## 1. Goal and scope

**Goal:** do everything EZClaim does today for eligibility, claim submission, responses and payments, by calling Availity directly, with every value on screen coming from an API response.

**Transactions in scope (surgical center):** 837P, 837I, 270, 276, 278, 275, TA1, 277, 835, 271.

---

## 2. What we need

| # | Need | In plain words |
|---|---|---|
| A | Eligibility from HCFA data | Use the values on the HCFA (CMS-1500) to check if the patient is covered for the date of service |
| B | Benefit report from APIs only | The benefit tab our team pulls today (see the Availity Essentials print) rebuilt from API data, nothing typed by hand |
| C | Send claims to Availity | Claims go to the Availity clearinghouse for processing |
| D | Get results back | Which claims were accepted, which rejected, which were paid |

---

## 2b. The flow we need

```mermaid
sequenceDiagram
    participant P as Our platform
    participant A as Availity
    participant I as Insurer
    P->>I: 1. Is the patient covered? Eligibility 270 / 271
    I-->>P: Coverage and benefits
    P->>A: 2. Check the claim for errors (claim edits, before sending)
    A-->>P: Edit results
    P->>I: 3. Submit the claim (837), via Availity
    A-->>P: Availity replies: received (received is not accepted or paid)
    P->>I: 4. Where is the claim? Claim status 276 / 277
    I-->>P: Status
    I-->>P: 5. Payment details come back: remittance 835 / ERA
```

Steps 1 and 4 go between our platform and the insurer; step 2 is checked with Availity before sending; step 3 returns only "received" from Availity, so acceptance and payment come from steps 4 and 5.

---

## 3. A. HCFA values we can use for the eligibility check

Form reference: [NUCC 1500 instruction manual](https://www.nucc.org/index.php/1500-claim-form-mainmenu-35/1500-instructions-mainmenu-42). Request: `POST /api/v1/coverages` ([Extend portal](https://build.availity.com), login needed).

| HCFA item | Meaning | Eligibility request field | Note |
|---|---|---|---|
| Carrier block | Payer name | `payerIdentifier` | Map name to Availity payer ID using `GET /payer-list`; never guess IDs |
| 1a | Insured's ID | `memberIdentifier` | Exactly as on the card, including letter prefix |
| 2 | Patient name | `patientLastName`, `patientFirstName` | |
| 3 | Patient birth date and sex | `patientBirthDate` (YYYY-MM-DD), `patientGender` | Sandbox samples use "Male" or "Female" |
| 5 | Patient address | `patientState` | State only |
| 6 | Patient relationship to insured | `subscriberRelationshipCode` | X12 codes: 18 self, 01 spouse, 19 child, G8 other |
| 24A | Date of service | `asOfDate` | |
| 24B | Place of service | `placeOfServiceCode` | Surgical centers: commonly 24 (ASC) |
| 24D | CPT/HCPCS | `procedureCodes[]` (optional) | For a procedure-specific check |
| 25 | Federal tax ID | `providerTaxIdentifier` | |
| 32a / 33a | Facility / billing NPI | `providerNpi` | Which one Availity expects is a question (Q3.2) |
| 33 | Billing provider name | `providerLastName` | |

**Not on the HCFA:** `serviceTypes` (our configuration; for example `30` general, `13` ambulatory surgery center facility), `providerType` (derived from claim type), `submitterIdentifier` (from the Availity account).

**Compare, don't send:** HCFA 11 (group number), 11c/11d (plan name, other plan) should be compared with the group number and secondary payer returned by the API, to catch HCFA mistakes.

**Decision after the response (response field names unverified):** active on the date of service? payer matches? secondary payer present? deductible remaining? in or out of network? authorization required? Then: proceed, hold, or send back to correct.

---

## 4. B. Benefit report built from APIs only

| Report section (Availity Essentials print) | API source | Status |
|---|---|---|
| Member status, DOB, gender, plan dates, relationship | Coverage result | Expected; field names unverified |
| Member ID, subscriber, group, plan, payer | Coverage result | Expected; unverified |
| Payer messages | Coverage result | Expected; unverified |
| Secondary payer (COB) | Coverage result | **Unknown**; ask (Q3.4) |
| Annual deductible, out-of-pocket (in and out of network, used, remaining) | Coverage result | Expected; unverified |
| Benefits by service type (coinsurance, copay, authorization) | Coverage result | Expected; one call may not return every service type (Q3.3) |
| Requesting provider block | Our own organization settings | Ours |
| Date of service, transaction ID, time | Our request, returned ID, our timestamp | Ours |
| Member ID Card button | `POST /member-card` (bundle) | Found |
| Check Claim Status button | `/claim-status/*` (bundle) | Found |
| Certificate of Coverage, Language Preference, Patient Attribution | none in bundle | **Not found** |
| Hand-written summary lines (for example "FAC-DED APPLIES, 10% CO INS") | Generated from the benefit data | Needs service type codes confirmed |

**What we do not need (proposal, please confirm with the team):** the three portal-only buttons, unless someone uses them daily.

Service type codes ([X12 list](https://stedi.com/edi/x12-004050/element/1365)): 30 general, 13 ASC facility, 98 professional office, CC/CD surgical professional/facility, 42 home health, AE physical medicine, 12 DME purchase, 7 anesthesia.

---

## 5. C. Sending claims to Availity

`POST /api/v1/claims` with `type: "PC"` (professional), JSON, then `GET /api/v1/claims` for the result (bundle). Docs: [Extend portal](https://build.availity.com).

| Claim field (bundle) | Where our data comes from |
|---|---|
| `patient` (name, birth date, sex, address, relationship) | HCFA 2, 3, 5, 6 |
| `subscriber` (member ID, group number) | HCFA 1a, 11 |
| `billingProvider` (name, NPI, tax ID, taxonomy, address, contact) | HCFA 33, 25; organization settings |
| `payer` (ID, filing indicator, responsibility sequence P/S/T) | Payer mapping; HCFA 1 |
| `claimInformation.controlNumber` | Our patient control number (HCFA 26); must be unique, because a repeat produced a duplicate result in the sandbox |
| `claimInformation` POS, frequency code, release/assignment flags | HCFA 24B, 22, 12, 13, 27, 31 |
| `diagnoses[]` | HCFA 21 |
| `serviceLines[]` (code, charge, units, dates, diagnosis pointers) | HCFA 24A to 24G |
| `customerIdentifier`, `payerIdentifier` | Availity account; payer mapping |

**Gaps in the sample:** no modifier field, no rendering or referring provider, no prior authorization number, no secondary-payer data, no institutional (837I) request. The `type` list also has FC (facility claim), which may be the institutional route. All unverified: ask (Q2.1, Q2.2).

---

## 6. D. What comes back: accepted, rejected, paid

| Transaction | Extend endpoint (bundle) | File or JSON | Enough for our use? |
|---|---|---|---|
| 837P send | `POST /claims`, `GET /claims` | JSON | Likely; modifiers and providers unconfirmed |
| 837I send | possibly `type: "FC"` (facility claim); no sample body in the bundle | unknown | **Unknown**; check in the sandbox |
| 270 / 271 | `POST /coverages`, `GET /coverages/{id}` | JSON | Likely; response fields unverified |
| 276 / 277 status | `/claim-status/detailSearch`, `summarySearch`, `searchBy276`, `valueAdds277` | JSON | Likely for status; rejection detail unverified |
| 278 prior auth | FHIR flow `/prior-auth/fhir/r4/` (CRD, DTR, PAS) | JSON (FHIR) | Different shape than X12 278; ask |
| 275 attachments | none; Availity lists attachments as coming later | n/a | **No** |
| TA1 / 999 / 277CA | none visible | n/a | **No visible acknowledgments**; ask |
| 835 payments | `/remittance/checks/search`, `checks/details`, `claims/search`, `claims/details` | JSON | Unknown: adjustments (CAS), reason codes, provider-level adjustments, trace number unverified |

Reading of the request: "day 1" was taken as TA1.

---

## 7. Files versus APIs: is the response enough compared with EZClaim?

Today EZClaim pulls files over SFTP (acknowledgments, 277CA, 835, reports). Extend returns no files in what we found, only JSON.

| EZClaim today | Extend | Risk |
|---|---|---|
| Batch acknowledgment files (TA1, 999) | Not visible | We cannot prove Availity received a batch intact |
| 277CA accepted/rejected report | Only through claim-status calls (bundle) | Rejection reasons may be thinner |
| 835 ERA file | JSON remittance search and detail | Missing fields would block posting |
| Human-readable batch reports | Not identifiable | Need to know what we lose |
| Built-in claim checks and batching | Not part of Extend | Moves to us |

Availity says Extend "complements" its existing portals and EDI channels ([release](https://www.webull.com/news/15933721085330432)). This suggests an EDI file channel may still exist for the files Extend lacks. **We must ask whether to use that channel alongside Extend** (Q6.1). Final answer on sufficiency needs real responses.

---

## 8. If we remove EZClaim: what we must run and maintain

| Area | What we own |
|---|---|
| Access | Availity account, API credentials per environment, token refresh, secret storage |
| Payers | Payer mapping table, `payer-list` cache, per-payer enrollment for 835/ERA ([form](https://essentials.availity.com/availity/documents/multipayer_era_835_enrollment.pdf)) |
| Claims | One internal claim model, unique control numbers, retry-safe submission, duplicate protection |
| Responses | Polling for status, a worklist for rejected and "no response" claims, tables for reason codes ([X12 code lists](https://x12.org/codes)) kept current |
| Payments | Remittance intake, posting, balance logic, takebacks and reversals |
| Reconciliation | Bank deposit to remittance matching ([CAQH CORE reassociation rule](https://www.caqh.org/hubfs/EFTERA_Reassociation_Rule.pdf)), suspense queue, month-end reports |
| Eligibility | Report generation, claim-hold rules, refresh when the date of service changes |
| Operations | Monitoring, rate-limit handling, audit log, patient-data security, test suite against the sandbox, tracking Availity changes (Extend is early access) |
| Lost with EZClaim | Its built-in claim checks; decide who owns them |

---

## 9. APIs we plan to use, and where each value comes from

Docs for all Extend endpoints: [build.availity.com](https://build.availity.com) (login). Overview: [Availity Extend](https://www.availity.com/availity-extend/), [API marketplace](https://www.availity.com/api-marketplace). Field meanings: [`docs/field-dictionary.md`](docs/field-dictionary.md).

| API | We send | Data comes from | We receive (use) |
|---|---|---|---|
| `POST avlogin.availity.com/oauth/v1/token` | client ID, secret, scope | Availity account | Bearer token (cache) |
| `GET /payer-list` | `payerIdentifier` | Payer mapping | Whether payer supports the transaction |
| `POST /coverages` then `GET /coverages/{id}` | see section 3 | HCFA, patient record, organization settings | Eligibility and benefits (report, hold rules) |
| `POST /member-card` | member and plan data | Prior coverage result | ID card |
| `POST /claims`, `GET /claims` | see section 5 | HCFA, claim record | Receipt, claim ID, submission result |
| `/claim-status/detailSearch` | payer claim number, NPI, TIN | Claim record, earlier status result | Status detail, rejection text |
| `/claim-status/summarySearch` | member ID, dates | Patient record | Claim list when no claim number |
| `/claim-status/searchBy276` | patient, provider, control number | Claim record | 276 result |
| `/claim-status/valueAdds277` | claim number, dates | Earlier 276 result | Enriched 277 |
| `/remittance/checks/search` and `checks/details` | dates, payer, NPI, TIN, `organizationIdentifier` | Organization settings, Availity | Payment (check/EFT) data |
| `/remittance/claims/search` and `claims/details` | claim and check numbers | Claim record, check result | Line payments, adjustment reasons |
| `/transaction-enrollments` | payer, provider, contact | Organization settings | Enrollment status |
| `/prior-auth/fhir/r4/...` | FHIR order and questionnaire data | Encounter record | Authorization decision |

Where to find account values in Availity Essentials: organizations under My Account > Organization(s); Customer ID under "Who controls my access?"; payer list under More > Payer List ([user guide](https://www.availity.com/wp-content/uploads/2024/06/Availity-Essentials-User-Guide.pdf), older). Where Extend shows client ID/secret and `customerIdentifier` is unverified (Q1.1).

Prior auth standards: [Da Vinci CRD](https://hl7.org/fhir/us/davinci-crd/), [DTR](https://hl7.org/fhir/us/davinci-dtr/), [PAS](https://hl7.org/fhir/us/davinci-pas/).

---

## 10. Mandatory fields: what Availity needs from us

**Evidence level.** The Extend sample bodies carry no "required" flags and no saved responses. So "mandatory" here means: **sent in every sample request for that endpoint (Bundle)**. Treat these as required until Availity confirms (Q1.3). Two sandbox error scenarios do show a field that is required: the remittance check search without `checkDateFrom`, and the claim edit check without `traceId` and `formatType`.

### Eligibility: `POST /api/v1/coverages` (all 16 sent in all 10 samples)

| Field | Our source | Notes |
|---|---|---|
| `payerIdentifier` | `GET /payer-list` | Never guess |
| `memberIdentifier` | HCFA 1a | As on the card |
| `patientFirstName`, `patientLastName` | HCFA 2 | |
| `patientBirthDate` | HCFA 3 | YYYY-MM-DD |
| `patientGender` | HCFA 3 | |
| `patientState` | HCFA 5 | |
| `subscriberRelationshipCode` | HCFA 6 | 18, 01, 19, G8 |
| `asOfDate` | HCFA 24A | Date of service |
| `placeOfServiceCode` | HCFA 24B | |
| `serviceTypes` | Our configuration | For example 30, 13 |
| `providerNpi`, `providerLastName` | HCFA 33a, 33 | An invalid NPI gave the "missing or invalid provider" sandbox case |
| `providerTaxIdentifier` | HCFA 25 | |
| `providerType` | Claim type | Professional or Institutional |
| `submitterIdentifier` | Availity account | |

Optional: `procedureCodes[]` (procedure-specific check). Not sent in any sample: group number, middle name, address, subscriber name when the patient is not the subscriber. **Open:** who supplies the subscriber's name and birth date when the patient is a dependent (Q1.4).

### Claim submission: `POST /api/v1/claims` (type `"PC"`)

| Group | Fields sent in both samples |
|---|---|
| Envelope | `type`, `customerIdentifier`, `payerIdentifier` |
| Payer | `identifier`, `claimFilingIndicatorCode`, `responsibilitySequenceCode` |
| Billing provider | `npi`, `lastName`, `taxIdentifier.ein`, `specialtyCode`, full address, `contactInformation` (name, phone, email, fax) |
| Subscriber | `memberIdentifier`, `groupNumber` |
| Patient | name, `birthDate`, `genderCode`, address, `subscriberRelationshipCode` |
| Claim | `controlNumber` (unique), `placeOfServiceCode`, `frequencyTypeCode`, `benefitsAssignmentCertification`, `informationReleaseCode`, `providerAcceptAssignmentCode`, `providerSignatureOnFile`, `diagnoses[].code` |
| Service lines | `procedureCode`, `amount`, `quantity`, `quantityTypeCode`, `fromDate`, `toDate`, `placeOfServiceCode`, `diagnosisCodePointer1` (and 2) |

Not in the samples, so unknown whether accepted: modifiers, rendering and referring providers, prior authorization number, secondary payer.

### Status, remittance and other calls

| Endpoint | Fields sent in every sample |
|---|---|
| `claim-status/detailSearch` | `payerIdentifier`, `providerNpi`, `providerTaxIdentifier`, `claimNumber`, `claimIndex`, `parentTransactionIdentifier`, `requestType` |
| `claim-status/summarySearch` | `payerIdentifier`, `providerNpi`, `providerTaxIdentifier`, `memberIdentifier`, `fromDate`, `toDate`, `requestType` |
| `claim-status/searchBy276` | payer, provider NPI, last name and tax ID, patient name, birth date, gender, member ID, `claimNumber`, `patientAccountNumber`, dates, `submitterIdentifier`, `submitterLastName` |
| `remittance/checks/search` | `payerIdentifier`, `organizationIdentifier`, `npi`, `taxIdentifier`, `checkValue`, `checkDateTo`, plus **`checkDateFrom` (required, error case)** |
| `remittance/claims/search` | payer, organization, NPI, tax ID, check date range, service date range, `totalChargeValue`, `totalPaidValue` |
| `payment-accuracy/x12/edits` | `payload`, `payerIdentifier`, `customerIdentifier`, `lineOfBusiness`, plus **`traceId` and `formatType` (required, error case)** |

### Always required for any call

- **Token:** `client_id` and `client_secret` from the Availity application, scope `auth_extend_m2m`, refreshed before expiry.
- **Provider identity:** NPI and tax ID of the billing provider, kept in organization settings, one record per surgical center.
- **Availity identifiers:** `customerIdentifier`, `organizationIdentifier`, `submitterIdentifier`. Where to find them is question Q1.1.
- **Payer IDs:** from the payer list, plus any per-payer enrollment (transaction enrollment) before production claims or remittance.

### Validate before sending

Block the call and send the case back to a person when any field above is empty, the NPI is not 10 digits, the date is not a valid date, or the control number was already used. This avoids spending calls on requests the sandbox would reject.

---

## 11. Demo account and test plan

**What the sandbox gives us (bundle):** canned answers keyed by fixed test values, not real payer behavior.

| Scenario | Payer | Member | Use |
|---|---|---|---|
| Active coverage | `EGCH01` | `MBR1001` | Happy path |
| Terminated coverage | `BPHP01` | `MBR1002` | Hold rule |
| Procedure-specific | `SCB001` | `MBR1006` | CPT-level check |
| High deductible estimate | `HVH001` | `MBR1004` | Patient cost |
| Member not found | `NSBP01` | `NOTFOUND-1001` | Correction path |

**What we need but may not have:** a demo account with realistic test patients: surgical-center claims, a dependent spouse with a secondary payer, rejected and paid claims, remittance with adjustments. Do not load real patient data into any sandbox unless Availity confirms it is allowed.

**Test run:**
1. Get Extend access and sandbox credentials.
2. Run every request in the Postman collection and save each response.
3. Write response mappers from the saved responses.
4. Build the same requests from our own test HCFAs.
5. Compare our eligibility report with an Availity Essentials print of the same patient.

**How we manage each response:**

| Response | Our action |
|---|---|
| Coverage active on date of service | Continue; show benefits |
| Inactive or not found | Hold the claim; ask for corrected insurance data |
| Secondary payer present | Set coordination of benefits order |
| Claim received | Status "submitted"; store control number and claim ID |
| Duplicate | Do not resubmit; link to the original |
| Rejected | Worklist with reason; correct and resend |
| No response within our time limit | Worklist for follow-up |
| Paid | Post payment; balance the claim |

---

## 12. Questions for the Availity team

**1. Account and access**
- [ ] **1.1** Where in Extend and Availity Essentials do we find the client ID and secret, `customerIdentifier`, `submitterIdentifier` and `organizationIdentifier`? Are they the same as the Essentials Customer ID and organization ID?
- [ ] **1.2** What are the production base URL, token lifetime, rate limits and polling guidance?
- [ ] **1.3** Which request fields are mandatory per endpoint (`/coverages`, `/claims`, claim status, remittance), and is there a schema or OpenAPI file we can download?
- [ ] **1.4** For a dependent patient, which subscriber fields (name, birth date, member ID) must we send to `/coverages`, and does each payer need different ones?

**2. Claims**
- [ ] **2.1** Does `POST /claims` accept modifiers, rendering and referring providers, prior authorization numbers and secondary-payer data?
- [ ] **2.2** How do we resubmit, replace or void a claim?
- [ ] **2.3** We want to use the claim validation call (`POST /payment-accuracy/x12/edits`), but we do not understand its request, so please explain it simply, field by field. We send a `payload` that looks like raw X12 (`ISA*00*...`). How do we produce that payload: do we build the 837 file ourselves, or does Availity create it from our claim JSON? What exactly goes in `payload`? What are `traceIdentifier` and `customerIdentifier`, and where do we get them? What is `payerIdentifier`, and what are the valid `lineOfBusiness` values? Which fields are mandatory (the sandbox complained when `traceId` and `formatType` were missing)? What does the response return, and how do we use it before sending a claim? A worked example would help.

**3. Eligibility**
- [ ] **3.1** Which fields are required versus optional in `POST /coverages`, and what do responses look like?
- [ ] **3.2** Which NPI should we send for a surgical center: facility or billing?
- [ ] **3.3** Can one request ask for several service types? Which does each payer return?
- [ ] **3.4** Is the secondary payer (coordination of benefits) returned in the same response?

**4. Responses**
- [ ] **4.1** How do TA1, 999 and 277CA outcomes reach us (response, polling, file, event)? Is there a "no response" status?

**5. Payments**
- [ ] **5.1** We are expecting the 835 response as JSON. Do we get everything EZClaim gives us today: the raw 835 file, trace number (TRN02), payment date, provider-level adjustments (PLB), adjustment group codes, reason codes and remark codes, rendering NPI? And how can we use this JSON in our system for bundle (batch) payment processing, one check paying many claims?
- [ ] **5.2** In the remittance search result, which value do we pass as the claim number to the remittance claim-details call? Is it the payer claim number, our patient control number, or another ID, and how do we link a payment back to the claim we submitted?

**6. Better way and gaps**
- [ ] **6.1** Should we use an Availity EDI channel (files) alongside Extend for acknowledgments and 835, as EZClaim does today?
- [ ] **6.2** When will 275 attachments arrive, and how do we send attachments until then?
- [ ] **6.3** What are EPR and DPR reports in this context?

**7. Demo and testing**
- [ ] **7.1** Can we get a demo account with realistic test patients and saved responses for every endpoint?
- [ ] **7.2** Is any sandbox allowed to hold real patient data?
- [ ] **7.3** Can we get the Extend API specification?

**8. Support and coordination**
- [ ] **8.1** When new doubts come up during development, who do we contact: a named technical contact or account manager, a support portal, or a shared channel? How do we raise a ticket?
- [ ] **8.2** What response time should we expect for development and integration questions, and is there a different, faster path for production issues such as rejected claims or an outage?
- [ ] **8.3** Is there a developer community, status page or change notice (for example for Early Access changes to Extend) that we should follow?

---

## 13. Questions for our own team and other parties (not Availity)

**A. Our product and business team**
- [ ] **A.1** Which payers, claim types (professional, institutional) and monthly volumes do the surgical centers use today? This decides which Availity calls we test first.
- [ ] **A.2** Which EZClaim files and reports do we use today (acknowledgments, 835, reports), and who uses each one? Anything nobody uses can be dropped.
- [ ] **A.3** Which benefit report sections must be on screen, and which portal-only buttons (Certificate of Coverage, Language Preference, Patient Attribution) can be dropped?
- [ ] **A.4** Who owns the Availity account and Essentials administration, and who can approve payer enrollments and ERA enrollment?

**B. Compliance and data**
- [ ] **B.1** Are we allowed to put any real patient data in a sandbox, and do we need a BAA with Availity before production?
- [ ] **B.2** Where must tokens, client secrets and raw 835 data be stored, and how long must we keep them?

**C. EZClaim and TriZetto (during the move)**
- [ ] **C.1** Can EZClaim keep running in parallel while we test, and what is the cut-over plan per surgical center?
- [ ] **C.2** Which payer-specific rules or mappings live inside EZClaim or TriZetto today that we must copy (payer IDs, service types, hold rules)?

**D. Payers and surgical centers**
- [ ] **D.1** Which payers need individual enrollment (ERA, claims) before they will send us data through Availity?
- [ ] **D.2** For each surgical center, who supplies the NPI, tax ID and contact details we send, and who confirms they are correct?
