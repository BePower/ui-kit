---
inclusion: always
---

# BePower Design System

The repository is authoritative for `@bepower/ui-kit`. Figma design decisions become public
contracts, components, tests, stories and docs; the plugin generates native Figma assets from
repository sources, without reading Code Layers or modifying Angular.

Before library work, read [AGENTS.md](../../projects/ui-kit/AGENTS.md): it owns implementation,
setup, verification and workspace-safety rules. Preserve existing work. Ask only about unresolved
API/UX decisions or breaking changes; respect decisions already authorized. Reply in the user's
language and explain design-system tradeoffs.

Load only the guidance relevant to the task:

| Task                                         | Guidance                                                              |
| -------------------------------------------- | --------------------------------------------------------------------- |
| Figma → Angular or public component changes  | [figma-to-component](../skills/figma-to-component/SKILL.md)           |
| Component, story or visible UI accessibility | [a11y-checklist](../skills/a11y-checklist/SKILL.md)                   |
| Plugin generation, layout, updates or CI     | [regenerate-figma-plugin](../skills/regenerate-figma-plugin/SKILL.md) |
| Requested PR preparation/submission          | [prepare-pull-request](../skills/prepare-pull-request/SKILL.md)       |
| Shared behavior or SonarCloud findings       | [code-quality](code-quality.md)                                       |
| Storybook authoring/configuration            | [storybook](storybook.md)                                             |
| Figma/ClickUp MCP setup or access failures   | [tool-access](tool-access.md)                                         |

## Lessons learned

- Work directly in the repository checkout on a feature branch. Do not create git worktrees, and
  tell delegated agents the same.
- Never write machine-local references (absolute paths, home folders, usernames, local tool
  locations, scratch files) into tracked files, PR text or ClickUp. Use repository-relative paths
  and generic commands.
- Read every Figma variant of a component (Default, Hover, Focus, Disabled, Error, Filled, per
  context) with `get_figma_data` before styling it. Do not infer a state from its name; record the
  values (tokens, border width, ring offset/radius) in the handover. Missing states in Figma are
  reported as derived, not invented silently.
- A new public export needs its Figma plugin adapter in the same PR, or `Build Figma plugin` fails
  with `Exported component has no Figma adapter: <name>` (see [figma-plugin](figma-plugin.md)).
- Report only what was read live in this turn (PR, checks, deploys); unverified rendering stays
  listed as outstanding.

Load required tool-specific skills before Figma calls. Discover optional tools/skills rather than
assuming availability; delegate only when authorized. Continue local work if tools are unavailable
and report the limit. Mock tests do not establish native rendering or preservation of Figma overrides.

Implementation alone does not authorize pushing, publishing, version changes or Figma writes.
Regenerate/realign Figma when requested. Internal PR pushes can publish the plugin automatically;
consult the current workflow before pushing.
