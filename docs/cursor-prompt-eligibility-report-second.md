# Cursor Composer prompt 2: answers, changes to the plan, and implementation order

Paste this into the same Cursor Composer session after it has produced the phase-1 plan ("Eligibility benefit report"). It answers the eight open questions, changes parts of the plan, and tells Cursor how to proceed. Where this prompt and the plan disagree, **this prompt wins**.

---

## Instructions

Update your phase-1 plan with the answers and changes below. Then implement. Keep following our existing code base (same module, same Availity client, same patterns). Think first, check the existing code, then implement. Ask only where a point below says "ask me".

## Answers to the eight questions

| # | Question | Answer |
|---|---|---|
| 1 | Keep the form check on `/availity/v1/coverages` and add the Extend JSON `POST /api/v1/coverages` as the entry point for the report, on the same client? | **Yes.** The form check stays unchanged. The report uses the new Extend method. **Ask me:** my note on this question was cut off after "make sure while we getting the Report has ..."; ask me what the report must have before you finish the plan. |
| 2 | One request with all nine service types? | **Yes, one request.** Speed matters (see "Speed" below). Our API for the report must be one endpoint that returns the whole report, so the screen needs one call. |
| 3 | Append-only raw JSON, never returned, no purge? | **Yes**, with one change: re-pull rules (see "Re-pull") |
| 4 | On-screen report only, no PDF? | **Changed: yes on-screen, and also add a Download PDF button.** (see "PDF") |
| 5 | Claim status, member card, language, certificate and attribution disabled? | **Yes, disabled**, and also keep a to-do list so we can tackle them later (see "To-do list") |
| 6 | Customer ID, tax ID, provider last name as single env values? | **Changed: do not add these to env.** For now they are template values in one constants file (see "Template values") |
| 7 | Hold when deductible remaining is above zero or missing, not when zero? | **Yes**, as recommended |
| 8 | Do not treat the demo fixture as the Extend shape? | **Yes, and** sample responses are allowed for development (see "Sample responses") |

## Re-pull: do not add a row when nothing changed

When the user pulls from Availity again for the same case, policy and date of service:

1. Build the report from the new response.
2. Compute a hash of the response after removing fields that change on every call (transaction ID, timestamps, request IDs). Store it in a new column (for example `response_hash`).
3. If the hash equals the hash of the latest row for that case, policy and date of service: **do not insert a new row and do not change the stored response.** Only update `updated_at` (add the column if there is none) and `last_checked_at` on the existing row. The screen shows "Last checked" from that value.
4. If the hash differs: insert a new row as planned. The previous row stays.
5. A failed call never changes any row; show the error and keep the last good report visible.
6. Two pulls at the same moment for the same case must not create duplicate rows (use a lock or a unique key; follow how the app already handles this).

## Speed

- One endpoint of ours returns the whole report: one HTTP call from the screen. Inside it, one Availity coverage call with all nine `serviceTypes`. If the sandbox rejects the array, tell me and propose the fallback (parallel requests, one per service type, never sequential).
- Do any independent work in parallel (load case, policy, patient and address together; token is cached).
- No extra Availity calls in this phase: no payer list, no member card, no claim status.
- Poll with a short first interval, then back off, with a total timeout from existing config. Reuse the existing poll loop.
- Report GET reads from the stored response and never calls Availity. Keep it fast: select only needed columns.
- Tell me in the plan which step you expect to be slowest and why.

## PDF

- Add a **Download PDF** button on the report.
- The PDF has the same sections and order as the on-screen report and as the Availity Essentials print I gave you (header, member, plan, additional payer, provider, plan maximums and deductibles, benefit information per service type with in-network and out-of-network rows, disclaimer). Use the stored response, never a new Availity call.
- Use the PDF approach the app already has (library, service, download pattern). **Ask me** if there is none, with your recommendation.
- Missing values print "Not returned", same as the screen. Disclaimer is our original wording.
- Do not put patient data in file names. Use a neutral name such as `eligibility-report-<checkId>.pdf`.
- Add a test that the PDF endpoint returns a PDF for a fake report and fails cleanly when there is no stored check.

## Template values (replaces the env change for customer ID, tax ID, provider last name)

- Do **not** add `AVAILITY_CUSTOMER_ID`, `AVAILITY_PROVIDER_TAX_ID` or `AVAILITY_PROVIDER_LAST_NAME` to env or to config validation. Remove them from the plan.
- Put them as clearly named template constants in one file, for example `eligibility-billing-template.ts`, each marked `// TEMPLATE: replace with real value (to-do)`. The request builder reads them from there.
- Existing `AVAILITY_PROVIDER_NPI` stays as it is today.
- The header shows Customer ID from this constant and, if it is the template value, marks it "Template" so nobody mistakes it for a real ID.
- Add an item to the to-do list: "decide where customer ID, tax ID and billing provider last name really live (settings table or env)".

## Sample responses (for development only)

Because we have no saved Extend response, you may create **sample Availity responses** so the mapper, report screen and PDF can be built and tested. Rules:

- Base the sample requests on the Postman collection (the request bodies in `eligibility.sandbox-requests.ts`). Base the sample responses on how that collection says each case behaves: active coverage, terminated coverage, procedure-specific, estimate, member not found. Cover in-network and out-of-network deductible and out-of-pocket, service-type 13 benefits, a secondary payer, and an "authorization unknown" case.
- Put them only in a test and development fixtures folder (for example `test/fixtures/availity/sample-*.json`). Every file carries `"_sample": true` and a comment that it is synthetic, not a real Availity response.
- Fake names, member IDs, dates of birth and NPIs only. Nothing from my screenshots.
- Never load them in production code paths, never return them from a real endpoint, never put them in `.launchpad/local/mock-apis.json` unless I ask.
- The mapper paths stay `// UNVERIFIED`. The samples are our best guess, not the Extend shape. When we save a real sandbox response, the mapper and the samples will be corrected from it.
- **Ask me** if you think a sample should be used anywhere outside tests and development.

## To-do list

Create `docs/eligibility-report-todo.md` in the app repo. Each item: what, why it is not covered, and what unblocks it. Include at least:

- Claim status button (`/claim-status/*`)
- Member ID card button (`POST /member-card`)
- Member's Language Preference (no API found)
- Certificate of Coverage (no API found)
- Patient Attribution (no API found)
- Payer logo (needs a logo per payer, no table today)
- Real customer ID, tax ID and billing provider last name (currently templates)
- Secondary payer (COB) if the real response does not return it
- Confirm all `// UNVERIFIED` mapper paths against a saved sandbox response
- Confirm the Extend path and whether one `serviceTypes` array works
- Retention and purge rule for stored raw JSON
- Payer-list call and payer name from the API
- Per-center billing identity if centers need different values

Each disabled button in the UI links to its to-do item in a code comment: `// NOT COVERED (revisit later): <what> - see docs/eligibility-report-todo.md`.

## Improved planning checks (do these before you implement)

1. **Gap table, one more column:** for each row say "extend", "new" or "reuse", and the existing file it follows.
2. **Sequence:** write the call sequence for one pull: screen, our endpoint, context load, request build and validate, Availity call and poll, hash compare, store, map, hold rules, response. Mark which steps are parallel.
3. **Failure table:** validation failure (400 with missing fields), auth failure, payer not found, member not found, Availity timeout, Availity 5xx, poll never completes, duplicate pull. For each: what the user sees, what is stored, whether Availity was called.
4. **Migration check:** list every column added (`raw_request_json`, `medical_case_id`, `as_of_date`, `response_hash`, `updated_at` or `last_checked_at`, the benefit-to-log link) with type, nullability and index. Confirm the migration is safe on existing data and does not need a backfill.
5. **Reuse check:** list anything you are about to write that already exists in the app (date helpers, PDF service, lock helper, DTO base classes) and use the existing one.
6. **Test list:** add re-pull unchanged (no new row, `updated_at` changed), re-pull changed (new row), concurrent pull, PDF endpoint, template-value marker, and the sample-fixture rules above.

## Implementation order

1. Migration and schema.
2. Constants (service types, template values), request builder and validation.
3. Extend method on the existing adapter; reuse poll, auth and errors.
4. Sample fixtures and mapper with types.
5. Hold rules.
6. Case pull and GET endpoints with the re-pull rule; `GET /eligibility/checks/:id`.
7. Report screen in the Benefits step.
8. PDF download.
9. To-do file and disabled buttons with comments.
10. Tests, then the summary.

Commit after each numbered step with a short message. No client name and no patient data in code, fixtures or commits.

## When you finish

Report: files changed per step, the migration, every `NOT COVERED` comment, every `UNVERIFIED` path, how to run the sandbox test, and any point where you used your own judgment instead of asking me.
