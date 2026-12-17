---
inclusion: fileMatch
fileMatchPattern: '{figma-plugin/**,scripts/*figma*,.github/workflows/build-figma-plugin.yml}'
name: figma-plugin
description: Native Figma generator preservation, layout, runtime and deployment invariants
---

# Figma generator invariants

## Required reading before work

Before editing or running the operation, read **all matching rows** and their linked files.
New adapters need both layout and preservation. A local build alone needs no references.

| Task                                                                  | Read                                                                               |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Adapters, variants, fields, sizing, positioning, focus rings          | [Layout](../skills/regenerate-figma-plugin/references/layout.md)                   |
| Generator edits, adapters, variants, sets, masters, slots, properties | [Preservation](../skills/regenerate-figma-plugin/references/preservation.md)       |
| Native checks or lost content                                         | [Native checks](../skills/regenerate-figma-plugin/references/native-validation.md) |
| Plugin CI, publishing or deployment failures                          | [Deployment](../skills/regenerate-figma-plugin/references/deployment.md)           |

Preserve identities and authored content. Mocks cannot prove rendering or override preservation.
Internal PRs can auto-publish. Authorize Figma writes and library publication separately.

## Sources and identity

- `scripts/figma-inventory.mjs` extracts Angular types, Sass and SVG registries. Reuse contracts
  and foundations in `components.js` and `composition.js`. Each new component exported from
  `projects/ui-kit/src/lib/components/index.ts` needs a `figma-plugin/components.js` adapter
  in the same PR. Update counts and rerun catalog tests to catch missing adapters.
- Edit sources only. ES2017 output in `figma-plugin/dist/` includes `code.js`, `ui.html`,
  `manifest.json`, `build-info.json` and `tokens.json`. Keep `/* TOKENS */` in `status.html`
  and published HTML identical to embedded `STATUS_HTML`.
- Keep id `1701629443273972387` and name `Plenitude On The Road Design System` with the
  `projects/ui-kit/package.json` version. Override `FIGMA_PLUGIN_ID` or `FIGMA_PLUGIN_NAME`
  only for a deliberately different target.
- The build id hashes the compiled body (truncated SHA-256). Manifest changes alone may leave
  it unchanged. Missing font configuration in `foundations/base.scss` fails the build.
  Missing Regular/SemiBold fonts must stop execution before document edits.
