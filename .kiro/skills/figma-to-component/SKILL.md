---
name: figma-to-component
description: Implement Figma designs or change public Angular/Ionic components in @bepower/ui-kit, including API, styles, stories, docs and exports.
---

# Angular component changes

1. Follow [library rules](../../../projects/ui-kit/AGENTS.md). Inspect status, affected source,
   tests and stories. Paths below are relative to `projects/ui-kit` unless stated otherwise.
2. For Figma input, load the available design-to-code guidance before calls. Read every variant
   in each relevant context (including hover, focus, disabled, error and filled where present).
   Use `get_figma_data` or equivalent design context, metadata, variables and screenshots.
   Map tokens to foundations. Record borders, ring offsets and radii. Never infer styling from
   state names. If access fails, use supplied specs or screenshots and flag derived or unverified states.
3. Check inputs, defaults, outputs, slots, exported types and accessibility. Ask only about
   unresolved API/UX decisions or breaking changes outside existing authorization.
4. Change only affected TS, SCSS, specs, stories, docs and exports. For shared behavior use
   [quality rules](../../steering/code-quality.md). For stories use [Storybook](../../steering/storybook.md).
   For visible or interactive changes apply [accessibility checks](../a11y-checklist/SKILL.md).

## Before proposing a breaking change

- Inspect the implementation, tests, stories and docs. Search the repository for consumers
  of the affected contract. Trace behavior and accessibility dependencies.
- For Angular renames, inspect and adapt the generator mapping. Preserve Figma axis names,
  property names and identities by default. Migrate the native contract only when explicitly
  requested or independently justified.
- For input migrations, distinguish omitted inputs from explicit values, including values equal
  to the default. Define precedence and conflict handling at initialization and on later updates.
  Specify backward compatibility and migration steps. Set a deprecation period only by existing
  policy or explicit decision.

## Every new public component

Include all of these in the same PR:

- Component documentation and a Storybook story.
- [Library README](../../../projects/ui-kit/README.md) and [UI Elements Guide](../../../projects/ui-kit/docs/ui-elements.md) updates, even when authoring rules stay the same.
- An export in `src/lib/components/index.ts`.
- A Figma adapter and regression tests.

Check the resulting exports. Edit `src/public-api.ts` only if its existing barrel exports
do not expose the new public API.

## Figma plugin support

- Before planning or implementing any new adapter, read and apply both
  [layout](../regenerate-figma-plugin/references/layout.md) and
  [preservation](../regenerate-figma-plugin/references/preservation.md).
- For new adapters, follow [generator checks](../regenerate-figma-plugin/SKILL.md) and run
  `node --test figma-plugin/plugin.test.mjs` from the workspace root after implementation.
  The build alone cannot verify adapter coverage.
- For existing components, use generator checks when changing plugin support. Optional content
  with incompatible hierarchies may need separate sets. Preserve existing identities.
- Native Figma writes, pushes and publication require authorization.

## Completion

- [ ] Check the public contract, accessibility, docs, stories and applicable exports.
- [ ] Run the library checks for each change type and plugin tests when required.
- [ ] Review formatting and diff. Report consumer impact, evidence and outstanding checks.
