---
name: prepare-pull-request
description: Prepare, push, open or update a BePower UI Kit PR with its required title, validation evidence and ClickUp links.
---

# Prepare a pull request

## Choose the authorized actions

- Preparation only (the default if no action is specified): validate and return a proposed
  title `CU-<ClickUpId>_<description>` and body with the ClickUp link, applicable Figma references,
  impact, checks and limitations.
  Stop before committing, pushing, opening a PR or writing to ClickUp.
- Commit or push only: perform the requested operation and stop before creating or editing a PR.
- Open or update a PR: perform authorized prerequisites, then create or update only the intended PR.
  Reuse existing authorization. If a necessary write is outside scope, finish local preparation
  and identify the missing permission.
- A ClickUp comment requires explicit authorization even when opening a PR.

## Scope and validation

- Before drafting, inspect `git status --short`. Review staged (`git diff --cached`), unstaged
  (`git diff`) and untracked files separately. Never stage, move, discard or commit work without authorization.
- Compare branch commits (`git log --oneline <base>..HEAD`) and changes (`git diff <base>...HEAD`)
  against the intended base. Flag unrelated changes and overlaps with local edits. Report what
  the branch already includes and which local changes the draft proposes to include.
- Use a feature branch `CU-<ClickUpId>_<short-description>`. Never push to `main`.
- Follow [AGENTS.md](../../../projects/ui-kit/AGENTS.md) for library checks and
  [regenerate-figma-plugin](../regenerate-figma-plugin/SKILL.md) for plugin checks. Documentation-only
  work needs formatting/local-link checks; workflow changes need syntax and decision-path validation.
  Run `git diff --check` and `git diff --cached --check`. Only edit files when changes are in scope.
- For Sonar findings, follow [code-quality](../../steering/code-quality.md). After an authorized
  push, check analysis for that commit; report pending analysis instead of inferring gate success.
- An authorized version bump happens **once per PR** in `projects/ui-kit/package.json`. Inspect
  existing changes first; component additions, rebuilds and follow-up commits do not each need bumps.
- Before assessing publication risk, pushing or opening a PR, read the
  [deployment rules](../regenerate-figma-plugin/references/deployment.md) and
  [current workflow](../../../.github/workflows/build-figma-plugin.yml). Changed files alone
  cannot predict publication. Even a docs-only PR may trigger it. Distinguish eligibility,
  an attempted release and confirmed success.

## Remote actions only when authorized

1. If a push is needed and authorized, use
   `git push -u origin <feature-branch>`. Unrelated local changes may remain. For push only, skip PR mutations.
2. Run `gh pr list --head <branch>` to avoid duplicates. If found, reuse the PR and
   edit only as requested. Otherwise, for creation use `main` with an explicit head,
   provisional title `CU-<ClickUpId>_<description>` and `--body-file <file>` preserving newlines.
   Include ClickUp id/link, relevant Figma references, behavior/API impact, validation and limitations.
3. For a new PR, read the returned number and immediately set `CU-<ClickUpId>_<description> (#<number>)`.
   Validate the final title against this exact regex:

   ```regex
   ^CU-[A-Za-z0-9]+_[^()\r\n]+[^\S\r\n]\(#\d+\)(?:\r?\n|$)
   ```

4. Verify with `gh pr view <number> --json number,title,url,state,headRefName,baseRefName,statusCheckRollup`.

For SAML/SSO failures, inspect `gh auth status` without exposing credentials, authorize using the
GitHub-provided SSO link, then retry `gh repo view`/`gh pr list`. Environment tokens can override
stored credentials; use normal interactive login in the user's terminal, never tokens in commands/logs.

## ClickUp and handoff

Include the task URL/id in GitHub. Only for an authorized backlink, add exactly one ClickUp
task comment via the configured connector with the PR URL and one-line summary; inspect existing
comments to avoid duplicates. Do not change other task fields without explicit authorization.
If an authorized comment cannot be checked or posted, report the backlink pending; do not substitute unapproved raw API
calls or credentials.

- [ ] Distinguish a local draft from a submitted PR. Report branch, commit and actual local/CI checks.
- [ ] For submission, verify the pushed head, final title, PR URL and GitHub → ClickUp link.
- [ ] Report any requested backlink separately, including pending work and limitations.
