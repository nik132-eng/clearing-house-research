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

## Open items to close in the sandbox

1. Capture one real `GET /coverages/{identifier}` response for each scenario (active, terminated, not found, procedure-specific) and write the mapper against it.
2. Confirm the service type code for each category (facility, professional, home health, PT, DME, anesthesia) and whether one call can request several.
3. Confirm the "still processing" behavior of the GET (HTTP code or status field) and a sensible poll interval and timeout.
4. Confirm which name, DOB and member ID the payer expects when the patient is a spouse or child (`subscriberRelationshipCode` other than `18`).
5. Confirm the production token scope and what `submitterIdentifier` should be.
6. Whether the Anthem payer ID and the Medicare A secondary payer are returned by the same call.
