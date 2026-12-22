# dsh-fishpond-subagent-codex

<p align="center"><img src="icon.svg" alt="Fishpond Codex subagent logo" width="96" /></p>

<p align="center"><img src="https://img.shields.io/badge/DSH-0.3.0--rc.4-blue?style=flat" alt="DSH" /> <img src="https://img.shields.io/badge/Node.js-24%2B-3c873a?style=flat" alt="Node.js" /> <img src="https://img.shields.io/badge/provider-fishpond--codex-6b46c1?style=flat" alt="Provider" /> <img src="https://img.shields.io/badge/license-MIT-green?style=flat" alt="License" /></p>

<p align="center"><a href="README.md">English</a> | <a href="README.zh-CN.md">简体中文</a></p>

一个用于 DeepSeek Harness 的本地一次性 Codex 子智能体，基于 [`@deepseek-ai/dsh-subagent-codex@0.3.0-rc.4`](https://www.npmjs.com/package/@deepseek-ai/dsh-subagent-codex/v/0.3.0-rc.4) 二次开发（MIT）。它通过 `codex app-server --stdio` 调用系统 Codex CLI，注册 provider `fishpond-codex` 和工具 `subagent_codex`（`maxDepth: provider-managed`）。

## 前置条件

- Node.js 24+、npm、DSH `0.3.0-rc.4`。
- 启动 DSH 的环境能找到已登录的系统 `codex`（目标版本 `0.179.0`）；可用模型取决于本机 CLI 和账号权限。

## 构建与安装

```sh
npm install --no-package-lock --ignore-scripts
npm run check   # typecheck、测试、构建 -> lib/index.js
```

通过 DSH 插件管理器添加构建目录，或执行 `dsh plugin --profile <名称> add <插件目录绝对路径>`。测试使用模拟 app-server，不需要登录或调用模型。

## 配置

沿用 DSH 的环境清理和 Codex 原生认证/配置（包括 `HOME`、`CODEX_HOME`，通常为 `~/.codex/config.toml`）。可用宿主环境变量或插件 `config.env` 设置 `DSH_FISHPOND_SUBAGENT_CODEX_BIN` 选择可信的 Codex 可执行文件；显式配置无效时直接失败，不回退。

```yaml
- id: fishpond-subagent-codex
  config:
    model: gpt-6.3-astra          # 省略则使用 CLI 默认模型
    permissionMode: never         # 默认；可选 approve-for-me / dangerously-bypass-approvals-and-sandbox
```

`dangerously-bypass-approvals-and-sandbox` 会关闭沙箱。除非明确信任任务，否则保持默认 `never`。

## 行为与限制

- 每次调用创建全新的临时 Codex 线程，只接受文本任务，不支持续跑或人工审批，也不会追加权限；交互式或未知权限请求会终止任务。
- 本插件只提供一次性执行。工作树隔离、路径租约和 Gate 验收仍由 `dsh-fishpond` 管理。

## 许可证

MIT，上游版权与归属见 [LICENSE](LICENSE)。
