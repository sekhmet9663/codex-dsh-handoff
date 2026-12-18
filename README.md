# Codex ↔ DeepSeek Harness 交接（codex-dsh-handoff）

让 **Codex 做规划与审阅，DeepSeek Harness（DSH）做实施** 的本地交接层：Codex 通过 `dsh` MCP 把自包含任务简报交给真实的 DSH 会话，DSH 用自己独立的模型、工具和 Agent Teams 执行；Codex++ 输入框上方会显示交接 HUD，并可直接切换下游的供应商、模型和思考强度。

> 当前版本：**dsh-handoff 0.2.2**（Codex++ 用户脚本） · 可选 DSH 任务树 **dsh-handoff-tasks 0.1.0**  
> 实测环境：Windows 11 · Codex++ 2.9.13 · Codex App 26.1212.5555.0 · DSH Desktop 0.3.0-rc.2 · dsh-as-mcp 0.61.1

![活动交接 HUD](docs/screenshots/hud-active.png)

没有 DSH 交接时，它会收起为一行 `下游待命`，仍可提前选择下游设置：

![下游待命条](docs/screenshots/hud-idle.png)

## 功能

- **两层交接卡片（Codex 输入框上方）**
  - 上层：Codex ↔ DSH 阶段、当前 DSH 任务标题、Step、token、DSH 活跃执行时长、子代理数；底部细进度线保留交接动效。
  - 下层：`下游实施` 供应商（仅当 DSH 返回多个有模型的供应商时显示）、模型、思考强度，以及应用状态与刷新按钮 `↻`。
  - 阶段：`Codex 准备下游简报` → `DSH 执行中` / `DSH 等待回答` → `交接完成`；Codex 审阅/规划时显示 `Codex 规划 / 审阅`。
  - 后端不可用时显示红色 `DSH 交接离线` 条，不再无声消失；每 600ms 刷新一次投影状态。
- **直接调整下游**
  - 上游规划/执行中，在 HUD 里切换供应商、模型、思考强度，会通过 DSH MCP `session_set_model` 应用到当前主交接会话：运行中的回合作用于后续模型调用，空闲会话在下一轮生效。
  - 同时写入 `~/.codex/dsh-handoff-downstream.json` 作为新交接默认。若安装可选的 Codex 指令模板，新交接会按该默认创建会话；不安装时仍可直接操作当前交接会话。
  - 模型目录动态来自 DSH `dsh_info { includeModels: true }`，思考档位来自 DSH profile 中各模型声明的 `reasoningEfforts`；未声明档位的模型显示 `默认（无档位）` 并禁用强度下拉。
- **准确的 DSH 计时**
  - `DSH mm:ss` 是 DSH 的活跃执行时长：`llmMs + toolMs`（运行中的回合再加当前步骤已过时间）。
  - 不再使用 `lastPromptAt → lastMessageAt`：那条会话在 01:28 收到追加 prompt，旧口径会把实际约 53 分钟显示成 11:32；现在显示约 `52:44`（DSH 自身累计值），原始墙钟只保留在 tooltip/调试字段中。
- **DSH 侧交接任务树（可选插件）**
  - 在 DSH 右侧栏按“工作区 → 任务文件夹 → 主会话/子代理”查看交接任务；归档任务仍保留在文件夹树中；不修改 DSH 原生侧栏，不自动归档。
- **升级韧性**
  - Codex++ 用户脚本保存在 `%APPDATA%\Codex++\user_scripts`，不随 Codex++ 安装目录变化而丢失。
  - Codex++ 扩展后端依赖 Node；安装脚本会把 Codex App 自带 Node 复制到稳定的 `%APPDATA%\Codex++\runtime\node.exe`，并将 `CODEX_PLUS_NODE` 指向它。Codex App 升级换运行时 hash 时不再断掉 HUD。

## 工作方式

```text
┌──────────────┐    MCP: workspace_list / session_create / session_rename
│    Codex     │───────────────────────────────────────────────────────────┐
│ 规划 / 审阅   │                                                           ▼
│  Codex++ HUD │◀── 读取 DSH session_projcache（阶段/标题/token/模型/计时） ──┼── DeepSeek Harness
│              │─── dsh_info / session_set_model（HUD 下游选择） ──────────▶│   独立会话/模型/工具
└──────────────┘                                                           │   Agent Teams / 子代理
        │  AGENTS.md / dsh-delegate skill：生成自包含简报                      └───────────┬───────────
        └──────────────── session_prompt(wait:true) ──────────────────────────────────────┘
```

角色约定见 `optional/agent-instructions/`：Codex 负责澄清、规划、审阅与回报；具体文件修改、命令、构建、测试、验证通过 `dsh` MCP 交给 DSH。Codex 只做只读检查，不替 DSH 执行实现。HUD 只读取 DSH 投影缓存；下游选择器额外调用本机 DSH MCP 的 `dsh_info` 与 `session_set_model`，不调用任何模型。

## 前置条件

1. Windows 10/11 x64。
2. 已安装并登录 **Codex App**；已安装 **Codex++ 2.9.13**（其他版本未验证，旧版用户脚本 API 可能不同）。
3. 已安装 **DeepSeek Harness Desktop**（0.3.0-rc.2 上测试），并开启 **dsh-as-mcp**，默认端点为 `http://127.0.0.1:8790/mcp`，令牌文件 `%USERPROFILE%\.dsh\dsh-as-mcp\token`。
4. Codex 已配置 `dsh` MCP server（`~/.codex/config.toml` 的 `[mcp_servers.dsh]`）。示例（**不要提交真实 Bearer token**）：

   ```toml
   [mcp_servers.dsh]
   url = "http://127.0.0.1:8790/mcp"
   http_headers = { Authorization = "Bearer <token from ~/.dsh/dsh-as-mcp/token>" }
   startup_timeout_sec = 30
   tool_timeout_sec = 3600
   default_tools_approval_mode = "approve"
   enabled = true
   ```

   端口不同时，可设置用户环境变量 `DSH_MCP_URL` 后再重启 Codex++；HUD 后端的令牌读取路径为 `%USERPROFILE%\.dsh\dsh-as-mcp\token`。
5. 可选 DSH 任务树需要 DSH `^0.3.0-rc.1`，以及 DSH 的 `dsh plugin`（pnpm）可用。

## 安装

### 方式 A：下载 ZIP / clone 后运行安装脚本（推荐）

从 GitHub Releases 下载最新 ZIP，或在 GitHub 页面点 **Code → Download ZIP** 后解压，然后：

```powershell
# 在解压后的项目目录中
.\install.cmd
```

`install.cmd` 用临时 Bypass 执行 `install.ps1`（无需修改系统执行策略）。安装脚本会：

1. 把 `extension\dsh-handoff` 复制到 `%APPDATA%\Codex++\user_scripts\dsh-handoff`；已有同名目录时先备份到 `%APPDATA%\Codex++\backups\dsh-handoff-<时间>`。
2. 复制 `repair-runtime.ps1` 到 `%APPDATA%\Codex++\runtime`，若稳定 Node 副本不存在则从当前 Codex App 运行时复制一份，并设置用户环境变量 `CODEX_PLUS_NODE`。
3. 打印验证结果（扩展文件、稳定 Node、DSH 令牌、投影缓存、Codex MCP 配置）。

完成后**重启 Codex++**（或用管理器里的“重启 Codex”），Codex 输入框上方就会出现交接条。DSH 需要正在运行；首次打开新聊天会先读取下游模型目录。

**可选安装项目：**

```powershell
# 同时安装 Codex 全局 AGENTS.md / dsh-delegate skill 模板（会先备份原文件）
.\install.cmd -WithAgentInstructions

# 同时把 DSH 交接任务树插件装进 DSH（会备份 profile/package.json；需 dsh CLI）
.\install.cmd -WithDshTasks
```

> `-WithAgentInstructions` 会替换 `%USERPROFILE%\.codex\AGENTS.md` 与 `%USERPROFILE%\.codex\skills\dsh-delegate\SKILL.md`；如果你已经在使用自定义的全局规则，请先看模板再手动合并，或不要加这个开关。  
> 只安装 HUD 扩展时，**HUD 对当前主交接会话的供应商/模型/强度切换仍然有效**；只是新交接默认值不会自动被 Codex 读取，除非你使用模板或自行加上等价规则。

安装参数（PowerShell 直接调用时）：

| 参数 | 作用 |
|---|---|
| `-SkipRuntime` | 不复制/修复稳定 Node；适用于已自行设置好 `CODEX_PLUS_NODE` 的机器 |
| `-WithAgentInstructions` | 安装/更新 `AGENTS.md` 与 `dsh-delegate` 模板，旧文件先备份 |
| `-WithDshTasks` | 安装可选 DSH 任务树（调用 `scripts/install-dsh-tasks.ps1`） |
| `-DshProfile <name>` | DSH profile 名称，默认 `desktop` |
| `-ExtensionRoot <dir>` | 覆盖 Codex++ user_scripts 目录（测试或便携环境用） |

### 方式 B：手动安装

1. 将 `extension\dsh-handoff` 整个目录复制到 `%APPDATA%\Codex++\user_scripts\dsh-handoff`。
2. 运行 `runtime\repair-runtime.ps1`（或确保 `CODEX_PLUS_NODE` 指向一个稳定存在的 `node.exe`）。
3. 重启 Codex++。
4. 如需新交接默认规则，手动将 `optional\agent-instructions` 中的模板（把 `{{CODEX_HOME}}` 替换为 `%USERPROFILE%\.codex`）合并进你的规则文件。

### 验证与卸载

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\verify.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File .\uninstall.ps1
```

`uninstall.ps1` 只把扩展目录移到备份文件夹，不删除备份，也不改动 `CODEX_PLUS_NODE`、AGENTS/skills 或 DSH 任务树。默认会询问确认；加 `-Yes` 可跳过。

## 使用 HUD

- **有交接时**：卡片显示阶段、任务、统计与下游选择器。点击模型/供应商/强度会立即调用 `session_set_model`；成功后状态显示 `已切换 · 下一轮生效` 或 `已切换 · 后续模型调用生效`，并保存为新交接默认。
- **没有交接时**：单行 `下游待命` 条始终出现；在此选择只保存默认值，不会启动或改动任何 DSH 会话。
- **供应商**：只显示当前通过 `dsh_info` 返回了至少一个模型的 provider；只有一个时显示为静态标签，不显示下拉。
- **模型**：按 provider 动态列出；例如某台机器上可见 `open-design`（42 个模型，其中 39 个声明 `minimal/low/medium/high/xhigh/max`）和 `opencode-go`（27 个模型，当前配置没有声明思考档位，强度下拉显示 `默认（无档位）` 并禁用）。
- **`↻`**：强制刷新 DSH 模型目录（后端缓存 5 分钟）。
- **状态文件**：`%USERPROFILE%\.codex\dsh-handoff-downstream.json`，只包含：

  ```json
  {
    "version": 1,
    "provider": "open-design",
    "model": "deepseek-v4.1-flash-1214",
    "reasoningEffort": "max",
    "updatedAt": 1797487493919
  }
  ```

  不含 token 或会话内容。若所选模型没有思考档位，`reasoningEffort` 为 `null`。

### 可选：安装 AGENTS / skill 模板

`optional/agent-instructions/AGENTS.md.template` 定义了：

- Codex 是规划/审阅者，DSH 是执行者；Codex 不直接修改文件或运行变更命令。
- 新交接前只读 `%USERPROFILE%\.codex\dsh-handoff-downstream.json`，按其中 provider/model/effort 创建或切换新 DSH 会话；文件缺失时回退到 `open-design/deepseek-v4.1-flash-1214` + `max`（若该路由在你的 DSH profile 中不存在，则用 profile 默认路由）。
- **不会**因偏好文件变化而改动已有 DSH 会话；已有会话由 HUD 的 `session_set_model` 直接切换。
- 不自动归档 DSH 会话；一个交接任务优先一个 DSH 根会话 + Agent Teams 子代理。

`dsh-delegate/SKILL.md.template` 是同一约定的按需 skill 版本。两个模板中的 `{{CODEX_HOME}}` 会由安装脚本替换为你的 Codex 主目录。

### 可选：DSH 交接任务树

`optional/dsh-handoff-tasks` 提供一个 DSH 右侧栏插件：按工作区 → 任务文件夹（由 `Codex → DSH · ` 标题派生）→ 主/子会话展示交接任务，归档任务也会保留；不修改 DSH 原生侧栏，不新增会话事件，不保存插件数据。

安装方式（可选）：

```powershell
.\install.cmd -WithDshTasks
```

它会把插件复制到 `%USERPROFILE%\.dsh\handoff-tasks`，写入 `profiles\desktop\package.json` 的 `@local/dsh-handoff-tasks` 依赖与 bundle 列表（先备份），然后调用 `dsh plugin --profile desktop install`。若找不到 `dsh` CLI，脚本会打印手动命令；完成安装后重启 DSH Desktop。兼容性：DSH `^0.3.0-rc.1`；不同 DSH profile 通过 `-DshProfile` 指定。

## 升级韧性说明

- **Codex++ 升级**：实测 2.9.12 → 2.9.13 安装目录从 `E:\CodexPlusPlus` 变为 `E:\Codex++`，但 `%APPDATA%\Codex++\user_scripts` 保留，`dsh-handoff` 会被自动发现并加载。升级前已有的自定义扩展应放在用户数据目录，而不是安装目录。
- **Codex App 升级**：自带 Node 的路径带运行时 hash（例如 `runtimes\cua_node\<hash>\bin\node.exe`），会随升级改变。本项目的 `CODEX_PLUS_NODE` 必须指向 `%APPDATA%\Codex++\runtime\node.exe`；安装/修复脚本会从当前 Codex App 运行时复制。
- **若 HUD 消失或显示 `DSH 交接离线`**：先查看离线条上的错误；运行

  ```powershell
  powershell -NoProfile -ExecutionPolicy Bypass -File "$env:APPDATA\Codex++\runtime\repair-runtime.ps1"
  ```

  然后重启 Codex++。常见原因是 `CODEX_PLUS_NODE` 被改回 Codex App 的版本化目录，或稳定副本被清理。
- **边界**：如果未来 Codex++ 大版本更改用户脚本 API，或清理整个 `%APPDATA%\Codex++`，扩展仍可能需要适配/恢复；本项目不修改 Codex++ 本体，也不保证未来任意版本零改动。把 `extension\dsh-handoff` 和 `optional\dsh-handoff-tasks` 留一份备份即可快速恢复。

## 故障排查

| 现象 | 检查与处理 |
|---|---|
| 输入框上方没有交接条 | 确认扩展目录为 `%APPDATA%\Codex++\user_scripts\dsh-handoff`，重启 Codex++；用 `verify.ps1` 检查。 |
| 红色 `DSH 交接离线` | 查看 tooltip；运行 `repair-runtime.ps1` 并重启 Codex++；确认 `CODEX_PLUS_NODE` 指向 `%APPDATA%\Codex++\runtime\node.exe`。 |
| 模型下拉为空 / `模型目录读取失败` | 确认 DSH 正在运行、`dsh-as-mcp` 已启用、端点为 `http://127.0.0.1:8790/mcp`、令牌文件存在；点 `↻` 重试；端口不同时设置 `DSH_MCP_URL`。 |
| 切换模型提示失败 | 看状态 tooltip 的 DSH 返回；确认该 provider 的 API Key/路由在 DSH 中可用；`opencode-go` 的模型无思考档位，不能指定强度。 |
| 新交接没有使用上次选择 | HUD 选择会保存到偏好文件，但新交接需要 Codex 的 AGENTS/skill 规则读取它：安装 `-WithAgentInstructions` 或手动加入等价规则；已有会话不会被偏好文件自动切换。 |
| 完成任务仍显示旧模型/状态 | HUD 每 600ms 读 DSH 投影；刚切换后短暂显示乐观状态，随后以 DSH 投影为准；点 `↻` 刷新模型目录；必要时切换一下 DSH 页面触发投影更新。 |
| 不想修改全局 AGENTS | 只运行 `install.cmd`（不加 `-WithAgentInstructions`）；HUD 与当前会话切换仍可用。 |

## 隐私与安全

- 本仓库不包含任何 token、API Key、Codex++ `settings.json`、Codex `config.toml`、DSH 会话日志或用户个人文件。
- 后端从 `%USERPROFILE%\.dsh\dsh-as-mcp\token` 读取本机 DSH MCP 令牌，只保存在后端进程内，不返回给渲染层，不写日志。它只访问本机回环 MCP 端点。
- HUD 状态来自 `%USERPROFILE%\.dsh\storages\session_projcache\sessions\session-*.json` 的只读投影；后端不修改 DSH 会话日志。
- 唯一写操作：调用 `session_set_model` 切换当前 DSH 交接会话，以及写入 `%USERPROFILE%\.codex\dsh-handoff-downstream.json`。安装脚本的写入均有备份。
- 本插件不调用模型，也不发送遥测；LLM 调用仍由 Codex 和 DSH 各自按其配置进行。

## 项目结构

```text
codex-dsh-handoff/
├─ README.md
├─ LICENSE                     # MIT
├─ NOTICE.md                   # 标志来源、商标与第三方说明
├─ install.ps1 / install.cmd
├─ verify.ps1 / uninstall.ps1
├─ extension/dsh-handoff/      # Codex++ 用户脚本 0.2.2
│  ├─ codexpp.json
│  ├─ renderer.js              # 交接 HUD、阶段、计时、下游选择器
│  ├─ backend/main.mjs         # 投影读取 + DSH MCP（dsh_info / session_set_model）
│  ├─ manager.html             # Codex++ 管理器「DSH 交接」页
│  ├─ assets/                  # icon.svg、openai.svg、deepseek.svg
│  └─ README.md
├─ optional/dsh-handoff-tasks/ # DSH 右侧栏交接任务树 0.1.0
├─ optional/agent-instructions/# AGENTS / dsh-delegate 模板
├─ runtime/repair-runtime.ps1  # 稳定 Node 运行时修复
├─ scripts/install-dsh-tasks.ps1
└─ docs/screenshots/           # 演示截图
```

## 许可与致谢

- 本项目代码采用 [MIT](./LICENSE)。
- 图标来自 [Simple Icons](https://github.com/simple-icons/simple-icons)（OpenAI v13.21.0；DeepSeek develop），仅用于标识上下游；OpenAI、Codex、DeepSeek、Codex++、DeepSeek Harness 均为各自权利人的名称/商标，详见 [NOTICE](./NOTICE.md)。
- 感谢 Codex++、DeepSeek Harness／dsh-as-mcp 及所有开源社区作者。

## English (short)

`codex-dsh-handoff` is a Codex++ user-script extension that turns Codex + DeepSeek Harness into a local **planner → executor** workflow. Codex writes a self-contained brief and hands it to a real DSH session through the `dsh` MCP server. The HUD above the Codex composer shows stage, task, DSH-active elapsed time, and lets you switch the active handoff's downstream provider/model/reasoning effort through `session_set_model` while saving the choice as the default for new handoffs.

Tested on Windows 11 with Codex++ 2.9.13, Codex App 26.1212.5555.0, DSH Desktop 0.3.0-rc.2 and dsh-as-mcp 0.61.1. Run `install.cmd` (or `install.ps1 -WithAgentInstructions -WithDshTasks` for the optional pieces), restart Codex++, and keep DSH running. No models, tokens or personal data are bundled. MIT licensed.
