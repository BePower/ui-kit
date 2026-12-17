---
name: regenerate-figma-plugin
description: Build, troubleshoot and validate the repository-to-Figma plugin, adapters, native updates and deployment workflow; not Figma-to-Angular implementation.
---

# Regenerate the Figma plugin

Generate native assets from repository sources. Do not read Code Layers or change Angular just to regenerate.
Before editing or running the plugin, open the [required reading table](../../steering/figma-plugin.md)
and read all matching references. Recheck the table if scope changes. Paths start at workspace root.

1. Inspect status, affected source/tests and reported evidence; preserve existing changes.
   Distinguish Angular contract, adapter, build/publisher and native lifecycle failures. Read
   [library rules](../../../projects/ui-kit/AGENTS.md) for Angular edits; inspect build scripts or
   workflow when affected. Use connected Figma tools only with their required skills.
2. Install dependencies only if needed, using `.nvmrc` and root lockfile. Changed SVG sources may
   require `npm run icons:import` or `npm run pictograms:import`; inspect generated diffs.
3. For plugin changes run `node --test figma-plugin/plugin.test.mjs`. It builds the bundle and
   tests a simulated API. Revalidate after further source changes. For a build-only request
   with unchanged sources use `node scripts/build-figma-plugin.mjs`. Inspect manifest, build-info and required
   artifacts against the steering. Format touched files and run `git diff --check`.
4. For workflow edits, validate YAML, shell/JS and mocked decisions: initial publish, equal/different
   hashes, latest-success selection, pagination and failed-deploy retry. Exercise pinned publisher
   compatibility with mocked network calls where possible; no real release for local verification.
5. Only with authorization and access, perform native acceptance on a copy of an existing file.
   For lost content, distinguish regenerated docs from propagated master changes. Local tests do
   not simulate Figma override propagation/layout; report native checks outstanding if unavailable.

## Regression diagnosis

Before proposing a fix:

1. Trace the affected execution path.
2. Identify existing safeguards and regression tests.
3. Explain when the failure could bypass those safeguards.
4. Separate confirmed defects from hypotheses. Rank hypotheses only when evidence supports the order.
5. Identify gaps in test coverage before adding tests.

## Local delivery

For requested local delivery, import `figma-plugin/dist/manifest.json` in Figma Desktop Design mode with edit
access and configured fonts (currently Source Sans 3 Regular/SemiBold). Match the plugin status
build id to `build-info.json`. Executing the plugin and publishing its design library are separate.
Internal PR pushes can publish before merge; respect authorized scope. Version bumps require
release authorization and happen once per PR, not once per rebuild.

## Completion

- [ ] Report behavior changed, actual build id if built, artifact checks and test results.
- [ ] Distinguish deployment run, skipped or unattempted from execution in a file.
- [ ] Report native validation separately. Local tests cannot certify consumer mockup preservation.
