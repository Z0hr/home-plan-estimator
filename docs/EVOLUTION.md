# Development history

The project evolved from materials lists to visual home-budget estimation. These are the available original exports, published as sanitized historical snapshots rather than reconstructed missing versions.

## Materials-list experiments

| Release tag | Development step |
| --- | --- |
| `materials-v1.0.0` | Original three-agent materials-list workflow. Takeoff normalizes quantities, Pricing uses the approved synthetic catalog, and Estimator handles calculations and same-session revisions. Text schedules rather than image takeoff. |
| `materials-v2.0.0` | Adds product-query construction, external shopping search and supplier-listing collection before price selection. Requires its original search-provider credential and compatible APIs. |
| `materials-v3.0.0` | Moves retail price discovery to the pricing model web-search configuration. Keeps quantity checks, source-aware prices, scenario calculations and binary PDF output. |
| `materials-v4.0.0` | Refines the earlier web-pricing export, tool logic and workflow layout. Retains three sequential agents, source-aware price selection and downloadable PDF output. |
| `materials-v5.0.0` | Adds three sequential pricing passes and aggregation of accepted per-item quotes. This experiment explores pricing variability; repeated searches do not establish independent or current market truth. |

## Home-plan estimator

| Release tag | Development step |
| --- | --- |
| `v1.0.0` | Introduces image/PDF form intake, an OpenAI visual reader, whole-home installed-cost assemblies, Scope/Pricing/Review agents, project review memory and a form-delivered PDF. |
| `v1.1.0-gemini` | Moves the visual-reading stage to Gemini while retaining the three-agent budgeting pipeline. Historical snapshot with its original model identifiers and authentication configuration. |
| `v3.0.0` | Adds a second inspection of the original plan, itemized openings and fixtures, room/ceiling/exterior coverage, geometry reconciliation and evidence in the PDF. Preserves Gemini 3.1 configuration. |
| `v4.0.0` | Refines verified-quantity handling and the two-pass canvas layout. Historical model and node configurations remain unchanged. |
| `v7.1.0` | Working baseline with normalized form/measurement handling and current-execution audit checks. A skipped Review audit call records a fallback and forces review_required rather than stopping an otherwise valid PDF. |
| `v8.0.0` | Current prototype. Retains the working v7.1 graph and exact AI models. Indexes catalog lookups and duplicate-family checks. Includes differential regression tests and local n8n replay evidence with synthetic model responses. |

The two lines have independent version numbers. The earlier Gemini transition is tagged `v1.1.0-gemini` to distinguish it from the later verified-quantity exports. Gaps in home-estimator numbering reflect unavailable standalone snapshots; no v2/v5/v6/v7 JSON is invented to fill them.

## Design decisions

- Product search made pricing more flexible, but introduced sales-unit matching, provider credentials, quote provenance and incomplete-result handling.
- Three-pass pricing explored variability, while adding calls and latency. The current estimator instead uses an explicit installed-cost catalog for reproducibility.
- Image intake exposed missing observations. A second pass over the original visual made fixture/opening counts and missing-room coverage visible to the calculation stage.
- Strict checks were refined to normalize harmless input variations, disclose uncertainty and stop on contradictions.
- The Review fallback handles a skipped model tool call without accepting stale memory or disabling arithmetic checks.
- V8 changes indexing only. Normal-size timings are already tiny, so the main benefit is code behavior that scales more cleanly with a larger catalog.

## Historical compatibility

Each attached JSON keeps its original model identifiers, node versions and graph. Older snapshots may depend on outdated model availability, n8n behavior or a separate search provider. Use v7.1 Final for the main workflow; v8 is an optional prototype and consult each release note before trying an archived export.

Public exports omit saved credential bindings, environment metadata and pinned executions. Reconnect credentials after importing. Original author names are retained where present.
