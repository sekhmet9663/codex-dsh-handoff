# DSH 交接状态

Codex++ 拓展：在 Codex 输入框上方显示 **Codex ↔ DSH** 交接卡片，可直接选择下游实施供应商（有多个可选时）、模型和思考档位；管理器「DSH 交接」页显示最近 DSH 任务卡片。

## 显示内容

- 阶段：`Codex 规划 / 审阅` → `DSH 执行中` → `交接完成`；DSH 有待回答问题时会变成 `DSH 等待回答`。
- 左上角品牌图标：OpenAI/Codex 结形标志 → DeepSeek 鲸鱼标志（白色圆角小方块，品牌色分别为墨黑与 DeepSeek 蓝 `#4d6bfe`）。阶段状态通过图标外圈呼吸色、状态圆点和底部进度线表达；原有交接动效保留。
- 上层：阶段、当前 DSH 任务标题、步数、累计 token、耗时、运行中的子代理数量；底部一条细进度线。
- 阶段：Codex 创建好 DSH 会话但尚未注入简报时显示 `Codex 准备下游简报`；DSH `turn/start` 后显示 `DSH 执行中`；完成后显示 `交接完成`。
- 计时：`DSH mm:ss` 是 DSH 的活跃执行时长（`llmMs + toolMs`，运行中含当前步骤）；不再使用会被 steer/最后一条 prompt 误导的 `lastPromptAt → lastMessageAt` 口径，也不是 Codex 总耗时。原始墙钟值保留在 tooltip/调试字段中。
- HUD 每 600ms 拉取一次投影状态；模型目录仍只缓存读取。
- 下层：`下游实施` 选择器——供应商（只在 DSH 返回多个有模型的供应商时显示）、模型、思考强度，右侧是应用状态与刷新按钮。
- 没有 DSH 交接时收起为一行 `下游待命`，仍可提前选择；选择会保存为新交接的默认值。
- 交接进行中切换会调用 DSH MCP `session_set_model`：运行中的回合作用于后续模型调用，空闲会话在下一轮生效，同时写入新交接默认。
- 管理器页面卡片：更详细的标题、提示词摘要、工作目录、模型、token、步数、轮数、Agent Teams / 子代理 / 团队任务数。

## 数据来源

只读 `~/.dsh/storages/session_projcache/sessions/session-*.json`（DSH 的会话投影缓存）来渲染交接状态；不修改 DSH 会话日志。

下游选择器通过本机 DSH MCP（`~/.dsh/dsh-as-mcp/token`）调用 `dsh_info { includeModels: true }` 获取当前可用供应商/模型，并从 DSH profile 的 `cordis.patch.yml` 读取各模型声明的 `reasoningEfforts` 档位（未声明的模型显示 `默认（无档位）`）。Token 只留在后端进程中，不会返回给渲染层或写入日志。

用户的选择保存在 `~/.codex/dsh-handoff-downstream.json`（只含 provider/model/reasoningEffort/updatedAt，不含 token）。Codex 新建 DSH 交接会话时会按全局 `~/.codex/AGENTS.md` 的约定读取该文件并应用，因此选择会同时作用于当前交接会话和后续新交接。

当 Codex 当前会话有 `cwd` 时，拓展优先显示 **同一工作目录** 下的 DSH 会话；如果 Codex 会话标题/任务里带有 `Codex → DSH` 标记（由 Codex 全局指令在委派时写入 DSH 会话标题），则优先匹配该标记。

## 安装

目录位于 `%APPDATA%\Codex++\user_scripts\dsh-handoff`。Codex++ 会自动发现用户脚本目录；新装/修改后，在 Codex++ 管理器「拓展」页点「热重载拓展」，或重启 Codex++。

## 升级韧性（Codex App / Codex++ 升级）

品牌标志素材为内联 SVG 矢量路径，源文件保存在 `assets/openai.svg`（Simple Icons v13.21.0）与 `assets/deepseek.svg`（Simple Icons develop），显示时使用 `viewBox 0 0 24 24`，任意缩放不失真。

Codex++ 升级只替换安装目录（例如 2.9.12 的 `E:\CodexPlusPlus` → 2.9.13 的 `E:\Codex++`）；用户脚本目录（`%APPDATA%\Codex++\user_scripts`）和 Codex++ 设置（`%USERPROFILE%\.codex-session-delete`）会保留，升级后仍会被自动加载。

本拓展的后端由 Codex++ 用外部 Node 启动。Codex App 升级会更换自带 Node 的运行时目录（`...\runtimes\cua_node\<hash>\bin\node.exe` 的 hash 会变），因此不要把 `CODEX_PLUS_NODE` 指向 Codex App 的版本化目录，否则下次 Codex App 升级后后端会报「没有找到 Node 运行时」，HUD 会消失。

当前做法：

- 固定运行时：`%APPDATA%\Codex++\runtime\node.exe`（从 Codex App 自带 Node 复制的同版本独立副本）；
- 用户环境变量 `CODEX_PLUS_NODE` 指向该稳定路径；
- Codex App / Codex++ 升级不会改动该路径；即使 Codex App 的运行时 hash 再变，后端也不受影响。

若某次升级后仍看到 `DSH 交接离线`：先确认 `CODEX_PLUS_NODE` 仍指向 `%APPDATA%\Codex++\runtime\node.exe`；若稳定副本丢失，可运行同目录下的 `repair-runtime.ps1`（会从当前 Codex App 运行时重新复制一份并写回环境变量），然后重启 Codex++。

## 注意

- 只显示本机 DSH 的投影状态，不替代 DSH 原生 UI；DSH 侧的详细 Agent 流程可配合 `dsh-agent-flow` 使用。
- 进度条是阶段/运行指示，不是按百分比估算的任务进度（DSH 当前不给出总步骤数）。
- 切换下游模型不会自动重启正在生成的模型调用；DSH 的 `session_set_model` 对当前回合的后续调用生效，模型输出中实际使用的路由可看 DSH 的 `turn.models`。
