# Home Plan Estimator

Upload a floor plan, let the agents work through it, and download a preliminary estimate as a PDF.

The goal was to take something simple, like a photo of a one-story house plan, and use AI to identify the rooms, dimensions, doors, windows and fixtures. Then account for the parts a floor plan usually does not show, such as the foundation, roof, plumbing, electrical and HVAC.

**v7.1 Final is the main version. v8 is a prototype release.**

[Workflow JSON](Home_Plan_Estimator_v7_1.json) · [Setup](docs/SETUP.md) · [How it works](docs/ARCHITECTURE.md) · [Test results](TEST_REPORT.md) · [Version history](docs/EVOLUTION.md)

## How I got to v7.1

I wanted a starting budget from a simple house plan, before a detailed takeoff and local quotes. The early workflow could process a materials list, but that still left someone doing most of the work before the agents even started.

These are three problems that changed how I built it.

### 1. The input already contained the quantities

- **Problem:** The original Takeoff Agent was mostly organizing quantities someone had already supplied. That did not meet my goal of starting with a plan image.
- **Decision and implementation:** I moved to image/PDF form uploads, a visual reader and a whole-home cost catalog. The agents select supported assumptions, while code calculates the quantities and totals.
- **What I checked:** I ran plan uploads through the workflow and inspected the output. Later regression tests covered the calculation paths and foundation/finish selections.
- **Still unresolved:** A floor plan does not show every construction requirement. Hidden scope needs disclosed allowances, and local pricing still needs separate verification.

### 2. A successful run could still miss visible items

- **Problem:** The workflow could finish and produce a PDF while missing quantities such as sinks or windows. Successful execution was not enough to show that the takeoff was complete.
- **Decision and implementation:** I added a second visual pass that receives the original plan, not just the first response. It specifically rechecks openings, fixtures, rooms, ceilings, exterior areas and cabinetry. Code then reconciles the feature register and supported area calculations.
- **What I checked:** I reviewed subsequent outputs, and the regression suite checks that supplied registry counts reach the priced lines, including grouped windows and multiple basins.
- **Still unresolved:** The models can still misread a plan. Fixed-response tests verify what the code does with observations; they do not measure visual recognition accuracy.

### 3. A revision could fail when the Review Agent skipped its tool

- **Problem:** Changing form options and reusing a project ID exposed an error when the Review Agent did not call `Estimate_Audit`. The workflow stopped at finalization.
- **Decision and implementation:** I kept the current execution's deterministic audit authoritative. V7.1 checks that audit independently, records a fallback if the tool call is missing, and forces `review_required`. Invalid review JSON or totals that do not reconcile still stop the run.
- **What I checked:** A local n8n replay deliberately omitted the Review tool call and still produced a PDF marked for review. Regression tests also check that corrupted totals are rejected.
- **Still unresolved:** This handles the skipped-call case; it does not make live model tool selection reliable or turn temporary memory into permanent project storage.

That is why v7.1 stays as the main version. V8 is a separate optimization prototype, so I can explore further changes without presenting them as improvements to estimating accuracy. The releases preserve the available exports; they are an archive of the iterations, not the original development commit timeline.

## What it does

1. Accepts a JPG, PNG or PDF through an n8n form.
2. Reads the plan with Gemini, then does a second visual pass using the original file. This specifically rechecks openings, fixtures, rooms, ceilings and exterior areas.
3. Uses three agents to select construction assumptions, match the quantities to the cost catalog, and review the estimate.
4. Calculates quantities and costs in JavaScript. The models do not decide the final arithmetic.
5. Produces a downloadable PDF with the estimate, quantities, assumptions, corrections and unresolved issues.

It is currently intended for single-story detached homes, 400–5,000 sq ft, without a garage. The upload limit is one file, 12 MB, and up to five relevant PDF pages.

## How the agents are set up

| Agent | What it actually does | Tool |
| --- | --- | --- |
| Scope | Uses the verified plan and supported choices to select assumptions for the estimate | `Quantity_Preview` |
| Catalog Pricing | Matches each required assembly to the approved installed-cost catalog | `Cost_Catalog` |
| Review | Checks the current quantities, assumptions, totals and audit, with recent context for the same project | `Estimate_Audit` |

The two visual passes use `gemini-3.1-flash-lite`. The three agents use `gpt-5.4-mini`.

The pricing in the main workflow comes from 71 fixed national installed-cost assemblies. It is **not searching live prices**, and entering a ZIP code does not automatically adjust the rates. Earlier versions experimented with product searches and three-pass pricing; those are separate historical releases.

Unknown quantities remain visible as assumptions or review flags. A fully priced list does not mean the entire construction scope was identified.

## Setup

1. Import [Home_Plan_Estimator_v7_1.json](Home_Plan_Estimator_v7_1.json) into n8n.
2. Select your own saved Gemini credential in both vision nodes and your compatible OpenAI/gateway credential in the three model nodes.
3. Keep the configured models and options the same.
4. Start the **Upload Home Plan** test listener, open the form's Test URL and submit the plan. Keep the form open for the PDF download.

Public exports do not include saved credential bindings or execution data. Model access and API usage depend on your own provider account.

For revisions, reuse the same Project ID only for the same house. Memory belongs to that project within that workflow. It is a short conversation window, not permanent storage, and current inputs take priority over anything from an earlier run.

## What I learned

- **Giving an agent a role is only part of it.** It also needs the actual input, useful tools and a clear job. Having it reformat a list that already contained the quantities was not really what I wanted this project to do.
- **A second pass needs to see the original plan.** Otherwise it can just repeat the first model's mistakes. This mattered for things like double vanities, grouped windows and missing fixtures.
- **Unknown and zero are different.** If a dimension or fixture is unclear, silently treating it as absent can make the result look more complete than it is.
- **AI judgment and calculations need different responsibilities.** The agents interpret the plan and select supported assumptions. Code handles the quantities, rounding, percentages and totals.
- **More runs do not automatically mean more accurate results.** Three pricing passes can show variation, but they can still repeat the same bad match or use the same sources.
- **Memory needs to stay within the right project.** It can help explain a revision, but it should not overwrite current quantities or import details from a different house.
- **Strict validation can also cause problems.** It needs to reject actual contradictions while accepting harmless differences in formatting and form selections.
- **Optimization needs actual testing.** The v8 prototype keeps small indexing changes. Other proposed rewrites were left out when their benchmarks did not show a worthwhile benefit.
- **Be specific about what a test proves.** Replaying fixed AI responses can check the code and n8n execution. It does not prove that a model will read every new plan correctly, or that the estimate matches actual construction costs.

## Teamwork

This was a collaborative effort with **Matt Preti** and **Grant Gary**. I served as the **lead developer**, leading the design and creation of the n8n workflow.

The project reinforced the importance of making a workflow understandable to other people. The prompts, tool calls, assumptions and output all need to be clear enough that someone else can follow what happened and question the result. That also means documenting the current working version and being honest about what still needs review.

AI tools assisted with development, debugging and testing. The implementation and its limitations are included here so they can be inspected.

## Versions and testing

Use **v7.1 Final** for the main workflow. **v8** is an optional prototype with indexed catalog lookups and duplicate-family checks. It preserves the working graph and model selections; no noticeable improvement in overall API wait time is claimed.

The available JSON iterations have separate release notes and checksums. Materials-list versions use `materials-v*` tags, while the home estimator uses `v*` tags. Missing standalone snapshots are not recreated just to fill gaps in the numbering.

The test suite compares the v8 prototype against the v7.1 reference. It covers foundation and finish selections, quantities, pricing, error paths, review fallback and PDF structure. Earlier local n8n replay evidence uses synthetic model responses; see [Test results](TEST_REPORT.md) for the limits of that verification.

```bash
npm test
npm run benchmark
npm run replay:build
```

The offline suite needs Node.js 22+ and no API keys or extra npm dependencies. GitHub Actions is configured to run it; check the Actions tab for the actual result.

| Folder | Contents |
| --- | --- |
| `src/nodes/` | JavaScript from the main v7.1 workflow |
| `src/agent-configuration.json` | Agent prompts, model settings and memory configuration |
| `tests/` | Reference workflow, v8 prototype and replay/test code |
| `docs/` | Setup, architecture, development history and release notes |
| `examples/` | Synthetic example PDF and test evidence |
| `releases/` | Release manifest and JSON checksums |

## Current limitations

This is a preliminary budgeting tool, not a construction bid. A floor plan does not establish the soil, structural design, actual roof geometry, utility conditions or local code requirements.

The fixed catalog includes installed rates and provisional allowances. Overhead/profit defaults to 15% of direct construction, and contingency to 15% of direct construction plus overhead/profit. Soft costs stay separate. Low/high totals vary the rates at the same quantities; they are not confidence intervals.

Live model behavior, local pricing and actual scope still need review. A `budget_ready` status only means the prototype's checks passed.

**Contributors:** Joshua Rose, Matt Preti, Grant Gary.

Embedded font notices are in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). No project-wide open-source license has been assigned. A demonstration video can be added later.
