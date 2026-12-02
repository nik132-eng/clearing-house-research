# Eligibility check and report with Availity (TriZetto/EZClaim replacement)

The screenshot report is the Availity Essentials portal's print of a **271 eligibility response**. The Coverages API returns the same data as JSON, so the billing system can run the check itself and render its own report.

## Call flow

1. **Token**: `POST https://avlogin.availity.com/oauth/v1/token` (client credentials). Cache until near expiry.
2. **Payer check**: `GET /api/v1/payer-list?payerIdentifier=<id>`. Confirm eligibility support. Cache.
3. **Submit**: `POST /api/v1/coverages` with the fields in `field-dictionary.md`. Response contains an `identifier`.
4. **Fetch**: `GET /api/v1/coverages/{identifier}`. Poll until complete. Store raw JSON.
5. **Optional**:
   - `POST /api/v1/member-card` for the ID card button
   - `POST /api/v1/care-reminders`
   - `POST /api/v1/patient-cost-estimates/professionals` with `coverageIdentifier`

Base URL in the sandbox: `https://build.api.availity.com/sandbox`.

## Report sections and their data source

Response field paths are **not yet confirmed** (the bundle has no saved responses). The right column is the X12 271 meaning to look for.

| Report section | Source |
|---|---|
| Header: name, DOB, gender, relationship, member status, plan effective dates | Subscriber/patient and plan status in the coverage result |
| Date of Service, Transaction ID, Transaction Time, Customer ID | `asOfDate` sent; returned `identifier`; our timestamp; Availity customer ID from config |
| Member ID, Subscriber, Contract/Case, Group number and name, Plan number | Plan and subscriber identification |
| Payer | Payer name from payer-list / result |
| Messages | Free-text payer messages (271 MSG) |
| Other or Additional Payer (secondary payer, member ID, COB dates) | Other-payer / COB benefit entry |
| Requesting provider (name, category, NPI) | Our own provider config |
| Plan Maximums and Deductibles: annual deductible, used, remaining, % bar | Deductible benefit entries, family/individual, calendar-year and remaining amounts |
| Out-of-pocket in network and out of network | Out-of-pocket benefit entries split by network indicator |
| Benefit Information per service type: coinsurance, copay, deductible flag, limitations, authorization | Per-service-type benefit entries; authorization yes/no/unknown flag |
| Benefit Disclaimer | Static text |

### Automating the purple summary lines

Your team writes lines like "FAC-DED APPLIES, 10% CO INS OF ALLOWED AMOUNT, NO COPAY" by hand. Generate them from the per-service-type benefits: for each of facility, professional, home health, PT, DME, anesthesia, output `<TYPE>-DED APPLIES|MET, <n>% CO INS, <copay or NO COPAY>`. This needs the service type codes confirmed (open item 2).

## Claim hold rules (on the normalized result)

- Coverage inactive or terminated on DOS: **hold**
- Member not found / payer error: **hold**, ask front desk to recheck ID, DOB, name
- Secondary payer present (COB, e.g. Medicare A): **flag**, billing order check
- Out-of-network indicator for the provider: **flag**
- Deductible remaining above zero: **info**, patient responsibility likely
- Authorization required or unknown for the service type: **flag**

Implemented in `nestjs-availity/src/availity/hold-rules.ts`.

## Where to run it

- At booking (early warning)
- At claim creation (auto-attach the 271 and refresh it)
- On DOS change, or when the stored result is older than your policy (for example 24 hours)

Always persist: request body, raw response, identifier, timestamp, who triggered it.

## Scope: Availity Extend only

Everything here follows the Extend sandbox bundle (`https://build.api.availity.com/sandbox`, paths under `/api/v1/`, token from `avlogin.availity.com` with scope `auth_extend_m2m`). Availity's older partner-portal APIs (`/availity/v1/...`) are a different product and are not used. Do not copy request or response shapes, status codes, limits or helper APIs from the partner docs into this project.

## Open items: closed and still open

### Closed

- **Service type codes.** These are plain X12 codes, independent of the portal. `30` Health Benefit Plan Coverage, `13` Ambulatory Service Center Facility, `7` Anesthesia, `12` DME Purchase, `42` Home Health Care, `98` Professional (Physician) Visit - Office, `AE` Physical Medicine, `CC` Surgical Benefits - Professional, `CD` Surgical Benefits - Facility (physical therapy is also commonly sent as `PT`). See `field-dictionary.md`.

### Still open (needs your Extend account or real sandbox responses)

1. **Real response field paths** for `GET /api/v1/coverages/{identifier}`. The mapper is blocked on one saved response per scenario.
2. **Identifier location** in the `POST /api/v1/coverages` response, and the **"still processing" signal** when polling. The service has marked, unverified fallbacks.
3. **Several service types in one inquiry**, and which ones each payer returns. Test with Anthem.
4. **Production token scope, `submitterIdentifier`, rate limits and token lifetime** for Extend. Ask Availity through your Extend onboarding.
5. **Per-payer required fields** (for example what a dependent needs). Find out whether Extend offers a configuration or validation endpoint; none is in the bundle, so until then rely on the sandbox error responses.
6. **Medicare A secondary payer** appearing in the same call as the Anthem response. Check on a real patient.
7. **Customer ID on the report header.** Unknown whether the Extend response returns it; otherwise keep it in config.
