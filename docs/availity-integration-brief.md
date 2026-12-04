# Availity Extend integration: requirements, plan, findings and questions

Status: December 2026. Scope: Availity Extend only (sandbox `https://build.api.availity.com/sandbox`, paths under `/api/v1/`). Availity's older partner-portal APIs are out of scope.

**How to read the evidence.** *Bundle* means taken from the Availity Extend sandbox Postman collection, which contains request bodies only and no saved responses. *Verified* means stated on a public Availity or standards page. *Unverified* means inference or not found. The Extend developer docs (build.availity.com) require a login, so most endpoint detail is *bundle*.

## 1. Requirements

We are building a medical billing platform (NestJS backend) that replaces an EZClaim + TriZetto flow with Availity.

| Module | Requirement |
|---|---|
| Eligibility | Use the values on the HCFA to check whether the patient is covered for the date of service; attach and refresh the eligibility response (271) at claim creation; warn on out-of-network; supervising and ordering/referring NPIs |
| Submission and EDI responses | 837P generation; track patient control number vs payer claim control number; handle TA1, 999 and 277CA; parse CARC codes; poll for "no response" timeouts |
| Payment posting (835/ERA) | Fetch ERAs; Allowed = Paid + Patient Responsibility + Adjustments; map CARC and RARC to claim balances |
| Reconciliation and end of month | Match bank deposits to ERAs by EFT trace; suspense queue for deposits without an ERA; flag unbilled HCFAs; provider split reports |
| Current focus | Run an eligibility check from patient and booking data and build a printable eligibility report equivalent to the Availity Essentials portal print (member and plan details, secondary payer, deductibles and out-of-pocket, benefits by service type) from live API data only |

Transactions we need to send: 837P, 837I (facility), 270, 276, 278, 275. Transactions we need to receive: TA1, 277CA, 835, 271, and batch reports.

## 2. What we are planning

- **One canonical internal model** (claim, lines, coverage, remittance, adjustments) with an adapter per Availity endpoint, so schemas can change without touching business logic.
- **Deterministic code for all money and submissions.**
- **Mapping of modules to Extend endpoints:**

| Need | Planned Extend endpoint |
|---|---|
| 270/271 eligibility and the eligibility report | `GET /payer-list`, `POST /coverages`, `GET /coverages/{identifier}`; optionally `/member-card`, `/care-reminders`, `/patient-cost-estimates/professionals` |
| 837P submission | `POST /claims` (JSON, `type: "PC"`), `GET /claims` |
| 276/277 claim status | `/claim-status/detailSearch`, `summarySearch`, `searchBy276`, `valueAdds277` |
| 278 prior authorization | FHIR flow under `/prior-auth/fhir/r4/` (CRD, DTR, PAS) |
| 835/ERA | `/remittance/checks/search`, `checks/details`, `claims/search`, `claims/details` |
| Payer onboarding | `/transaction-enrollments`, `/transaction-enrollment-status` |

- **Eligibility report:** save the raw response, normalize it, apply claim-hold rules (inactive, member not found, secondary payer, out of network, authorization), then render HTML to PDF.
- **Build order:** (1) sandbox pass saving every response, (2) canonical model and NestJS client, (3) eligibility, (4) submission and status polling, (5) remittance and posting, (6) bank matching and reports.

A working skeleton exists in `nestjs-availity/` (token caching, coverage submit and poll, hold rules); the response mapper is waiting on real responses.

## 3. What we have found

**Covered by Extend (from the bundle):** eligibility, JSON professional claim submission, four claim-status calls, remittance search and detail, transaction enrollment, payer lookup, and a FHIR prior-authorization flow in place of the X12 278.

**Not found in Extend:**

| Item | Finding |
|---|---|
| 837I (institutional) | No institutional request, bill type or facility fields in the bundle |
| 275 attachments | Not available; Availity's announcement lists attachments as a later addition |
| TA1, 999, 277CA | No endpoint or delivery mechanism visible; no "no response" status |
| Raw 835 | No raw X12 endpoint seen; only JSON search and detail |
| Batch reports (EPR/DPR) | Could not identify what these are in Extend |
| Bank matching, suspense, provider splits | Not an Availity function; built in-house |

**Important open facts (unverified):**

1. Response field names for every endpoint, because the bundle has no saved responses.
2. Whether the claim JSON carries modifiers, rendering and referring providers, prior authorization and secondary-payer data. The sample shows none.
3. Whether remittance returns provider-level adjustments (PLB), the EFT trace number (TRN02), the payment effective date, CAS group codes and RARC. Without PLB a check cannot be balanced.
4. Where Extend shows the client ID and secret, `customerIdentifier`, `submitterIdentifier` and `organizationIdentifier`, and what `lineOfBusiness` values exist (only `COM1` appears).
5. Whether a software vendor may act for many provider organizations with one set of credentials.
6. Production base URL, rate limits, polling interval and whether transaction enrollment is needed for transactions other than 835.

**Sandbox notes:** results are canned by fixed test values (specific member IDs, claim numbers and payer IDs), and some sample data is inconsistent (the billing tax ID on claims differs from the one used in status calls), so a passing sandbox run does not prove production behavior.

## 4. Conclusion and questions for Availity

Extend looks like a JSON-first transport and lookup layer: it can cover eligibility, 837P submission, claim status, remittance retrieval and prior authorization, but not the whole lifecycle. We would like to confirm that we are using the right APIs, or whether there is a better way, before we freeze our design.

**Questions, in priority order**

1. **Claim content.** Does `POST /api/v1/claims` accept modifiers (59, 25, 24, 78, 79 and others), rendering and referring providers, prior authorization numbers and secondary-payer (COB) data? If not, what is the supported way to submit those?
2. **Institutional claims.** Is there an Extend endpoint for 837I (facility claims with bill type and revenue codes)? If not, is it planned, or should we use another Availity channel?
3. **Acknowledgments.** How do TA1, 999 and 277CA outcomes reach us through Extend (response, polling, file or event)? Is there a supported "no response" signal, or should we build our own polling?
4. **Remittance.** Does the remittance API return raw 835, TRN02, payment effective date, PLB, CAS group codes, CARC and RARC and rendering NPI? Is there a way to download the 835 file itself?
5. **Account and IDs.** Where in Extend and Availity Essentials do we find the client ID and secret, `customerIdentifier`, `submitterIdentifier` and `organizationIdentifier`? Are they the same values as the Essentials Customer ID and organization ID? What are the valid `lineOfBusiness` values?
6. **Multi-tenant use.** Can a billing platform serving several provider organizations use one set of credentials, or does each organization need its own?
7. **Attachments and reports.** When will 275 attachments be available, and what are the EPR and DPR batch reports?
8. **Production.** What are the production base URL, token lifetime, rate limits, polling guidance and the enrollment requirements for each transaction type?
9. **Better way.** For the gaps above, is there an Availity-supported alternative (for example batch EDI or another API product) that we should use alongside Extend?

**What would help us most:** access to the Extend API specification and a set of saved sandbox responses, so we can write the response mappers against real data.

A slide-style version with the HCFA field mapping, data sources, demo-account plan and the full question list is in [`presentation.md`](../presentation.md).
