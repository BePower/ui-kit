# Preserve existing libraries

Masters are already in use. Preserve master/set/slot/property identities:

- Update variants **inside existing sets**. Extracting all children can invalidate the empty set
  and cause `insertChild: node ... does not exist`. Insert only missing variants. Move whole sets
  between pages; for new sets, `combineAsVariants` inserts fresh children itself, once, on the
  destination page.
- Preserve case-sensitive axes/source IDs and the separate sets a component already splits into
  (for example hierarchy variants).
- Existing `slotContentId` bindings remain authoritative after property renames. New variants reuse
  bindings by stable role; invalid existing bindings stop with diagnostics, never silent replacement.
- Do not rewrite unchanged slots, reseed defaults, restore intentionally removed placeholders,
  swap projected components or resize authored content. Update container layout. Slot removal or
  reparenting requires an identity-preserving, idempotent migration and regression coverage.
- `catalog.js` rebuilds tagged docs; personal pages outside them can still lose overrides through
  master updates. Mock success does not prove preservation. Never detach/rebuild consumer instances
  to fix appearance or assume a pilot library is disposable.

## Regression tests

- Mock regressions must model actual API restrictions, empty-set invalidation, stable slot bindings
  and repeat updates. An unchanged rerun creates no masters; avoid hardcoded totals/build hashes.
- Assert IDs/keys/counts/booleans, not cyclic nodes against `null`: formatting failures can OOM.
  Investigate SIGKILL instead of weakening assertions or merely increasing memory.
