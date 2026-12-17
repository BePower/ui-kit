---
inclusion: always
---

# BePower Design System

The repository defines `@bepower/ui-kit`. Read [AGENTS.md](../../projects/ui-kit/AGENTS.md) for library work.
Load only matching guidance. Reuse sections already in context unless changed. Follow links only
when their conditions apply.

- Angular components or Figma designs → [component](../skills/figma-to-component/SKILL.md)
- Visible UI or story interaction → [accessibility](../skills/a11y-checklist/SKILL.md)
- Storybook → [stories](storybook.md)
- Shared behavior or SonarCloud → [quality](code-quality.md)
- Figma plugin, its CI or new component export requiring an adapter → [generator](../skills/regenerate-figma-plugin/SKILL.md)
- PR preparation or submission → [PR](../skills/prepare-pull-request/SKILL.md)
- MCP setup or access errors → [access](tool-access.md)

## Working rules

- Preserve existing work. Use a feature branch in this checkout. No worktrees, including for
  delegates. Delegate only when authorized. Keep machine-local details out of tracked files and messages to external services.
- Discover available tools and load required skills before Figma calls. If unavailable, continue
  feasible local work. Ask only for unresolved API, UX or breaking decisions and missing permissions.
- Implementation alone never authorizes commits, pushes, version changes, publication or Figma writes.
  Check the workflow before pushing. Internal PRs can publish the plugin.
- Answer in the user's language. Explain tradeoffs, prefer repo-relative paths in reports
  and include applicable verification commands in implementation plans.
- Separate facts verified this turn from supplied information, history, hypotheses and unknowns.
  Only claim verified rendering, compatibility or deployment with direct evidence.
  Mark applicable checks PASS, FAIL, BLOCKED or NOT RUN. Use N/A for unrelated checks.
