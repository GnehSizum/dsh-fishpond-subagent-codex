# dsh-fleet-subagent-codex

基于 DeepSeek 官方 [`@deepseek-ai/dsh-subagent-codex@0.3.0-rc.4`](https://www.npmjs.com/package/@deepseek-ai/dsh-subagent-codex/v/0.3.0-rc.4) 二次开发的本地插件，沿用 [MIT 许可和 DeepSeek 版权声明](LICENSE)。

本版移除了上游内置的 `@openai/codex@0.153.4`，改用系统 Codex CLI（目标版本 `0.179.0`）执行 `codex app-server --stdio`。这样可使用新版 CLI 支持的 `gpt-6.3-astra`，实际可用模型取决于本机配置和账号权限。默认 provider 为 `fleet-codex`，工具仍叫 `subagent_codex`。同一 profile 中只启用一个同名工具，避免与官方工具重复注册。

## 构建与安装

使用 Node.js 24 或更高版本、npm 和 DSH `0.3.0-rc.4`。在源码根目录运行以下命令。

```sh
npm install --no-package-lock --ignore-scripts
npm run check
```

`check` 依次运行类型检查、Vitest 和构建，生成 `lib/index.js`。测试在 POSIX 环境中使用临时脚本模拟 app-server，无需登录或调用模型。

实际使用前，确保启动 DSH 的环境能找到已登录的系统 Codex。在 DSH 插件管理器中添加已构建的目录，或执行 `dsh plugin --profile <名称> add <插件目录绝对路径>`。自带的 [Cordis 补丁](cordis.patch.yml) 会注册 provider 和工具，委派深度使用 `provider-managed`。

## 配置与限制

- 默认通过 DSH 子进程服务从 `PATH` 查找 `codex`。可将启动 DSH 时的 `DSH_FLEET_SUBAGENT_CODEX_BIN` 设为可信可执行文件的绝对路径。插件的 `config.env` 同名项优先。指定项无效或不可执行时启动失败，不回退到其他程序。
- 保留 DSH 的环境清理和 Codex 原生认证。默认沿用 `HOME`、`CODEX_HOME` 与原生配置（通常为 `~/.codex/config.toml`）。省略 `model` 时不向 `thread/start` 传模型。若要固定模型，可在 profile 的 `cordis.patch.yml` 中覆盖插件行。

  ```yaml
  - id: fleet-subagent-codex
    config:
      model: gpt-6.3-astra
      permissionMode: never
  ```

- 每次调用创建一个临时线程，只接收文本任务，不支持续跑或人工审批。默认 `never`，另保留上游的 `approve-for-me` 和 `dangerously-bypass-approvals-and-sandbox`，后者会关闭沙箱。遇到交互式授权请求不会追加权限，未知请求会终止任务。
- 插件只提供一次性 Codex 执行。工单工作树隔离、路径租约和 Gate 验证仍由 `dsh-fleet` 管理。
