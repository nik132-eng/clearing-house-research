# Cursor Composer prompt 4: portal-matching UI, service types, provider auto-fill, request constants, PDF

Paste into the same Cursor Composer session after prompts 1 to 3. Where this prompt disagrees with them, **this prompt wins**. Act as a senior developer and a product designer. Think first, check the existing code and the existing portal UI, then implement. Do not overthink. Ask only where a section says "ask me".

---

## 0. What I reviewed (screens of the current Benefits step)

The data now flows from the API response and the sections exist. These parts are good and must stay: currency formatting (US$1,500.00), formatted dates and time zone, network badges, percent bars, the "Template" and "suggested from Availity" chips, the Hold reasons as a list, disabled buttons, Download PDF.

What is wrong:

1. **The layout wastes space.** Cards sit in a narrow left column (about a third of the width) and the rest of the page is empty. The Plan, Hold, Provider and Service type blocks are all narrow and stacked, so the page is very long and looks unfinished.
2. **The header card is dark grey with black text.** The patient name and labels are hard to read, and the colour does not exist anywhere else in our portal.
3. **It does not look like our portal.** Fonts, card borders, radii, spacing, badges and colours differ from the other case steps. Use the portal's own components and tokens.
4. **Hold is shown as a blue info box.** Hold should look like a warning, with Proceed and Correct having their own states.
5. **Eight service type panels are shown, and most are empty** (30, 98, CC, CD, 42, AE, 12, 7 appear as bare numbers with nothing inside). A panel with no returned data must not be shown.
6. **Service type panels show only a code** ("Service type 30", "Service type CC"). A bare code means nothing to a user. Each panel must show the code and what it represents.
7. **"Not returned" is repeated in whole columns** (Start and End on every deductible and out-of-pocket row), which is noisy.
8. **The "Payer logo" dashed box shows an empty placeholder.**
9. **Coverage by provider type is empty and manual.** Provider names are blank, and only Facility is filled with a truncated suggestion.
10. **The PDF does not match the portal.** Different colours and fonts, and it does not carry the useful details.
11. **I cannot see which API calls were made**, what we sent, and what we got back.

## 1. What to build

### 1a. One request constants file (hardcoded request only)

Create or extend one file, for example `eligibility-request.constants.ts`. It holds **the hardcoded request data and nothing else**:

- one sample patient and subscriber row (fake name, birth date, gender, state, relationship, member ID, payer ID from the Postman collection's sandbox cases),
- the template billing provider values (NPI, last name, tax ID, provider type, customer ID, submitter ID),
- service types list, default place of service, `asOfDate` rule.

Every Availity call that needs a patient or provider (coverage, member card, claim status, and later APIs) builds its request body from this one constant through the request builder. No call site writes its own literals. Each value is marked `// HARDCODED TEMPLATE: replace with real source`. Responses are never constants.

### 1b. API activity panel (so I can see what is sent and received)

Add a collapsible "API activity" panel at the bottom of the report, for each pull:

- API name and endpoint, HTTP method, status, duration, time.
- The request body we sent (JSON, pretty printed). Redact the token and anything secret. Show template values with a Template marker.
- The response summary: HTTP status, Availity status ("In Progress", "Complete"), transaction ID, number of benefit entries, which service types came back.
- A "Copy request" and a "View raw response" action. **Ask me** who may see the raw response (it can contain patient data); default: admin or developer role only, and the API never returns it to others.
- Poll attempts shown as a short list (attempt, status, time).

### 1c. Layout (full width, responsive, no empty halves)

Use the portal's page width and grid. Suggested structure, adjust to existing components:

1. **Top bar:** title "Eligibility and benefits", last checked (with time zone), buttons Re-pull, Open in Availity, Download PDF. Disabled buttons (claim status, member card, language, certificate, attribution) go in an overflow group or a quiet secondary row, not a big row of grey pills.
2. **Status band (full width):** the Hold, Proceed or Correct result with its reasons as a list, coloured by state (amber for Hold, green for Proceed, red for Correct, grey for Unknown), plus the member status badge.
3. **Two-column grid on wide screens, one column on narrow:**
   - Left: Member (name, status, birth date, gender, relationship, plan dates) and Plan (member ID, subscriber, contract, group number, group name, plan number, messages).
   - Right: Payer (name, logo only if there is one), Other or additional payer (hidden when none), Requesting provider (from settings), Transaction (date of service, transaction ID, time, customer ID).
4. **Plan maximums and deductibles (full width):** network filter, coverage, plan or product, coverage level, benefit descriptions, then the Annual deductible and Out-of-pocket tables.
5. **Benefit information (full width):** one panel per service type that returned data (see 1d), first one expanded.
6. **Coverage by provider type** (see 1e).
7. **Call log** (existing, keep).
8. **Benefit disclaimer**, then the collapsed **API activity** panel.

Rules: no card narrower than its content needs; the content area uses the full width; consistent vertical rhythm (one spacing scale); on screens under about 768 px everything stacks; tables scroll horizontally inside their card, not the page; no dead space beside a block.

### 1d. Service types

- **Show a panel only when the response returned data for that service type.** Do not render panels for requested-but-empty codes. If nothing at all came back for the case's main type (13), show one quiet line: "No benefits returned for service type 13".
- **Show the code and its meaning:** "13 · Ambulatory Service Center Facility", "30 · Health Benefit Plan Coverage", and so on. Meaning comes from one lookup table of X12 service type codes (reference data, not response data) in one constants file. Use `docs/field-dictionary.md` and the X12 list (service type codes, element 1365) as the source for the codes we request: 30, 98, 13, CC, CD, 42, AE, 12, 7. If the response itself carries a description, show that and use the table only as a fallback. If a code is not in the table, show the code and "Description not available".
- Order: 13 first, then the rest in the order the response returned them. A service type returned but not in our list still shows.
- Each panel header shows a one-line summary (generated from numbers): for example "In network 10% coinsurance, no copay · Out of network 30% coinsurance".
- Inside each panel the table columns are: Network, Coverage level, Benefit dates, Name and category, Coinsurance, Copay, Deductible, Limitations, Authorization. Contact information sits under the row.

### 1e. Coverage by provider type: auto-filled

- **Provider names come automatically from the medical case.** The case already has the selected providers added to the claim (facility, professional, anesthesia, and others). Read them from the case, do not make the user type them. **Ask me** which fields hold them (for example rendering, facility, anesthesia provider) if the code does not make it obvious.
- **Coverage text comes automatically from the API response.** For each row, take the matching service type from the response and generate the text with the same generator as the PDF summary lines ("deductible applies, 10% coinsurance of allowed amount, no copay"). Proposed mapping, **ask me to confirm**: Facility → 13, Professional → 98 (or CC), Anesthesia → 7, Home health → 42, Physical therapy → AE, Equipment → 12, Pathology → no service type (stays manual).
- Fields stay editable text boxes. Mark an auto-filled value "suggested from Availity" until the user edits it. Never overwrite text a user edited. On re-pull, if the response changed, show "Update from latest" instead of silently replacing.
- Show the full text (multi-line text area that grows), not a truncated single line.
- If the case has no provider for a type, leave the provider blank and show a small "No provider on this case" hint, not an error.

### 1f. Table cells and empty values

- In tables use an em dash for a value the payer did not return, and one footnote under the table: "— not returned by the payer". Use the words "Not returned" only for single fields (member block, plan block).
- If an entire column is empty for all rows (for example Start and End), hide that column.
- Hide the Payer logo box when there is no logo.
- Hide Other payer when none.
- Benefit descriptions, messages and limitations appear only when present.

## 2. Make it match the portal

- **Do not invent a visual style.** Read the existing case steps (Claim, Notify, Letter) and the shared components (section card, buttons, badges, alerts, tables, form fields) and reuse them. Extract the tokens in use: font family and sizes, colours (navy primary buttons, text, muted text, borders, alert colours), border radius, card shadow, spacing scale. List them in your plan with the file they came from.
- Remove the dark grey header card. Use the same card and header pattern as the other steps; readable contrast (text colour against background at least AA).
- Badges follow the portal's badge component and colours: Active green, Inactive red, Unknown grey, In network and Out of network neutral, Template and Suggested subtle.
- Buttons follow the portal's pill buttons. Disabled ones look disabled and have a tooltip "Not covered yet".
- Fonts: the portal's font only.
- Percent bars use the portal's progress component. Bar colour shows used amount; colour shifts only for risk states if the portal already does that.

## 3. PDF: same look as the portal, with the useful details

- Use the portal's palette, font (embed it if the PDF library allows, otherwise the closest safe font), and the same card and heading style as the screen. No colours that are not in the portal.
- Same sections and order as the screen, same shared view model.
- Header: report title, patient name, status badge, date of service, transaction ID, last checked with time zone, page number.
- Include everything shown on screen, in table form: member, plan, payers, requesting provider, Hold result with reasons, deductible and out-of-pocket tables with bars, every returned service type with code and meaning, **and the Coverage by provider type table with the provider names and the coverage text** (the user-edited text if edited, otherwise the suggested text).
- Do not print empty service types or empty columns (same rules as the screen).
- Do not put the API activity panel or raw JSON in the PDF.
- Page breaks never split a table row; repeat table headers on each page.
- Footer: transaction ID, "Generated on <date time>", disclaimer text.
- File name has no patient data: `eligibility-report-<checkId>.pdf`.

## 4. Think as a user: scenarios to handle and test

List these in the plan with the expected screen for each:

1. Before the first pull (empty state with one clear "Pull benefits" action).
2. Pull in progress (skeleton or spinner, button disabled, elapsed time, no double submit).
3. Active coverage, everything returned.
4. Active coverage, partial data (no deductible, no limitations).
5. Inactive or terminated coverage (red status, Hold or Correct reason, benefit sections hidden or minimal).
6. Member not found or invalid data (clear message, link to fix the insurance data on the case).
7. Missing mandatory request fields (400 with the list of missing fields shown in plain words, with a link to where each is fixed; no Availity call made).
8. Availity timeout, auth failure, server error (alert with Retry; the last good report stays visible and is labelled with its time).
9. Secondary payer returned (shown, Hold reason).
10. Authorization required, not required, unknown (three distinct badges).
11. Re-pull with no change (no new row, only "Last checked" updates) and with a change (new version, "Report updated" note).
12. A very long payer message or many benefit rows (wraps, no horizontal page scroll).
13. Many service types returned (accordion, first expanded, quick expand all and collapse all).
14. No service type returned for the case's main type.
15. User edits the coverage text, then re-pulls (edit kept, "Update from latest" offered).
16. Provider missing on the case.
17. Call log required before the step is complete: keep the existing rule; prefill Year basis from the response when it has one (calendar year or plan year), otherwise leave empty.
18. Narrow screen and wide screen.
19. Keyboard navigation and screen reader labels on accordions and buttons.
20. Print and PDF download of the same data, including after the user edited the coverage text.
21. User without permission for the raw response or API activity.

## 5. Questions to ask me before you implement

1. Which fields on the medical case hold the providers by type (facility, professional, anesthesia, other)?
2. Confirm or correct the provider type to service type mapping in 1e.
3. Who may see the API activity panel and raw response?
4. Where are the portal design tokens defined (theme file, CSS variables, Ant Design config)? Which existing page should be the visual reference?
5. Which font can the PDF embed?
6. Should "Open in Availity" stay as a placeholder?

## 6. Order of work

1. Plan update: tokens list, layout sketch (text), component reuse map, scenario table, answers needed.
2. Request constants consolidation (1a) and request builder wiring.
3. View model changes: hide empty service types, code meaning lookup, empty-column rules, provider auto-fill and coverage generator.
4. Layout and styling rebuild to the portal's components (1c, 2).
5. Coverage by provider type behaviour (1e).
6. API activity panel (1b).
7. PDF rebuild (3).
8. Tests and a final self-review against the scenario table.

Tests to add: service types with no data are not rendered; code meaning lookup including an unknown code; empty column hidden; provider auto-fill from a fake case; edited text not overwritten on re-pull; PDF contains the provider coverage table and omits empty service types; request constants are the only source of request literals (a test that fails if another file defines a patient or provider literal).

Commit after each step. No client name, no real patient data, no credentials in code, fixtures or commits.

## 7. When you finish

Report: the tokens you reused and where from, the files changed per step, the answers you used for section 5, every remaining hardcoded template value, every `NOT COVERED` comment, and any scenario from section 4 you did not cover and why.
