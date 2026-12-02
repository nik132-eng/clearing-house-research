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

## Open items: closed and still open

### Closed (from Availity and X12 documentation)

- **Pending signal.** The initial `POST /coverages` response has `coverages[0]` with `id`, `customerId`, `status` ("In Progress") and `statusCode` ("0"). While `statusCode` is "0", poll `GET /coverages/{id}`; any other code is final, and error codes need the body examined. The service now uses `coverages[0].id` and `statusCode === "0"`. (Source: Availity developer portal docs; confirm the same shape in the Extend sandbox.)
- **Customer ID.** The response carries `customerId`, which matches the "Customer ID" in the report header, so it no longer needs to come from config.
- **Token lifetime and limits.** Access token is valid for five minutes. Every REST call counts toward transaction limits, including the token call and each poll; exceeding the limit returns HTTP 429. Cache the token and handle 429 with backoff.
- **Service type codes.** From the X12 service type list: `30` Health Benefit Plan Coverage, `13` Ambulatory Service Center Facility, `7` Anesthesia, `12` DME Purchase, `42` Home Health Care, `98` Professional (Physician) Visit - Office, `AE` Physical Medicine, `CC` Surgical Benefits - Professional, `CD` Surgical Benefits - Facility. Physical therapy is also commonly sent as `PT`. See the table in `field-dictionary.md`.
- **Per-payer required fields.** Do not hardcode them. Availity's Configurations API (`GET /availity/v1/configurations?payerId=<id>&type=270`) returns the validation rules for a payer, and the type parameter alone lists all payers supporting Coverages. Read it at runtime. This also answers which name, DOB and member ID a payer wants for dependents, per payer. (It is documented in the partner portal; it is not in your Extend bundle, so confirm availability on your plan.)

### Still open (cannot be closed without your Availity account or real responses)

1. **Real response field paths.** Needs one saved `GET /coverages/{id}` per scenario; the mapper is blocked on this.
2. **Whether one inquiry can request several service types** and which of them each payer returns. The X12 270 allows several, but payer support varies; test with Anthem.
3. **Production token scope and `submitterIdentifier`.** Assigned by Availity on subscription approval and onboarding; ask your Availity Trading Partner Manager.
4. **Whether the Medicare A secondary payer appears in the same call** as the Anthem response. Check on a real patient.
5. **Whether the Extend sandbox bundle and the partner-portal API share the same request/response shape.** The bundle's paths (`/api/v1/coverages`) differ from the partner docs (`/availity/v1/coverages`).
