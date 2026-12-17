---
inclusion: fileMatch
fileMatchPattern: '{figma-plugin/**,scripts/*figma*,.github/workflows/build-figma-plugin.yml}'
name: figma-plugin
description: Native Figma generator preservation, layout, runtime and deployment invariants
---

# Figma generator invariants

## Sources and identity

- `scripts/figma-inventory.mjs` extracts Angular types, Sass and SVG registries; explicit
  `components.js`/`composition.js` adapters implement native behavior. Reuse Angular contracts and
  foundation values (`UIRow.top/bottom`, for example), not parallel APIs/token lists.
- Edit sources, not `figma-plugin/dist/`. ES2017 output: `code.js`, `ui.html`, `manifest.json`,
  `build-info.json`, `tokens.json`. Source `status.html` needs `/* TOKENS */`; published HTML must
  match embedded `STATUS_HTML`.
- Preserve plugin id `1701629443273972387`; default name `Plenitude On The Road Design System`
  includes the version from `projects/ui-kit/package.json`. `FIGMA_PLUGIN_ID`/`FIGMA_PLUGIN_NAME`
  overrides require an explicitly different target, never an identity-changing repair.
- Build id is truncated SHA-256 of compiled plugin body, not commit/version/archive. Manifest-only
  metadata changes may leave it unchanged. Font family comes from `foundations/base.scss`:
  missing configuration fails build; unavailable Regular/SemiBold fonts fail before document updates.

## Preserve existing libraries

Masters are already in use. Preserve master/set/slot/property identities:

- Update variants **inside existing sets**. Extracting all children can invalidate the empty set
  and cause `insertChild: node ... does not exist` (observed Radio Card failure). Insert only missing
  variants. Move whole sets between pages; for new sets, `combineAsVariants` inserts fresh children
  itself, once, on the destination page.
- Preserve case-sensitive axes/source IDs and separate Radio Card hierarchy sets on `_RadioCard`.
- Existing `slotContentId` bindings remain authoritative after property renames. New variants reuse
  bindings by stable role; invalid existing bindings stop with diagnostics, never silent replacement.
- Do not rewrite unchanged slots, reseed defaults, restore intentionally removed placeholders,
  swap projected components or resize authored content. Update container layout. Slot removal or
  reparenting requires an identity-preserving, idempotent migration and regression coverage.
- `catalog.js` rebuilds tagged docs; personal pages outside them can still lose overrides through
  master updates. Mock success does not prove preservation. Never detach/rebuild consumer instances
  to fix appearance or assume a pilot library is disposable.

## Layout regressions

- Unset `minWidth` with `null`; Figma rejects `0`. Enforce this in the test double.
- Rows: vertical, fixed/fill width, hug height across `gap/top/bottom`. `Columns` owns horizontal
  layout/wrapping. Vertical padding must not widen rows beyond Grid. Radio Card copy fills remaining
  width and hugs wrapped text; exercise narrow grids, one column, long copy and bottom-padding switches.
- Text-button masters hug labels; expanded footers fill width. Center labels, reset legacy
  stretch/grow and prevent hidden custom slots from offsetting text. Test “Scopri di più”.
- `layoutPositioning = 'ABSOLUTE'` only when the parent has auto layout (`layoutMode !== 'NONE'`):
  Figma throws otherwise (`Can only set layoutPositioning = ABSOLUTE if the parent node has
layoutMode !== NONE`, build 40a1430c246f on a Clear search node made from SVG). Set the parent's
  layout first; under a `NONE` parent keep `AUTO` and use x/y. Use the `overlay()` helper; the
  mock rejects the call.
- Never size a variant root with `counterAxisSizingMode = 'FIXED'` from a height read while the
  master is still empty: the root stays taller than its content, centered children drift and
  absolute overlays (e.g. Search "Focus ring" at 4,4) land outside the field. Use `AUTO` (hug)
  unless Figma fixes the height, and test overlay parent, `layoutPositioning` and x/y.

## New components

- Every component exported from `projects/ui-kit/src/lib/components/index.ts` needs an explicit
  adapter in `figma-plugin/components.js`, otherwise every catalog test fails with
  `Exported component has no Figma adapter: <name>` and the component count assertion breaks.
- Build the adapter from the real Figma set (axes, variant list, overlay nodes such as focus
  rings), not from the Angular API alone. Adding a state later inserts variants into the existing
  set; update counts and keep the rerun test (no new masters, no duplicated nodes).
- Focus rule (designer): a focus state is always an OUTER ring, 2px stroke, sticking out 4px per
  side of the tappable area (2px gap + 2px stroke; ring = area + 8, at -4,-4, radius = area radius
  - 4, absolute, hidden by default, bound to a boolean property such as `Close focus`/`Clear
focus`). One constant holds the 4px in the plugin. In Angular: `outline: 2px solid;
outline-offset: 2px` on `:focus-visible` of the tappable element. The Search Field ring follows the
    same rule.
- Search reference (Foundation `EPZunrpuNi85EbwCWbQbSn`, set `4627:756`): axes `Context`, `State`,
  `Field focus` (renamed from `Focus`, in place). Field focus keeps the 1px border and adds a 2px
  ring sibling of the field, 4px outside r12 in both contexts (Figma draws search-page 4px inside;
  the designer asked for outside) with STRETCH constraints. No Hover anywhere: entry has `Pressing`
  (as Default, only the fill turns Background/Grey); only Typing (search-page only) uses a 2px
  border. Disabled exists for entry only. Typing has typed text in Default Grey, a 1x16 caret (a
  static drawing; Angular uses the native caret) and the clear icon inside the field. The search-page
  row is responsive (field FILL, 48 high with vertical padding 0 and CENTER alignment, root hugs it; "Close search" fixed 48x48 with the 24 icon centered); the Close
  focus ring is 56x56 at -4,-4 (r12) around that 48x48 box; Clear focus ring (Typing) is 32x32 at -4,-4 (r8) around the
  24x24 "Clear search" node. A renamed state is migrated in place through `component(id, name,
legacyId)`; a removed state is deleted only when `getInstancesAsync()` is empty.

## Evidence and incidents

- Mock regressions must model actual API restrictions, empty-set invalidation, stable slot bindings
  and repeat updates. An unchanged rerun creates no masters; avoid hardcoded totals/build hashes.
- Assert IDs/keys/counts/booleans, not cyclic nodes against `null`: formatting failures can OOM.
  Investigate SIGKILL instead of weakening assertions or merely increasing memory.
- Native structural acceptance uses a **copy of an existing file**, personal page with
  Page → Grid → two Rows → Col → Radio Card and custom text/slots. Switch bottom padding/variants,
  update twice, inspect content/order/IDs/sizing/clipping/wrapping. Empty-file tests cannot validate
  migration. Without native access, explicitly leave preservation/rendering validation outstanding.
- Record build, phase, operation and node ID; distinguish proven defects from hypotheses. Failed
  runs may leave partial changes: no blind retries or asset deletion. Inspect a copy or recover
  from a previous file version; code fixes cannot restore already-lost user content.

## Deployment

The current `.github/workflows/build-figma-plugin.yml` overrides historical manual-only pilot
claims in `figma-plugin/PUBLISHING.md`:

- PRs build/test/upload; eligible internal PRs auto-publish. Forks/Dependabot skip comments/deploy;
  manual deploy is opt-in on `main`.
- Pinned `figcd@0.0.16` needs files for both `manifest.main` and `manifest.ui`, despite Figma allowing
  embedded UI. Validate both; secret: `FIGMA_WEB_AUTHN_TOKEN`.
- Within shared cross-branch publication concurrency, compare against the **latest successful**
  deployment for that plugin, not any historical matching hash. First recordless run publishes;
  record only success so failures remain retryable. Preserve skip summaries and `deployments: write`.
  Records cannot track out-of-band publishing.
- Plugin publication, execution in a file and design-library publication are separate operations.
  Green deployment does not validate mockups; do not publish externally merely for local testing.
- `Deploy plugin to Figma` failing with `The provided token seem to be no longer valid.` means the
  `FIGMA_WEB_AUTHN_TOKEN` repository secret expired. Code fixes cannot help: a person renews it in
  GitHub → Settings → Secrets → Actions, then the job is re-run. Report the published build id
  from the latest successful deployment (`gh api repos/BePower/ui-kit/deployments`).
- Text inside a field (Search placeholder, "Search page value", input-field value): auto layout,
  width FILL (`layoutGrow = 1`), height HUG (`layoutAlign = 'INHERIT'`, never vertical `STRETCH`,
  `textAutoResize = 'HEIGHT'`, `textAlignVertical = 'CENTER'`), and the parent field has
  `counterAxisAlignItems = 'CENTER'`. A FILL-height text sits at the top. Set layout/grow/align
  before `textAutoResize`. The test double asserts this for every search and input-field variant.
