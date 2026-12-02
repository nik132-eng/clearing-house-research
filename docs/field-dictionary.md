# Availity request field dictionary

Fields below come from the sandbox bundle's request bodies. "Source in the billing system" says where your system should read the value. Items marked **(verify)** are not confirmed by the bundle and must be checked with Availity docs or a sandbox call.

## 1. Token: `POST https://avlogin.availity.com/oauth/v1/token`

Content-Type `application/x-www-form-urlencoded`.

| Field | Meaning | Source |
|---|---|---|
| `grant_type` | Always `client_credentials` (machine-to-machine login) | constant |
| `client_id` | Your Availity API application ID | Availity developer portal, after the app is created |
| `client_secret` | Secret for that application | Same place; store in env/secret manager, never in git |
| `scope` | Permission set. Sandbox bundle uses `auth_extend_m2m` | Availity docs for your plan **(verify production value)** |

Response: a bearer access token with an expiry. Send it as `Authorization: Bearer <token>` and cache it until shortly before it expires.

## 2. Payer check: `GET /api/v1/payer-list?payerIdentifier=<id>`

| Field | Meaning | Source |
|---|---|---|
| `payerIdentifier` | Availity's ID for the insurance company (sandbox examples: `EGCH01`, `BPHP01`, `SCB001`, `NSBP01`, `HVH001`) | Availity payer list / the payer-list API itself; some cards print a payer ID; do not guess it from the payer name |

Use it to confirm the payer supports eligibility before sending an inquiry. Cache per payer.

## 3. Eligibility inquiry: `POST /api/v1/coverages`

This is the 270 request. The result is the 271.

### Who is asking (the provider)

| Field | Meaning | Format | Source in the billing system |
|---|---|---|---|
| `providerNpi` | National Provider Identifier of the provider or organization the check is run for. The payer uses it to decide in/out of network. | 10 digits | Provider/organization record. In your screenshot: requesting provider NPI. Look up in NPPES if missing. |
| `providerTaxIdentifier` | Tax ID (EIN/TIN) of the billing organization | 9 digits, no dash | Organization settings / W-9 |
| `providerLastName` | Provider last name, or organization name for a group | text | Provider record |
| `providerType` | Kind of provider: sample uses `Professional` (versus facility) | enum **(verify allowed values)** | Derived from claim type: HCFA/CMS-1500 means Professional, UB-04 means facility |
| `submitterIdentifier` | ID of the entity submitting the transaction | text | Given by Availity at onboarding **(still open: ask your Availity contact)** |
| `placeOfServiceCode` | Where the service is done (CMS POS code): 11 office, 21 inpatient hospital, 22 outpatient hospital, 24 ambulatory surgical center | 2 digits | Booking sheet / encounter. For surgery bookings this is often 22 or 24. |

### Who is covered (the patient)

| Field | Meaning | Format | Source in the billing system |
|---|---|---|---|
| `payerIdentifier` | Which insurer to ask | Availity payer ID | Patient's insurance record mapped to a payer ID (keep a payer mapping table) |
| `memberIdentifier` | ID printed on the insurance card, including any letter prefix | text, exact | Insurance card / patient insurance form. Never strip the prefix. |
| `patientFirstName`, `patientLastName` | Patient name as on the card | text | Patient record |
| `patientBirthDate` | Patient date of birth | `YYYY-MM-DD` | Patient record |
| `patientGender` | Sample values `Male` / `Female` | text | Patient record |
| `patientState` | Patient's state of residence, 2 letters. Helps payer routing | `FL` | Patient address |
| `subscriberRelationshipCode` | How the patient relates to the policy holder, as an X12 code: `18` self, `01` spouse, `19` child, `G8` other | code | Insurance form. In your screenshot the patient is "Spouse". **(verify)** which name/DOB/ID the payer expects when it is not `18`; the bundle only tests `18`. |

### What we ask about

| Field | Meaning | Format | Source |
|---|---|---|---|
| `asOfDate` | The date the coverage is checked for, which is the date of service (report header "Date of Service") | `YYYY-MM-DD` | Encounter DOS. Rerun if the DOS changes. |
| `serviceTypes[]` | Which benefit categories to return, as X12 service type codes. `30` = general health benefit plan coverage. Your screenshot's "Ambulatory Service Center Facility - 13" is code `13`. See the verified code table below. | array of codes | A configurable list per claim type. Whether one call can request several is still open (payer dependent). |
| `procedureCodes[]` | Optional CPT/HCPCS codes for a procedure-specific check (bundle example: `99213`) | array | Encounter service lines |

## 4. Fetch result: `GET /api/v1/coverages/{identifier}`

`identifier` is the ID returned by the POST. It is the "Transaction ID" on the report. Poll until the result is complete **(verify the pending status/HTTP code)**. Store the raw JSON.

## 5. Member ID card: `POST /api/v1/member-card`, `GET /api/v1/member-card/{key}`

Sandbox body uses: `payerIdentifier`, `memberIdentifier`, `firstName`, `lastName`, `dateOfBirth`, `asOfDate`, `effectiveDate`, `stateCode`, `groupNumber`, `providerNPI`, plus optional payer routing fields (`planIdentifier`, `planNumber`, `policyNumber`, `payerResponseIdentifier`, `routingCode`, `thirdPartySystemIdentifier`, `planType`, `subscriberRelationship`, `insuranceTypeCode`, `controlNumber`). Several of these are values returned by the coverage result, so feed them from the 271 rather than asking the user. **(verify which are mandatory)**.

## 6. Care reminders: `POST /api/v1/care-reminders`

`payerIdentifier`, `memberIdentifier`, `stateCode`, `lineOfBusiness` (sample `COMMERCIAL`), `asOfDate`, `firstName`, `lastName`, `providerNPI`. Optional, for the "Patient Attribution"/care-gap style add-ons.

## 7. Patient cost estimate: `POST /api/v1/patient-cost-estimates/professionals`

| Field | Meaning |
|---|---|
| `payerIdentifier` | Insurer |
| `coverageIdentifier` | The `identifier` from the coverage inquiry. This is what ties the estimate to the eligibility result. |
| `claimInformation.placeOfServiceCode` | POS code |
| `claimInformation.diagnoses[]` | ICD-10 `code` with `qualifierCode` (`ABK` principal, `ABF` additional) |
| `claimInformation.serviceLines[]` | `procedureCode`, `amount` (charge), `quantity`, `quantityTypeCode` (`UN` units), `fromDate`, `placeOfServiceCode`, `diagnosisCodePointer1` (points to the diagnosis list) |
| `billingProvider` | Name, `ein`, `npi`, address |
| `subscriber` | Name, `groupNumber`, `memberIdentifier` |
| `patient` | Name, `subscriberRelationship`/`Code`, gender, `birthDate`, address, phone |

## Sandbox test cases (from the bundle)

| Payer | Member | Scenario |
|---|---|---|
| `EGCH01` | `MBR1001` | Active coverage |
| `BPHP01` | `MBR1002` | Terminated member (inactive) |
| `SCB001` | `MBR1006` | Procedure-specific inquiry (`99213`) |
| `HVH001` | `MBR1004` | High-deductible cost estimate |
| `NSBP01` | `NOTFOUND-1001` | Member not found |

## Service type codes (verified against the X12 list)

| Code | Meaning | Matches your team's note |
|---|---|---|
| `30` | Health Benefit Plan Coverage | general |
| `13` | Ambulatory Service Center Facility | FAC |
| `98` | Professional (Physician) Visit - Office | PROF |
| `CC` | Surgical Benefits - Professional (Physician) | PROF (surgical) |
| `CD` | Surgical Benefits - Facility | FAC (surgical) |
| `42` | Home Health Care | HH |
| `AE` | Physical Medicine (`PT` is also commonly used) | PT |
| `12` | Durable Medical Equipment Purchase | DME |
| `7` | Anesthesia | ANES |

Per-payer required fields and valid values should be read at runtime from the Configurations API, not hardcoded.
