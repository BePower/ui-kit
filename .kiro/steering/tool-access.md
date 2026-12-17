---
inclusion: manual
name: tool-access
description: Set up and troubleshoot Figma and ClickUp MCP access for agents working on @bepower/ui-kit
---

# Figma and ClickUp access

Discover available connectors first. Use working integrations as configured. For access errors,
start with **Verify** or **GitHub access** below. Use **Setup from zero** only for a requested
Kiro Crew setup. The failures below were observed with that environment. Never paste a token into chat, the repo or a log; store it only in **Settings → Secrets**.

## Known Kiro Crew failures

Do not retry a known failing configuration unless credentials, permissions or server
configuration have changed.

| Server                                  | Symptom                                                             | Reason                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| `https://mcp.figma.com/mcp`             | `Sign-in unavailable`                                               | Figma admits only OAuth clients it approved                                            |
| `https://mcp.clickup.com/mcp`           | Sign-in blocked: "approval address containing credential-like data" | Kiro Crew hides the OAuth URL; there is no allowlist to bypass it                      |
| Any `secret://` server running unrouted | Figma `403 {"err":"Invalid token"}`                                 | Only the MCP gateway resolves `secret://`; an unrouted server sends the literal string |

`kirocrew secrets authorize` is not needed for either server.

## Setup from zero

1. **Create the tokens** (the owner does this):
   - Figma: Settings → Security → Personal access tokens. Scopes: File content (read), Dev
     resources (read). Usually starts with `figd_`.
   - ClickUp: Settings → Apps → Generate API Token. It can also write; agents use it read-only
     unless a task authorizes writes.
2. **Store them** in Settings → Secrets → Add secret → Secret, single line, no trailing space:
   `FIGMA_API_KEY` and `CLICKUP_API_TOKEN`.
3. **Add the servers** on MCP Servers (Add Custom), pinned versions:

   ```json
   {
     "figma-token": {
       "command": "npx",
       "args": ["-y", "figma-developer-mcp@0.13.2", "--stdio"],
       "env": { "FIGMA_API_KEY": "secret://FIGMA_API_KEY" }
     },
     "clickup-token": {
       "command": "npx",
       "args": ["-y", "clickup-mcp-server@1.12.0"],
       "env": { "CLICKUP_API_TOKEN": "secret://CLICKUP_API_TOKEN" }
     }
   }
   ```

   `figma-developer-mcp` is [Figma-Context-MCP](https://github.com/GLips/Figma-Context-MCP); it
   sends the key as `X-Figma-Token`. `clickup-mcp-server` is MIT
   ([source](https://github.com/nsxdavid/clickup-mcp-server)).

4. **Route them through the gateway**: MCP Servers → Sharing → turn on **Share** for each server
   and approve its launch. Without this, `secret://` is not resolved.
5. **Restart Kiro Crew.** An approval reaches new chats only after the gateway restarts.
6. **Give them to the Bot's worker**: the Bot requests both servers (Dynamic capabilities on, one
   card to approve). Running chats keep their old tools; start a new one.
7. **Remove the unused OAuth rows** (`figma`, `clickup`) with Uninstall, so agents do not pick them.

## Verify

- Figma: `get_figma_data` with `fileKey` and `nodeId` from the URL
  (`figma.com/<design|board>/<fileKey>/...?node-id=79-693` → `nodeId` `79:693`). FigJam boards work.
- ClickUp: `get_task_details` with the id from `app.clickup.com/t/<team>/<taskId>`.
- Record the error after redacting credentials. `403 Invalid token` while `curl` to
  `https://api.figma.com/v1/me` works means step 4 or 5 is missing, not a bad token.
- A running Bot chat does not get new servers: the Bot's worker receives `figma-token` and
  `clickup-token` only after the capability request is approved. Delegate reads only when authorized.

## GitHub access (push and PRs)

| Symptom                                                             | Cause                                                          | Fix (owner)                                                                                                                   |
| ------------------------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `git push`: `organization has enabled or enforced SAML SSO`         | SSH key not authorized for BePower                             | GitHub → Settings → SSH keys → Configure SSO → Authorize BePower                                                              |
| `gh: command not found`                                             | GitHub CLI not installed; agents may be unable to install it   | The owner installs GitHub CLI from [cli.github.com](https://cli.github.com)                                                   |
| Owner's `gh` works, agent's says `not logged into any GitHub hosts` | Owner's shell uses `GITHUB_TOKEN`, which agents do not inherit | `env -u GITHUB_TOKEN gh auth login --hostname github.com --git-protocol ssh --web` (stored in keyring), authorize BePower SSO |

Check availability with `command -v gh` before relying on GitHub CLI.
Never ask for tokens in chat, and check `gh pr list --head <branch>` before creating a PR.
