# Deployment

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
