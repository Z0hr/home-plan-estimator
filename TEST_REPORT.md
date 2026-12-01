# Test results

v7.1 Final is the main version. V8 is an optional prototype.

## Results

| Check | Result | What this establishes |
| --- | --- | --- |
| Offline Node.js regression suite | 66 comparison tests pass | Actual exported code preserves deterministic behavior for the listed fixtures and rejection paths |
| Main production JSON imported into local n8n | Passed on n8n 2.49.9 / Node 24.22.3 | n8n accepted the 27-node workflow export |
| Required native AI node versions present | Agent 3.1, OpenAI Chat Model 1.3, Code Tool 1.1, Simple Memory 1.3 | Those configured node versions exist in the local installation; this is not a live model/credential test |
| Real local n8n JS-task-runner replays | Six successful executions | v7.1 and v8 code/tools run inside n8n using fixed synthetic AI responses |
| Paired local replay outputs | Same totals, audit, status, page counts and PDF SHA-256 | No observed deterministic output change for any paired scenario |
| Synthetic PDF | Strict PDF parse, text extraction, cross-reference assertions, render inspection | The generated binary is a readable multi-page PDF for the synthetic fixture |
| Public export | No credential references, pinned executions, instance metadata or API key patterns | Suitable for a public prototype repository after owner review |

## Local n8n replay scenarios

All numbers below are **synthetic fixture results**, not estimates of an actual uploaded house.

| Scenario | v7.1 base total | v8 base total | PDF pages | Review status |
| --- | ---: | ---: | ---: | --- |
| Standard / Follow drawing → crawlspace | $319,266.90 | $319,266.90 | 14 | budget_ready |
| Upgraded / Slab | $306,042.02 | $306,042.02 | 13 | budget_ready |
| Economy / Basement, Review tool deliberately skipped | $354,664.08 | $354,664.08 | 14 | review_required |

The audit fallback scenario proves that finalization uses this execution's calculated audit and still returns a PDF when the synthetic Review Agent output has no `Estimate_Audit` call. It does not prove that a live model will choose tools consistently.

## Offline coverage

- Two synthetic house sizes × four form foundation choices × three finish levels: 24 full paired code replays, including identical PDF bytes.
- Additional material selections: metal/fiber cement/wood and asphalt/vinyl/carpet.
- Fixture/opening coverage: grouped windows, three vanity basins, a laundry sink, double-door assemblies, vault, tray, porch floor and porch roof.
- Sparse responses: omitted coverage category, unknown bath area and unknown perimeter retain disclosed allowances and force review where configured.
- Form handling: normalized case/whitespace, comma-separated known area, invalid options/area and upload signatures/size/count.
- Pricing: full catalog, batched/duplicate/unknown IDs, first-match duplicate catalog semantics, modified regional factors and fractional percentages.
- Rejection paths: truncated model JSON response, duplicate features/coverage/metrics, contradictory areas, garages, multiple stories, too many pages, missing/duplicate/wrong pricing mappings, missing rates and duplicate families.
- Tool validation: Scope/Pricing tool-call requirements remain enforced; Review fallback remains available; corrupted totals and malformed review output still stop the workflow.
- Memory: namespace expression and two-message-window configuration checked. Actual cross-turn model memory retention is not tested.
- PDF: baseline/v8 binary equality, cross-reference object offsets, Unicode normalization, a very long token and a stress fixture producing more than 50 pages.

## Reproduce the tests

Offline checks use no dependencies, network requests or API keys:

```bash
npm test
npm run benchmark
npm run replay:build
```

For local n8n replay, install n8n separately in an isolated directory; it is not a dependency of the offline suite. These are the commands used, with an absolute path substituted for `/path/to/isolated/n8n-user`:

```bash
npm install --prefix local-runtime --no-audit --no-fund n8n@2.49.9
export N8N_USER_FOLDER=/path/to/isolated/n8n-user
export N8N_DIAGNOSTICS_ENABLED=false
export N8N_VERSION_NOTIFICATIONS_ENABLED=false
export N8N_LOG_LEVEL=info

./local-runtime/node_modules/.bin/n8n import:workflow --input=Home_Plan_Estimator_v7_1.json
npm run replay:build
./local-runtime/node_modules/.bin/n8n import:workflow --input=tests/generated --separate
./local-runtime/node_modules/.bin/n8n execute --id=replay-v8-standard-crawl --rawOutput
./local-runtime/node_modules/.bin/n8n execute --id=replay-v8-upgraded-slab --rawOutput
./local-runtime/node_modules/.bin/n8n execute --id=replay-v8-economy-basement-review-fallback --rawOutput
```

The same IDs with `replay-v7-` run the baseline counterparts. Inspect execution `status`, final assertion-node output, and the PDF hashes rather than relying only on the CLI process exit code. The local Python runner emitted a missing-environment warning; this workflow uses JavaScript, and the JS task runner successfully executed every replay node.

## Performance interpretation

`examples/benchmark-results.json` records seven alternating-order rounds after warm-up, using the actual node bodies without counting repeated function compilation. At 71 catalog entries and 52 priced lines, the differences are negligible and can be slightly slower in either direction. A synthetic 3,071-entry catalog shows the expected benefit of indexing. The unmodified PDF node is a timing control; its small measured difference is noise, not an implementation change.

There is no evidence here of lower token consumption, lower live API cost, faster model response, greater visual recognition accuracy or improved price realism. No model calls, prompt changes, concurrency changes, pricing updates or token-limit reductions were introduced.

## Remaining live checks

- Gemini/OpenAI model availability and authentication in the user's account.
- Native agents selecting/invoking connected tools with actual model responses.
- Original-plan recognition and completeness of quantities on real unseen plans.
- Cross-turn behavior and retention of native Simple Memory.
- Browser form upload and final download in the user's deployment.
- Real local quotes, regional assumptions, code/design/soil requirements and total construction accuracy.

V8 is ready for an import-and-review prototype demonstration. These results do not certify a production estimator or guarantee future external API availability.

## Publication wording revision

Descriptive wording was standardized in the public export, its reference fixture and extracted source. The 66-test offline suite was rerun successfully after that change. The six recorded local n8n replays predate this wording-only revision; they must not be presented as a new live test of the publication wording.

The regression harness compares `tests/prototype-v8.json` with the v7.1 reference. Main uses the attached v7.1 Final export, with credentials and identifying references removed. Source files mirror main.
