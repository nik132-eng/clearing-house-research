# Cursor Composer prompt 3: dynamic report, hardcoded-request list, and a properly designed report and PDF

Paste into the same Cursor Composer session after prompts 1 and 2. Where this prompt disagrees with them, **this prompt wins**. Act as a senior developer: review what exists, fix what is wrong, then build. Think first, check the code, then implement.

---

## 0. What I reviewed

The first working version shows the report on screen and as a PDF. I reviewed the on-screen Benefits step and the PDF. Findings:

**The PDF is plain text.** It has no layout, no section cards, no bars, no network badges, no table for the benefit rows. It must look like the Availity Essentials print we based this on (card sections, header band, tables, bars).

**Dates and numbers are raw.** "2026-12-07T08:14:59.433Z" for transaction time and last checked. Amounts are bare numbers ("1500 limit · 630 remaining"). Network names show as `inNetwork` and `outOfNetwork`.

**Missing from the PDF, though present on screen or required by the print:** payer message block layout, COB date range, Contract / case number row ("Not returned" is on screen only), benefit descriptions ("Sample self funded"), coverage start and end dates on the deductible rows, benefit start and end dates on out-of-pocket and on every benefit row, coverage level on benefit rows, utilization-management contact, limitations, per-network badges, progress bars, the network filter state, and the disabled button list.

**Wording bugs on screen:** "Hold: hold" repeats the word; the reasons are run together with no separators; "Ambulatory Service Center Facility · Not returned · coinsurance 10..." has a stray "Not returned" where a name or code belongs.

**Hardcoded values leaking into the report:** provider name and category show `TEMPLATE-PROVIDER` and `TEMPLATE-PROVIDER-TYPE`, and the summary line "13: 10% coinsurance no copay" must be generated from response values, not typed.

## 1. The rule: what may be hardcoded

**Only the request is hardcoded, and only as one clearly marked template.** Everything on the report comes from the Availity response (or from our own database for facts we already own). Responses are never constants in application code.

### 1a. Hardcoded request template (the only hardcoded block)

Keep them in one file, `eligibility-request.template.ts` (or the existing fixtures file). Mark each value `// HARDCODED TEMPLATE: replace with real value`. They are placeholders in the Postman collection's shape and are replaced by real case data later.

| Request field | Template source | Real source later |
|---|---|---|
| `payerIdentifier` | Collection sandbox payer (for example the active-coverage case) | Payer map row |
| `memberIdentifier` | Collection sandbox member | Patient insurance |
| `patientFirstName`, `patientLastName`, `patientBirthDate`, `patientGender`, `patientState` | Fake values | Patient record |
| `subscriberRelationshipCode` | `18` | Policy relationship (18, 01, 19, G8) |
| `asOfDate` | Case date of service (already real) | Same |
| `placeOfServiceCode` | `24` (ASC) | Case setting |
| `serviceTypes` | The nine codes, in one constants file | Same, configuration |
| `providerNpi`, `providerLastName`, `providerTaxIdentifier`, `providerType` | Template values | Organization settings |
| `submitterIdentifier`, `customerIdentifier` | Template values | Availity account |
| `procedureCodes` | Omitted | Case service lines |

### 1b. Settings that are hardcoded for now (list them in the plan and in the to-do file)

Customer ID, billing tax ID, billing provider last name, provider display name and category, template payer and member for the sandbox run, service-type list, default place of service. Each gets a to-do item: "replace hardcoded template with real source".

### 1c. Credentials

Client ID and client secret are already in our env and config. Use them only through the existing Availity auth service. **Never** write them in code, fixtures, docs, logs, errors, test output, PDFs or commit messages. Do not print the token. If you need to show that auth works, show only success or the HTTP status.

### 1d. Must come from the response, never typed

Everything else. Specifically: member name, status, date of birth, gender, plan dates, relationship, member ID, subscriber, contract or case number, group number, group name, plan number, payer name, payer messages, secondary payer name, service type, member ID, COB dates, plan or product name, coverage level, every deductible and out-of-pocket value and date, benefit descriptions, every benefit row (network, coverage level, benefit dates, name, category, type, contact, coinsurance, copay, benefit deductible, limitations, authorization), and transaction ID. Provider name, category and NPI come from our organization settings, labelled as such, not from a literal string in report code.

If the response has no value, show "Not returned". Never fill from a template, and never fall back to the request value silently: if you fall back to what we sent (for example patient name), show it with a small "from request" marker.

## 2. Use the Postman collection as the contract

I am sharing the Availity Extend collection (the same `bundle.json`; place it in the repo's gitignored `docs-private/` or `var/` folder, **never commit it**). Analyse it before you change code:

1. List every request relevant to eligibility: `/coverages` (create and get by id), `/payer-list`, `/member-card`, `/care-reminders`, `/patient-cost-estimates/professionals`, `/claim-status/*`. For each: method, path, headers, body fields.
2. For each scenario folder (active, terminated, procedure-specific, estimate, not found, invalid provider), record the request and the described behavior. Build one **request fixture per scenario** from it, using the collection's field names exactly.
3. Where the collection has no saved responses, say so. Do not fill field paths by guessing. Use the sandbox: with the client ID and secret already in env, run the sandbox test, save the raw responses to the gitignored folder, and write the mapper from those real responses.
4. Produce a short table in the plan: collection request, our method, our endpoint, report section it feeds, status (done, in progress, not covered).

**If the sandbox responses differ from our sample fixtures, the sandbox wins.** Fix the mapper and delete or correct the samples. Mark every mapper path verified (against a saved response) or unverified.

## 3. Everything dynamic

- No literal of a payer, plan, deductible, coinsurance, copay or status inside components, mapper, PDF or hold rules.
- Service-type sections are generated from the response: one panel per service type the response returns. A service type we asked for but did not get shows as "Not returned for this service type", not an empty panel. A service type returned but not in our list still shows.
- Network rows are generated from the response (in network, out of network, not applicable). The filter (Out of Network, In Network, All Networks) works from data.
- Summary lines (for example "Facility: deductible applies, 10% coinsurance of allowed amount, no copay") are generated from each service type's numbers by one function, with wording written once in constants. They are never typed.
- Currency, percent, date and time formatting through one shared formatter set (locale aware), used by screen and PDF.

## 4. Report design (screen and PDF share one layout model)

Build a single report view model; the screen and PDF both render from it, so they cannot drift apart. Follow the Availity Essentials layout we reproduced, with these sections and improvements:

1. **Header band:** patient name large, status badge (green Active, red Inactive, grey Unknown), date of birth, gender, current plan range, relationship. Right side: date of service, transaction ID, transaction time, customer ID (with a "Template" badge while hardcoded), last checked. Times in the user's time zone, formatted, with the zone shown.
2. **Action buttons** (screen only): Check claim status, Member ID card, Language preference, Certificate of coverage, Patient attribution, disabled with a tooltip "Not covered yet"; Download PDF active.
3. **Hold result card:** one clear label (Proceed, Hold, Correct), reasons as a bulleted list, each with its source (for example "Authorization unknown, service type 13"). Fix the "Hold: hold" repeat.
4. **Plan block (two columns):** member ID, subscriber, contract or case number, group number, group name, plan number, messages on the left; payer name (logo slot, empty until we have logos) and the other or additional payer on the right: payer, service type, member identification number, COB date range.
5. **Provider information:** requesting provider (name, category, NPI) from settings, then the generated per-service-type summary lines.
6. **Plan maximums and deductibles:** network filter; active coverage badge, plan or product, coverage level; benefit descriptions. Then a table for Annual deductible and Out of pocket: network badge, start and end dates, limit, used, remaining, percent bar. Bars are used amount over limit. Show "Network not applicable" when the response says so.
7. **Benefit information:** one collapsible card per service type. Each row: network badge, coverage level, benefit start and end, name, category, type, contact (phone), coinsurance %, copay, benefit deductible, limitations, authorization badge ("Auth info unknown" in grey). Same columns as the Essentials table.
8. **Benefit disclaimer card:** our original text.
9. **Call log and Coverage by provider type** (the manual part of the Benefits step, as it is today): keep. Improvement: prefill the provider type table (Facility, Professional, Anesthesia, Pathology, Home health) with suggested coverage text generated from the matching service types in the response, editable, and marked "suggested from Availity" until the user edits it.

### PDF requirements

- Same sections and order as above, real layout: header band, section cards, tables with borders, network badges, progress bars, page header and footer with page numbers and "Generated on" time, page breaks that never split a table row.
- A4, readable fonts, color that still works in black and white.
- Footer: Availity transaction ID and "Last checked" time. No patient data in the file name (`eligibility-report-<checkId>.pdf`).
- Use the PDF approach already in the app. Do not add a second PDF library unless nothing existing can do tables and bars; if so, ask me.
- Missing data prints "Not returned"; hardcoded template values print with a "Template" marker.

## 5. Things the report is missing compared to what we shared (add or put on the to-do list)

| Item | Action |
|---|---|
| Payer logo | Slot in layout; to-do for the logo source |
| Benefit descriptions | Add to screen and PDF |
| COB dates | Add to PDF (already on screen) |
| Contract or case number row | Add to PDF |
| Benefit start and end dates on all rows | Add |
| Coverage level on deductible, OOP and benefit rows | Add |
| Contact information (utilization management phone) | Add to PDF |
| Limitations and benefit deductible columns | Add to PDF |
| Network badges and bars | Add to PDF |
| Notes lines from the print ("FAC- DED APPLIES...") | Replace with generated summary lines per service type |
| Service types other than 13 | Show all returned (30, 98, CC, CD, 42, AE, 12, 7) |
| Check claim status, Member ID card | Disabled now; to-do |
| Language, certificate, attribution | Disabled; no API found; to-do |
| Retention and purge of raw JSON | To-do |

## 6. Questions you must ask me before implementing

1. My earlier message was cut off at "also we have added the client id and secret. make sur…". Ask me what I wanted you to make sure of.
2. Where in the repo is the collection file placed, and which scenario should the default sandbox run use?
3. Which PDF library does the app already use for other documents?
4. Which time zone should times show in (the signed-in user's, or the organization's)?
5. Should the provider table on the Benefits step prefill suggestions automatically, or only when I click a button?

## 7. Order of work

1. Plan update: the collection table, the hardcoded list (1a and 1b), the gap list (section 5). Wait for my answers to section 6.
2. Run the sandbox with the existing credentials; save raw responses to the gitignored folder; report which mapper paths were confirmed.
3. Fix the mapper from real responses; remove or correct sample fixtures that disagree.
4. Move every literal out of report code (section 1d, section 3).
5. Build the shared view model and formatters.
6. Redesign the screen sections.
7. Rebuild the PDF from the same view model.
8. Provider table prefill.
9. To-do file update, tests, summary.

Tests to add: formatter tests (currency, percent, date, time zone), view model tests with a service type missing and an extra service type, a snapshot of the PDF text content for a fake report, and a test that fails if any report component contains a payer, plan or amount literal.

Commit after each step. No client name, no patient data, no credentials in code, fixtures, logs or commits.

## 8. When you finish

Report: files changed, which mapper paths are verified against real sandbox responses and which are not, every hardcoded template value still in use, every `NOT COVERED` comment, and anything you decided without asking.
