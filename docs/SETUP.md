# Setup and demonstration

## Import and credentials

1. Import the root `Home_Plan_Estimator_v7_1.json`. Keep any existing working workflow as a backup.
2. In **Vision Reader - Gemini** and **Visual Verification - Gemini**, select your saved Google Gemini / Google PaLM API credential. Preserve the existing `Predefined Credential Type` / `googlePalmApi` configuration.
3. In **Model - Scope**, **Model - Pricing** and **Model - Review**, select your compatible saved OpenAI or gateway credential using the configuration that worked in your own instance.
4. Keep the existing model selections: `gemini-3.1-flash-lite` for visual reading and `gpt-5.4-mini` for all three agents. This repository preserves those identifiers; it does not guarantee provider availability or included credits.
5. Save, open **Upload Home Plan**, start the test execution/listener and open its **Test URL**. Upload one clear plan file, submit the form and wait for the final PDF.
6. For a persistent production URL, publish the workflow in your own instance. Keep the form response/download behavior intact.

Public JSON exports contain no account credential bindings, instance IDs or pinned execution data. No API keys are bundled.

## Form choices

| Field | Behavior |
| --- | --- |
| Plan file | One JPG, PNG or PDF; maximum 12 MB and five relevant PDF pages. |
| Project name | Appears in the report and output filename. |
| Location / ZIP | Descriptive label; does not automatically change rates. |
| Finish level | Economy, Standard or Upgraded; affects designated finish-sensitive entries. |
| Foundation | Follow drawing, Slab, Crawlspace or Basement. Basement is a foundation allowance, not an extra finished residential floor. |
| Known floor area | Optional override, 400–5,000 SF. Existing geometry remains visible and inconsistencies are flagged. |
| Preferences / revision notes | Supported material preferences; unsupported requests should remain flagged. |
| Project ID | Reuse only for revisions to the same house. Use a different ID for a different project. |

## Demonstrate memory

Submit the same house twice in the same imported workflow and running n8n instance, using the same Project ID, such as `45`. Change Standard to Upgraded or select a supported foundation override. Inspect current totals, the Review Agent's memory input and the PDF memory note.

The namespace is `home-budget:<workflow id>:<project id>` and the configured window is 2. A fresh import has a different workflow ID, so previous memory does not transfer. Simple Memory is temporary and deployment-dependent; it is not a durable estimate-history store. Do not reuse an ID for unrelated houses.

The current execution's quantities, pricing and audit always take precedence. If the Review Agent skips `Estimate_Audit`, finalization checks the current deterministic audit, records a fallback and requires review. Corrupted totals or invalid review JSON still stop the run.

## Suggested demonstration sequence

- Explain the business objective, supported scope and difference between a preliminary budget and a contractor quote.
- Show the form and original plan, then the first visual response and second-pass inventory/corrections.
- Expand each agent's prompt and actual tool input/output.
- Show quantity formulas, catalog mapping, cents-based totals and the coverage audit.
- Demonstrate the same-project revision and the memory boundary.
- Download the final PDF and inspect assumptions, unverified scope, source notes and exclusions.

Use real live executions when demonstrating model reasoning. The synthetic replay workflows under `tests/generated/` are development fixtures and are explicitly separate from the production workflow.
