# Architecture

## Evidence and quantity calculation

`Upload Home Plan` → `Settings and Cost Catalog` → `Prepare Visual Input` accepts one file, checks its content signature/size and normalizes form fields. Defaults and the installed-cost catalog are configured centrally.

`Vision Reader - Gemini` reads the original file. `Validate Initial Plan` normalizes measurements, verifies supported scope and forwards unresolved metrics.

`Prepare Visual Verification` supplies the original image/PDF and draft observations to `Visual Verification - Gemini`. The second pass inventories openings, fixtures, rooms, ceilings, exterior regions and cabinetry. `Validate Plan` reconciles its registry and dimensional areas, tracks coverage and retains unresolved evidence.

## Three sequential agents

| Agent | Model connection | Tool | Deterministic node after it |
| --- | --- | --- | --- |
| Scope | `Model - Scope` | `Quantity_Preview` previews the supported choices and assumptions | `Calculate Quantities` repeats the same formulas and requires a tool call |
| Catalog Pricing | `Model - Pricing` | `Cost_Catalog` returns approved installed rates, inclusions, sources and missing IDs | `Calculate Costs and Audit` validates exact mappings, rounds in cents and checks coverage |
| Review | `Model - Review` | `Estimate_Audit` returns this execution's observations, totals, assumptions and audit | `Finalize Reviewed Estimate` checks current quantities/totals independently of model prose |

Each model node retains `gpt-5.4-mini`; both visual requests use the centrally configured `gemini-3.1-flash-lite`. No model, prompt or schema migration was made for performance optimization. Public publication only standardizes descriptive wording and removes environment-specific bindings.

The Review Agent consumes structured data, not the original image. Project Review Memory supplies a short same-project conversation window. It does not supply authoritative historical quantities or pricing.

## Cost model

The fixed catalog contains installed low/base/high rates. JavaScript selects the regional factor and finish-sensitive multiplier, converts rates to cents, applies the established quantity rounding and totals each scenario. Contractor overhead/profit and contingency apply to construction; soft costs are handled separately.

Typical hidden scope uses explicit assembly allowances: foundation and earthwork, raised-floor construction where applicable, wall/roof framing, insulation, finishes, plumbing rough-in and fixtures, electrical, HVAC, ventilation, sprinklers, utilities, site setup and soft costs. These are budgeting assumptions, not engineered designs.

The audit checks pricing coverage, a single foundation family, duplicate families and floor allocation. Pricing every requested line does not prove every construction component was identified.

## Report

`Create Downloadable PDF` creates a self-contained binary PDF with embedded fonts. `Download Estimate PDF` returns that binary through the form. Report sections include totals, trades, line items, visual inventory, corrections, observed measurements, assumptions, findings, exclusions, provenance and audit notes.

## V8 prototype changes

Only `Cost_Catalog` and `Calculate Costs and Audit` have algorithmic edits:

- Set membership replaces repeated scans of requested/returned catalog IDs.
- A Map indexes catalog IDs once; first-occurrence behavior remains unchanged.
- A Set indexes finish-sensitive IDs.
- A Set detects duplicate families while retaining occurrence order.

All quantity formulas, installed rates, arithmetic, validators, retries, model settings, memory keys, graph connections and PDF logic remain intact. At 71 entries, normal execution-time differences are negligible. The benefit becomes clearer only as catalog size grows. Model/network latency and API cost are unchanged.
