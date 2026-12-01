# Home Plan Estimator

Upload a floor plan, let the agents work through it, and download a preliminary estimate as a PDF.

The goal was to take something simple, like a photo of a one-story house plan, and use AI to identify the rooms, dimensions, doors, windows and fixtures. Then account for the parts a floor plan usually does not show, such as the foundation, roof, plumbing, electrical and HVAC.

**v7.1 Final is the main version. v8 is a prototype release.**

[Workflow JSON](Home_Plan_Estimator_v7_1.json) · [Setup](docs/SETUP.md) · [How it works](docs/ARCHITECTURE.md) · [Test results](TEST_REPORT.md) · [Version history](docs/EVOLUTION.md)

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
