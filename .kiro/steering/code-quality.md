---
inclusion: fileMatch
fileMatchPattern: '{projects/ui-kit/src/**,sonar-project.properties}'
name: code-quality
description: Shared component behavior, safe value normalization and SonarCloud evidence
---

# Shared behavior and SonarCloud

## Shared behavior changes

- Extract a cohesive internal helper, base or template only for shared contracts. Let each concrete
  component keep its own selector, child queries, name prefixes and value-accessor providers (for
  example the radio groups under `projects/ui-kit/src/lib/components/radio-group/`). Keep
  implementation helpers out of public barrels.
- Preserve inherited signal inputs/model outputs, projection, validation, disabled/error
  propagation, blur/touched behavior and the DOM a wrapped library requires. Components that wrap
  Ionic may need Emulated encapsulation despite the library's ShadowDom default; state it where used.
- Narrow `unknown` before conversion: unchecked `String(value)` can produce `[object Object]`.
  Share normalization between programmatic writes and events, define per control which values are
  accepted (nullish, primitives) and which are rejected with `TypeError`, and document changes.
- Test every consumer of shared behavior. Rejected values must preserve the current value and avoid
  form callbacks; `writeValue` must not call the registered change callback. Follow
  [AGENTS.md](../../projects/ui-kit/AGENTS.md) for coverage and Angular compilation checks.

## For SonarCloud findings or gate checks only

- Verify the PR, commit and SonarCloud gate. If it already passes, say so first. Distinguish
  new code from overall metrics and gate status from individual issue resolution.
- Before proposing a fix, identify the reported rule or metric, files and affected blocks.
  If analysis is pending or details are unavailable, report the gap. Label independent
  improvements as optional. Do not refactor solely for an unverified finding or force unrelated abstractions.
- Local tests, builds and duplication estimates cannot prove gate status or exact percentages.
  Never suppress findings, add scanner or coverage exclusions, or lower thresholds to pass a gate.
