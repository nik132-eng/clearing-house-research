# Availity Extend: eligibility (270/271), prior auth (278), attachments (275), transaction enrollment, and where to find every ID

Scope: Availity Extend only (sandbox base https://build.api.availity.com/sandbox, paths under /api/v1/). Current as of 2026-12-03.
Labels: VERIFIED-IN-DOCS (URL given), FROM-BUNDLE (Postman collection "Availity Extend Sandbox Bundle", /mnt/user-data/uploads/8696a91b-bundle.json, read with python3 -I; it has zero saved responses, so no response field names are known), UNVERIFIED.
Research limitation: the Extend developer portal docs (build.availity.com, Quickstart, API Specifications, API by Workflow) could not be fetched in this session (a direct fetch was blocked; web search returned no indexed Extend doc pages). Everything about Extend portal navigation, apps, client credentials and plans is therefore UNVERIFIED unless a public Availity page says it. Older partner-portal docs (developer.availity.com/partner, /availity/v1/..., /v2/service-reviews) are a different product and are cited only as contrast.

## 1. How 270/271, 278 and 275 map to Extend APIs; prior auth flow vs X12 278; is there a 275/attachments API

### Takeaway
Eligibility (270/271) maps to the JSON, asynchronous POST /api/v1/coverages then GET /api/v1/coverages/{identifier}. Prior auth in Extend is the Da Vinci FHIR flow (CRD, DTR, PAS) under /api/v1/prior-auth/fhir/r4/, not an X12 278 or /v2/service-reviews clone. No 275/attachments API exists in Extend at launch: Availity says attachments are expected to be added later. The only "upload-attachment" in the bundle is for enrollment paperwork, not claim or auth attachments.

### Cited Findings
- Extend launch workflows are: coverage/benefits/estimates, claims lifecycle (submission, validation, status), remittance and payments, healthcare interoperability, prior authorization. Attachments are not in the initial release; Availity expects to add "appeals, attachments, provider data management, and other enhanced transactions" over time — VERIFIED-IN-DOCS: https://www.availity.com/news/availity-extend-securely-opens-the-nations-largest-health-intelligence-network-to-builders-automation-and-ai-agents/ ; also https://www.healthcaredive.com/press-release/20261115-availity-extend-securely-opens-the-nations-largest-health-intelligence-net-1/
- Extend Early Access Program is "not full production parity" and is not unrestricted live data or GA SLAs; Early Access APIs named are coverage, cost estimation, claim status — VERIFIED-IN-DOCS: https://www.availity.com/availity-extend/
- Availability depends on capability, payer participation, approvals, contracts, implementation requirements and release status; contact your Availity representative or build.availity.com for current details — VERIFIED-IN-DOCS: https://www.availity.com/availity-extend/
- Eligibility endpoints: POST /api/v1/coverages (returns a coverage inquiry ID), GET /api/v1/coverages/{identifier} ("Retrieve the completed coverage inquiry result using the inquiry ID from the POST response") — FROM-BUNDLE.
- Related eligibility add-ons — FROM-BUNDLE: POST /api/v1/member-card (needs the "coverage transaction ID" obtained from the retrieved coverage result; returns a URI) then GET /api/v1/member-card/{key}; POST /api/v1/care-reminders; POST /api/v1/patient-cost-estimates/professionals then GET .../professionals/{identifier}. Estimate is "blocked" when coverage is inactive (bundle scenario).
- Prior auth endpoints, all under /api/v1/prior-auth/fhir/r4/ — FROM-BUNDLE: GET cds-services (CRD hook discovery, "one-time setup call"; lists hooks and required prefetch); POST cds-services/order-select; POST cds-services/order-sign; POST Questionnaire/$questionnaire-package (DTR); POST Claim/$submit (PAS submit); POST Claim/$inquire (PAS status).
- Da Vinci roles per CMS: CRD tells whether PA is needed and documentation; DTR conveys documentation requirements/questionnaires prefilled from EHR; PAS carries requests and decisions over FHIR incl. submit, status, update, cancel — VERIFIED-IN-DOCS: https://www.cms.gov/files/document/prior-authorization-api-workflow-cms-0057-f.pdf
- PAS relation to X12: PAS still meets the X12 278 requirement via an intermediary that converts FHIR to X12 278 and back; it cites 005010X217 (278 request/response), 005010X215 (278 inquiry), 006020X316 (275 additional info); only X217 is HIPAA-mandated — VERIFIED-IN-DOCS: https://hl7.org/fhir/us/davinci-pas/en/background.html
- PAS carries additional info as a QuestionnaireResponse Bundle inside the PAS request bundle, referenced from the Claim via Claim.supportingInformation; the page does not describe how that maps to 275 — VERIFIED-IN-DOCS: https://hl7.org/fhir/us/davinci-pas/en/background.html
- CMS-0057-F: from Jan 1, 2026 payers must decide expedited PA within 72 hours and standard within 7 days; Jan 1, 2027 required FHIR APIs (Prior Authorization, Payer-to-Payer, Provider Access, Patient Access). CMS uses enforcement discretion for X12 278, so a payer may be FHIR-only or FHIR-to-278 translated — VERIFIED-IN-DOCS (Availity blog summary): https://www.availity.com/blog/next-steps-for-compliance-interoperability-prior-auth-final/
- Availity says its PA API is "based on the Da Vinci implementation guides" — VERIFIED-IN-DOCS: same blog URL.
- Availity Essentials (provider portal) supports X12 278 authorization/referral and 275 additional claim information as EDI transactions — VERIFIED-IN-DOCS: https://essentials.availity.com/availity/help-open/oxy_ex-1/onb-essentials-provider-help/EDI/_topics/c_supported_hipaa_transactions_edi.html (this is Essentials/EDI, not Extend).
- Extend MCP plugin (OpenAI listing) lists capabilities: eligibility/benefits, claim validation and authorized submission, claim status, remittance lookup, patient cost estimates, care reminders, transaction enrollment, payer readiness, access troubleshooting; no prior auth or attachments listed there — VERIFIED-IN-DOCS: https://openai.com/business/plugins/availity-extend/
- No Extend equivalent of POST /v2/service-reviews or an Attachments (275) API appears in the bundle (full endpoint list reviewed) — FROM-BUNDLE. /v2/service-reviews and /availity/v1/... belong to the older partner portal, a different product.
- Claims-side note: bundle has POST /api/v1/payment-accuracy/x12/edits (validate X12 claim), POST /api/v1/claims, claim-status (detailSearch, summarySearch, searchBy276, valueAdds277), remittance checks/claims search+details; no 837 attachment/275 endpoint — FROM-BUNDLE.

#### Prior auth request bodies (FROM-BUNDLE) and fields
CRD order-select / order-sign (CDS Hooks JSON):
- hook ("order-select" | "order-sign"); hookInstance (caller-generated unique id, UUID or label).
- context.userId = "Practitioner/<id>" (ordering clinician); context.patientId = "Patient/<id>"; context.encounterId (order-select only in bundle); context.draftOrders = Bundle(type collection) containing ServiceRequest (status draft, intent order or plan, code.coding CPT system http://www.ama-assn.org/go/cpt e.g. 72148 MRI lumbar, 27447 knee arthroplasty, 99214 visit; subject; occurrenceDateTime; authoredOn; reasonCode ICD-10-CM system http://hl7.org/fhir/sid/icd-10-cm e.g. M54.51).
- prefetch.patient (name, gender, birthDate), prefetch.coverage (Bundle searchset with Coverage: status, subscriberId = member ID, beneficiary ref, payor ref "Organization/payer-avtest"), prefetch.encounter (class AMB).
- Described outcomes: order-sign returns a coverage card (e.g. "pa-needed: no-auth" for 99214) or "prior authorization required" plus a DTR launch link. Response field names NOT known (no saved responses) — UNVERIFIED.
DTR $questionnaire-package: FHIR Parameters with parameter "coverage" (valueReference Coverage/<id>), "order" (ServiceRequest resource), "context" (Bundle of Condition and Procedure resources, e.g. prior PT CPT 97110/97140, used to prefill answers).
PAS Claim/$submit: FHIR Bundle (type collection) with meta.profile profile-pas-request-bundle; meta.source = ".../sender-tin/<TIN>" (the sender's TIN is embedded in this URL; bundle sample 593715944); identifier.system ".../submitter-transaction-id", identifier.value = your UUID; entries: Claim (profile-claim, status active, type professional, use "preauthorization", patient, created, insurer ref, provider ref PractitionerRole, priority, diagnosis[ICD-10], insurance[sequence, focal true, coverage ref], item[sequence, productOrService CPT, servicedDate, quantity]), MessageHeader (eventCoding code PriorAuthSubmissionRequest; source name/endpoint), Patient (profile-beneficiary; identifier type MB with value = member ID), Coverage, Organization (insurer, e.g. "Availity Test Payer"). Outcome described in collection: A1 (Certified in total) with reference AUTH-APPROVED-2001; pended case returns A4 (Pended) with AUTH-PENDED-5001.
PAS Claim/$inquire: Bundle with profile-pas-inquiry-request-bundle; Claim with profile-claim-inquiry, use preauthorization, related[].claim.reference to the original Claim with relationship "prior", insurance[].preAuthRef = the auth reference returned earlier (AUTH-APPROVED-2001 / AUTH-PENDED-5001); MessageHeader code PriorAuthInquiryRequest. Pended-then-approved scenario: inquiry later returns A1.
Note: the bundle PAS entries contain no NPI; the provider is a PractitionerRole reference, and the sender TIN is in meta.source. Whether the sandbox requires NPI inside PractitionerRole/Organization is UNVERIFIED. Payer chosen by Organization/<payer> reference and insurer; how a real payer is selected (payer ID vs Organization id) is UNVERIFIED.

### Inferences
- Because Availity states attachments are a future addition and CMS-0057-F PAS carries supporting info inside the FHIR bundle, a developer today should plan: claim attachments (275/PWK) via Availity Essentials or the legacy partner/EDI channels, and PA clinical documentation via DTR QuestionnaireResponse in the PAS bundle.
- The /api/v1/prior-auth flow replaces the "one POST to service-reviews" mental model with three steps (CRD check, DTR questionnaire, PAS submit), then $inquire polling. Whether the intermediary emits X12 278 to a given payer is payer-dependent.

### Gaps
- No public Extend API reference text was retrievable; request/response schemas, error codes, and whether FHIR "update/cancel" PAS operations exist in Extend are UNVERIFIED.
- Final status/response field names for ClaimResponse in Extend: UNVERIFIED.

## 2. Transaction enrollment: what it does, which transactions/payers, is it required before production

### Takeaway
Extend exposes a transaction enrollment API (POST /api/v1/transaction-enrollments, upload-attachment, status). The bundle sample enrolls a provider with a payer for HIPAA transaction 835. Public Essentials-side documentation shows ERA (835) enrollment is per payer and takes 3 to 5 business days; whether eligibility (270) and claims (837) need it before Extend production use is UNVERIFIED.

### Cited Findings
- Endpoints — FROM-BUNDLE: POST /api/v1/transaction-enrollments ("Submit an enrollment request"); POST /api/v1/transaction-enrollments/upload-attachment ("Upload a signed payer enrollment document"); GET /api/v1/transaction-enrollment-status ("Retrieve enrollment status"); GET /api/v1/transaction-enrollments ("Retrieve the enrollment using the identifier from the previous step"). The bundle shows no query string or saved response, so the status/search parameter names are UNVERIFIED.
- Create body fields (FROM-BUNDLE; meanings are my reading of names, not documented):
  - accountIdentifier (number, e.g. 25918): Availity account/organization identifier of the requesting org. Same number reused for deliverToPartyIdentifier and registeringPartyIdentifier in the sample. Meaning UNVERIFIED; omitting it is the "missing required field" negative test (the bundle's validation scenario omits accountIdentifier, although its description says "required provider field omitted").
  - payer.identifier (payer ID, e.g. EGCH01, NSBP01) and payer.name.
  - provider.providerNpi, providerTaxIdentifier, providerName, providerType ("Institutional"), entityType ("non-person").
  - contact: name, street, city, state, zip, email, phone, fax (payer or provider contact).
  - preferredIdentifier and preferredIdentifierType ("npi").
  - remitRouteOverride (bool), isMedicareCrossover (bool), authorizedBy (name), paaEmail (email of the provider's Primary Access Administrator, by name; UNVERIFIED expansion), deliverToPartyIdentifier, registeringPartyIdentifier.
  - transactionTypeData[]: hipaaTransactionType ("835"), transactionTypeCode (27 in sample; code list UNVERIFIED), additionalIdentifier1 (sample "PAP-98233") with additionalIdentifier1AssigningAuthority ("Medicare"), duplicateEnrollmentOverride (false first; if a duplicate exists the call errors, resubmit with true to accept).
  - upload-attachment body: identifier (enrollment ID, blank in template), attachment (base64), attachmentName (e.g. voided-check.pdf), attachmentType ("PDF file").
- Only 835 appears in the bundle samples; whether 837, 270/271, 276/277, 278 enrollment are supported via this endpoint: UNVERIFIED. The Extend MCP listing includes "transaction enrollment" and "payer readiness" as capabilities — https://openai.com/business/plugins/availity-extend/
- Essentials-side precedent: ERA/835 enrollment creates a mailbox where payer ERA files are placed; Availity processes in 3 to 5 business days; form needs payer ID (from the Availity Health Plan Partner List), Availity Customer ID, TIN/EIN, NPI, aggregation preference (TIN or NPI, matching EFT preference); billing services need provider authorization — VERIFIED-IN-DOCS: https://essentials.availity.com/availity/documents/multipayer_era_835_enrollment.pdf (older PDF form; not the Extend API).
- Whether payers approve each enrollment individually: the Essentials PDF does not say; bundle's per-payer submission plus "signed payer enrollment document" upload suggests payer-specific forms — UNVERIFIED.
- Extend access "stays within existing contracts, permissions, and security controls" and availability depends on payer participation/approvals — https://www.availity.com/availity-extend/

### Inferences
- Treat enrollment as per (payer, provider NPI/TIN, transaction type). For ERA it is clearly required to receive payer remits; for eligibility, many payers need none beyond being an Availity customer, but Extend's rule is UNVERIFIED. Safest path: call payer-list (section 3) and read what the payer entry says about enrollment, then check with your Availity representative.

### Gaps
- Not found: Extend docs on required-before-production per transaction, status values, approval timing, supported payers list for enrollment, transactionTypeCode table.

## 3. Discovering which payers support which transactions; what payer IDs are

### Takeaway
Use GET /api/v1/payer-list?payerIdentifier=<ID> before sending a request: the bundle describes it as confirming whether a payer supports 270 via API/real-time. For FHIR exchange use GET /api/v1/payer-catalog/fhir/r4/PayerCatalog. In the portal, use Payer List (More > Payer List) and the Health Plan Partner List.

### Cited Findings
- payer-list usage — FROM-BUNDLE: "Confirm that the payer Evergreen Choice Health (EGCH01) supports 270 eligibility through API/real-time submission before sending a coverage inquiry"; same endpoint reused as "Claim-Status Supported Payers" (payerIdentifier=EGCH01) in the claims folder, so it is transaction-aware. Sample payer IDs: EGCH01 (Evergreen Choice Health), SCB001, NSBP01 (Northstar Benefit Plan); these are sandbox fictional IDs. Response field names UNVERIFIED. Whether the query supports omitting payerIdentifier to list all, or a transaction filter: UNVERIFIED (bundle only shows payerIdentifier).
- Payer catalog (FHIR) — FROM-BUNDLE: GET /api/v1/payer-catalog/fhir/r4/PayerCatalog ("Confirm the previous payer is available for payer-to-payer exchange"); this is the P2P/interoperability catalog, not an eligibility support list.
- Payer ID in Essentials: Payer List at "More > Payer List" in the Essentials menu bar, also on Availity.com under Resources — VERIFIED-IN-DOCS (user guide): https://www.availity.com/wp-content/uploads/2024/06/Availity-Essentials-User-Guide.pdf . The ERA form says payer IDs are found in the "Availity Health Plan Partner List" — https://essentials.availity.com/availity/documents/multipayer_era_835_enrollment.pdf
- Essentials Payer Spaces menu gives payer-specific news, policies and applications; list varies by payer/region — same user guide URL.
- X12 context: payer ID is the payer's identifier used in the 270 (NM1*PR) and routing; Availity's payer IDs are Availity-assigned routing IDs, not necessarily the payer's own EDI IDs — UNVERIFIED for Extend; do not guess, copy from payer-list.

### Inferences
- Do not hard-code payer IDs from other clearinghouses; Availity payer IDs can differ per payer and per transaction (e.g., separate claims vs eligibility IDs). Resolve each via payer-list and store the result.

### Gaps
- Full payer-list schema and filter parameters, and whether it flags enrollment requirements: UNVERIFIED.

## 4. Where to find each value (Extend portal vs Essentials portal)

### Takeaway
Only a few locations are documented publicly. Extend: build.availity.com (access via Early Access/representative). Essentials: My Account > Organization(s), More > Payer List, "Who controls my access?" for Customer ID. Everything else is UNVERIFIED and should be confirmed with your Availity representative or Essentials administrator.

### Cited Findings
- Extend portal: Availity Extend is accessed through build.availity.com ("front door": docs, testing, support; links to Quickstart Guide, API Specifications, API by Workflow). Sandbox plus MCP supported; no onboarding steps described publicly — VERIFIED-IN-DOCS: https://www.availity.com/news/availity-extend-securely-opens-the-nations-largest-health-intelligence-network-to-builders-automation-and-ai-agents/
- Extend token: POST https://avlogin.availity.com/oauth/v1/token, form-encoded grant_type=client_credentials, client_id, client_secret, scope=auth_extend_m2m; "Token expires after 15 minutes" — FROM-BUNDLE. (Older partner portal says tokens are valid 5 minutes — https://developer.availity.com/partner/gettingstarted — a different product.)
- Extend client ID/secret location: UNVERIFIED (not in public docs retrieved). Likely created in the build.availity.com developer portal after Early Access approval; exact menu unknown.
- For contrast only (older partner portal, a different product): create account, add organization (My Org/Users), My Apps, subscribe to an API product with a plan, Client Services approves; client ID/secret under My Apps > Approved Access > Client info; Demo plan auto-approved with canned data; Standard plan = production after contracting — VERIFIED-IN-DOCS: https://developer.availity.com/partner/gettingstarted ; and https://help.keragon.com/hc/en-us/articles/19126846502674-How-to-find-your-client-id-and-secret-in-Availity (Apps > create app; client ID labeled "Key"). Do not assume Extend uses the same screens.
- Essentials: Organization list at "[Your Name] > My Account > Organization(s)"; "Open My Administrators" link shows who administers your access — VERIFIED-IN-DOCS: https://www.availity.com/wp-content/uploads/2024/06/Availity-Essentials-User-Guide.pdf
- Availity Customer ID: shown by clicking "Who controls my access?" at the top of any Essentials page — VERIFIED-IN-DOCS (older ERA enrollment form, may have changed): https://essentials.availity.com/availity/documents/multipayer_era_835_enrollment.pdf
- Mapping of request fields to sources:
  - payerIdentifier / payer.identifier: payer-list API, Essentials More > Payer List (see section 3).
  - providerNpi, providerTaxIdentifier: your own provider data. Essentials registers NPI/TIN under the organization's provider/"My Providers" setup (menu path UNVERIFIED; the retrieved user guide excerpt did not cover it). Sandbox NPI/TIN in the bundle (2154879631 / 345678966) are fake test values.
  - accountIdentifier / deliverToPartyIdentifier / registeringPartyIdentifier: Availity account/party IDs for your organization (FROM-BUNDLE sample 25918); where displayed: UNVERIFIED. Probably relates to the Customer ID/organization concept; do not assume equal.
  - customerIdentifier (the "customer ID" field you mentioned): not present in any bundle request body; UNVERIFIED whether any Extend request needs it. Customer ID itself: "Who controls my access?" per above.
  - organization ID: not a field in the bundle; UNVERIFIED.
  - submitterIdentifier (coverage request, sample "987654321"): FROM-BUNDLE field; what it identifies (provider/billing submitter identifier vs Availity-assigned) and where to find it: UNVERIFIED. The EDI companion guide topics "Getting started (trading partner registration)" and "Control segments/envelopes" likely define sender/submitter values but their content was not retrieved — https://essentials.availity.com/availity/help-open/oxy_ex-1/onb-essentials-provider-help/EDI/_topics/c_edi_guide_acs.html
  - PAS sender TIN: embedded in Bundle meta.source ".../sender-tin/<TIN>" — FROM-BUNDLE.
  - memberIdentifier, patient name/DOB, subscriberRelationshipCode ("18" = self in X12 relationship codes, sample), serviceTypes (["30"] = health benefit plan coverage, X12 EB03), procedureCodes, placeOfServiceCode ("11" office), providerType, patientGender/patientState: per patient or encounter, not portal-derived.
  - Payer-supported transactions: payer-list (API) and Essentials Payer List; payer-specific EDI/enrollment requirements in Payer Spaces.
  - Plan/subscription and sandbox vs production: Extend plan model UNVERIFIED; base URL in bundle is /sandbox; production base URL not documented in the bundle (UNVERIFIED; do not guess). Early Access is not full production parity — https://www.availity.com/availity-extend/
  - Essentials roles: administrators assign roles; no menu path given — user guide URL above. Essentials support: Help and Training > Availity Support; 800-282-4548 — https://essentials.availity.com/availity/help-open/oxy_ex-1/onb-essentials-provider-help/EDI/_topics/c_edi_guide_acs.html
- Essentials transaction modes: manual web entry, FTP batch, file upload, SOAP (contact Client Services to set up), REST API; page does not state submitter ID/payer ID/enrollment steps — VERIFIED-IN-DOCS: https://essentials.availity.com/availity/help-open/oxy_ex-1/onb-essentials-provider-help/about_availity/_topics/c_transaction_submission_modes.html
- Essentials registration entry point linked from Extend page: https://www.availity.com/essentials-portal-registration (Extend page links to it and to a request-info form https://marketing.availity.com/l/962923/2026-04-24/7ztnj ).

### Inferences
- Practical order: (1) get an Essentials account/organization (admin) so your Customer ID, NPI, TIN and roles exist; (2) request Extend Early Access via the form or rep; (3) obtain sandbox client_id/secret; (4) use payer-list for payer IDs; (5) submit transaction enrollments where payers require them before production.

### Gaps
- UNVERIFIED: exact Extend portal menus for apps, client ID/secret, subscriptions, sandbox vs production switch; whether Extend uses an Essentials organization/customer ID mapping; submitter ID source; Essentials menu path for NPI/TIN registration and for transaction enrollment screens.

## 5. Eligibility: coverages request/response, polling, sandbox scenarios

### Takeaway
The coverages API is a two-step async pattern. The bundle gives complete request field names and sandbox member/scenario fixtures; response schema is unknown.

### Cited Findings
- Flow — FROM-BUNDLE: POST /api/v1/coverages -> "accepted for processing and returns a coverage inquiry ID" -> GET /api/v1/coverages/{identifier} to retrieve the completed result. Retry/poll interval, status values and time-to-complete: UNVERIFIED. The bundle chains the requests in order and does not show a polling loop.
- Request body fields (FROM-BUNDLE): payerIdentifier, providerNpi, providerTaxIdentifier, memberIdentifier, patientLastName, patientFirstName, patientBirthDate (YYYY-MM-DD), asOfDate (YYYY-MM-DD), subscriberRelationshipCode ("18"), serviceTypes (array of X12 service type codes, e.g. "30"), procedureCodes (optional array, e.g. "99213" for procedure-specific benefits), patientGender ("Male"/"Female"), patientState, providerLastName, providerType ("Professional"), placeOfServiceCode ("11"), submitterIdentifier. Required vs optional flags: UNVERIFIED (not in bundle). Note: it uses human-readable gender, not X12 M/F.
- Sandbox scenarios (FROM-BUNDLE): active coverage MBR1001 Michael Smith at EGCH01; procedure-specific MBR1006 Maria Gomez at SCB001 with CPT 99213; high deductible MBR1004 Ethan Parker; terminated member MBR1002 Sarah Johnson returning "coverage-not-in-effect"; active with no care reminders MBR1021 Victor Hale; member not found NOTFOUND-1001 at Northstar Benefit Plan; invalid provider NPI 1234500000 (empty/invalid provider). Sandbox is fixture-driven, so use these exact values.
- Extend coverages is a 270/271 equivalent: payer-list text itself calls it "270 eligibility through API/real-time submission" — FROM-BUNDLE.
- Essentials context: eligibility is X12 270/271 — https://essentials.availity.com/availity/help-open/oxy_ex-1/onb-essentials-provider-help/EDI/_topics/c_supported_hipaa_transactions_edi.html

### Inferences
- Wrap the GET in a bounded poll (for example short backoff until a completed result) and surface "coverage-not-in-effect" and member-not-found as business outcomes, since the bundle treats them as completed results rather than HTTP errors (that is how the scenarios are described). Exact mechanism UNVERIFIED.

### Gaps
- Response field names (benefits, plan, coverage status), HTTP status behavior while pending, rate limits, and production eligibility enrollment rules: UNVERIFIED.

## Contradictions and cautions
- Token lifetime: Extend bundle says 15 minutes; partner portal docs say 5 minutes (different products).
- Enrollment negative test: bundle's description says "required provider field omitted," but the body omits accountIdentifier and keeps provider; trust the body, not the description (UNVERIFIED which field the API enforces).
- Prior auth collection mentions both "A1/A4" (X12 HCR action codes) and FHIR resources; response mapping UNVERIFIED.
- The ERA form and Essentials user guide are dated (2024 or earlier PDFs); Essentials menus may have changed.
