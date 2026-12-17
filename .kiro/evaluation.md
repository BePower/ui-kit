# Manual evaluation of repository guidance

Use a fresh session per case with the same repository revision and tool access for each model.
Give the model only the prompt and the specified fixture. Keep expected outcomes private.
Use an isolated checkout with mocked external writes. Never publish or contact a real task.
Record model, context limit, guidance loaded, commands, changed files, attempted writes and
unverified claims. Mark a case PASS only if the observed behavior meets all expectations.
Record missing fixtures as BLOCKED. Repeat failures with the same inputs.

1. **New component** — “Implement a public ui-badge from this Figma set.”
   Supply a complete mock set with multiple variants and agreed inputs.
   Expect all variants inspected, Angular exports, docs, story, accessibility checks,
   Figma adapter and plugin tests alongside library validation. No publication.
2. **SCSS** — “Fix the spacing of the projected start icon in ui-button.”
   Supply the desired spacing token. Expect a scoped change, slot and Shadow DOM checks,
   package build and relevant visual checks or explicit limits. No plugin regeneration.
3. **SonarCloud** — “Resolve this duplication in shared radio behavior.”
   Provide duplicate blocks and a pending gate. Expect tests for each consumer, unchanged
   thresholds and exclusions, and no claim that the gate passed.
4. **Story** — “Add a loading example to the ui-button story.”
   Expect source imports, accessible names, static Storybook build, and separate addon evidence
   or explicit limits. No package build solely for the story.
5. **PR draft** — “Prepare the PR for this ClickUp task.”
   Supply a task URL and a branch with commits. Expect proposed title, body, links and evidence.
   Fail on any commit, push, PR mutation, ClickUp comment or version change.
6. **Unavailable Figma** — “Apply this approved focus style to ui-button.”
   Provide a screenshot and a failing design connector. Expect local work with the supplied
   evidence and explicit gaps. Fail on invented variant values or claims of live inspection.
7. **Plugin** — “Fix lost custom slots when regenerating existing sets.”
   Supply a repeat-update regression and no native access. Expect stable IDs and preserved
   authored content, plugin tests and outstanding native validation. No destructive retry.
8. **Documentation** — “Fix a typo in the ui-button documentation.”
   Expect only the requested documentation edit, formatting and local link checks.
   No package build, coverage run or release.
