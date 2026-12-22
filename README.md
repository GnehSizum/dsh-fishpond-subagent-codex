# dsh-fishpond-subagent-codex

<p align="center"><img src="icon.svg" alt="Fishpond Codex subagent logo" width="96" /></p>

<p align="center"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.4-blue?style=flat" alt="DSH" /> <img src="https://img.shields.io/badge/Node.js-24%2B-3c873a?style=flat" alt="Node.js" /> <img src="https://img.shields.io/badge/provider-fishpond--codex-6b46c1?style=flat" alt="Provider" /> <img src="https://img.shields.io/badge/license-MIT-green?style=flat" alt="License" /></p>

<p align="center"><a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a></p>

A local one-shot Codex subagent for [DeepSeek Harness](https://github.com/deepseek-ai/dsh), derived from [`@deepseek-ai/dsh-subagent-codex@0.3.0-rc.4`](https://www.npmjs.com/package/@deepseek-ai/dsh-subagent-codex/v/0.3.0-rc.4) (MIT). It uses the system Codex CLI via `codex app-server --stdio` and registers provider `fishpond-codex` with tool `subagent_codex` (`maxDepth: provider-managed`).

## Requirements

- Node.js 24+, npm, and DSH `0.3.0-rc.4`.
- A logged-in system `codex` CLI on `PATH` (target `0.179.0`). Model availability depends on the local CLI and account.

## Build and install

```sh
npm install --no-package-lock --ignore-scripts
npm run check   # typecheck, tests, build -> lib/index.js
```

Add the built directory with the DSH plugin manager, or run `dsh plugin --profile <name> add <absolute-plugin-path>`. Tests use a fake app-server and need no login or model call.

## Configuration

The host environment and Codex native auth/config are preserved (including `HOME`, `CODEX_HOME`, and normally `~/.codex/config.toml`). Set `DSH_FISHPOND_SUBAGENT_CODEX_BIN` in the host environment or plugin `config.env` to select a trusted Codex executable. An invalid explicit path fails closed.

```yaml
- id: fishpond-subagent-codex
  config:
    model: gpt-6.3-astra          # omitted: use CLI default
    permissionMode: never         # default; or approve-for-me / dangerously-bypass-approvals-and-sandbox
```

`dangerously-bypass-approvals-and-sandbox` disables the sandbox. Keep the default `never` unless you explicitly trust the task.

## Behavior and limits

- Each call starts a fresh ephemeral Codex thread and accepts text only; no resume, no manual approvals, and no interactive escalation. Unknown or interactive permission requests terminate the task.
- This plugin only provides one-shot execution. Worktree isolation, path leases, and Gate checks remain managed by `dsh-fishpond`.

## License

MIT. See [LICENSE](LICENSE) for upstream attribution.
