# Development rules for @bepower/ui-kit

These rules cover `projects/ui-kit/**` for all contributors and tools. Load this file explicitly
if needed and read any more specific `AGENTS.md` before editing. Explicit task instructions
override defaults. Report material exceptions. Keep conventions versioned here and independent
of private chats, personal settings and local paths.

## Before editing

- Inspect `git status --short`, affected source, tests and stories. Preserve existing work,
  including staged and untracked files. Follow local patterns within scope. Ask about unresolved
  public API or UX decisions.
- Read only relevant sections. For components check `docs/components/ui-<name>.md` if present
  and the [UI Elements Guide](docs/ui-elements.md) for styling, Shadow DOM, typography, slots
  or radio encapsulation. For new components read its default pattern and new element checklist.
- Check the [library README](README.md) for new components, imports or package requirements.
  Use the [workspace README](../../README.md) for setup as needed. Verify commands against config.
- For shared work, assign file ownership, coordinate shared edits and review the combined diff.
  Each contributor must read these rules.

## Public contracts

Paths below are relative to `projects/ui-kit` unless marked as workspace paths.

- Keep components in `src/lib/components/<name>/ui-<name>.ts` with `.scss` and `.spec.ts`.
  Keep types local until shared. Use `src/lib/interfaces` for shared types and `src/lib/services`
  for shared runtime behavior. Exclude app logic and API calls.
- Flag breaking changes to inputs, defaults, outputs, slots, exported types, accessibility and
  Sass entry points. Export public types and components via their barrels and `src/public-api.ts`.
  Align docs, `package.json` Sass exports and `ng-package.json` assets with implementation.
- Each new component in `src/lib/components/index.ts` needs a Figma adapter in workspace
  `figma-plugin/components.js` and regression tests in the same PR. Type-only exports are exempt.
- Update component docs for API or behavior changes. Update the library README and UI Elements
  Guide for new public components or authoring rules. Cover public variants and interactions
  in `stories/ui-<name>.stories.ts`. Storybook imports sources directly.

## Components and accessibility

- Follow `ui-button` where applicable. Default to standalone Angular, `ui-` selectors, `UI` classes,
  `ViewEncapsulation.ShadowDom` and `ChangeDetectionStrategy.OnPush`. Use `input()`,
  `booleanAttribute` and `computed()`. Keep state in TypeScript and presentation in component SCSS.
  Preserve strict typing without suppressions.
- Keep public APIs small. For visual changes, reuse existing variants and foundation tokens
  first. Prefer extending named variants or sizes before adding styling hooks.
- Documented CSS custom properties, exposed parts and other styling hooks are public contracts.
  Do not bypass design rules with unrestricted overrides through inputs, CSS properties or
  `::part`. Token defaults alone cannot constrain consumer overrides.
- When extending visual customization, check contrast, focus visibility and target size
  across applicable interaction states.
- Import only needed standalone Ionic primitives. Use public inputs, supported CSS custom
  properties and exposed `::part` targets. Never reach through private shadow DOM. Include
  `root.shadow-root` on Ionic wrapper hosts for color mapping.
- Reuse tokens and mixins from `src/lib/foundations` before adding literals. Put shared styles
  there and document-level rules in `src/lib/foundations/base.scss`. Consumers import
  `@bepower/ui-kit/base` after Ionic globals.
- Clean up subscriptions, listeners, observers and overlays. Preserve browser and native-plugin fallbacks.
- Keep semantic headings, paragraphs and controls. Never use `display: contents` on semantic typography.
  Accept consumer labels without embedding app copy or adding a translation system.
- Check names, keyboard, visible focus, disabled/loading states and overlay focus restoration.
  For layout, check narrow/wide screens, long content, scrolling and safe areas as relevant.
  Unit tests alone cannot verify rendering or screen-reader behavior.

## Verification

Run commands from the workspace root, two levels up. Run `nvm use` for `.nvmrc`.
Follow root `package.json#packageManager` and the lockfile. Install with `npm ci` only when needed.

Apply every matching check. For documentation alone, check only formatting and local links.

- Runtime changes — add regressions for behavior, errors and interactions. Run
  `npm test -- projects/ui-kit/src/lib/components/button/ui-button.spec.ts` with the affected
  spec substituted, then `npm run test:coverage` and `npm run test:typecheck` before handoff.
  `npm test` runs the full suite without coverage.
- Components, API or Sass — run `npm run build`. It writes workspace `dist/ui-kit`, which may
  be linked to a consumer. Avoid watch builds when linked output must stay stable.
- New component export or plugin source change — run `node --test figma-plugin/plugin.test.mjs`.
- Stories or `.storybook` config — run `npm run storybook:build`. Use `npm run storybook`
  for interaction. Storybook runs without a package build.
- Workspace `icons/` SVGs — first read the [icon guide](src/lib/components/icon/IMPORTING_ICONS.md).
  Run `npm run icons:import` and inspect the generated diff.
- All edits — run `./node_modules/.bin/prettier --check <changed-files>`.
  Format only affected files. Never format the entire repository.

Tests must never depend on `dist/ui-kit`. Vitest, Angular TestBed and jsdom run against
sources in memory. Reuse workspace
`testing/helpers.ts` and `testing/setup.ts`. Preserve the 100% thresholds for measured runtime code
in `vitest.config.mts`. Never hide gaps with exclusions or weaker configuration.

## Safety and handoff

- Never hand-edit `dist`, `coverage`, `storybook-static`, installed dependencies or generated icons.
  Keep credentials out of commits and logs.
- Publish, deploy, change versions or rewrite history only when authorized.
  Ordinary development does not authorize package publication.
- Review the diff. Report changed behavior, consumer impact, actual checks, blockers and
  outstanding browser or native validation. Update this file when conventions change.
