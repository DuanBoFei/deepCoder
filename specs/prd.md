# DeepCoder · 产品需求文档（PRD）

## 1. 文档信息

| 项 | 值 |
|---|---|
| 文档名称 | DeepCoder · 产品需求文档 |
| 版本 | v1.0 |
| 状态 | Draft |
| 作者 | Solo Developer + AI（adversarial architecture review + brainstorming） |
| 创建日期 | 2026-05-24 |
| 最后更新 | 2026-05-24 |

### 变更记录
- v1.0 (2026-05-24) 初稿，基于 brainstorming 收敛结果 + specs/research/ 调研

---

## 2. 项目背景与目标

### 2.1 背景

当前 AI 编码工具（Claude Code、Cursor、Cline）全部运行在厂商控制的宿主中——VS Code 插件、云端 IDE、终端 CLI——用户无法扩展、无法自定义 Agent 行为、也无法脱离厂商生态独立运行。开发者在使用这些工具时面临三个核心痛点：

1. **不可扩展**：Agent 行为由厂商定义，无法自定义工具链、中间件、审批策略
2. **宿主锁定**：绑定特定编辑器或终端，无法自由选择交互形态
3. **闭源黑盒**：无法审计 Agent 的决策逻辑、安全检查、数据流向

与此同时，LangChain 在 2025 年底发布了 DeepAgents TS——一个专为编码场景设计的 TypeScript Agent 框架，内置 Planning、Filesystem、Sub-agent、Context Mgmt 四大支柱。这为构建独立、可扩展的 AI 编码代理提供了技术基础。

### 2.2 目标

- **产品目标**：打造一个独立、可扩展的 AI 编码代理，让 solo developer 能用自然语言驱动完整编码任务，并通过可控的 Human-in-the-Loop 审批保证安全性
- **学习目标**：验证 DeepAgents TS 框架在真实编码场景中的可用性，验证 Agentic Search（ripgrep 优先）是否能在本地代码库中替代 RAG
- **个人目标**：6 周内达到"我自己每周有 ≥ 3 天用它替代 Claude Code"的可依赖程度

### 2.3 非目标（Non-Goals）

- 不做多人协作 / 团队版功能（v1.0 仅单人使用）
- 不做 VS Code / JetBrains 插件（独立应用优先）
- 不做多语言沙箱执行（v1.0 仅 JS/TS 沙箱 + Shell 命令审批）
- 不做模型训练/微调（使用现成 API）
- 不做移动端

### 2.4 战略对齐

本项目对齐 Vibe Coding 9 步流程中的 Step 3（PRD）→ Step 4（TRD）→ 实现阶段。它是个人开发者工具链的独立探索，不依赖任何公司 OKR。

---

## 3. 目标用户与画像

### 3.1 主要画像 P1：Vibe Coding Solo Developer

- **背景**：独立开发者/自由职业者，10 年+ 编程经验，熟悉 TypeScript/Node.js/React 生态
- **目标**：用自然语言驱动 AI 完成编码任务（CRUD、重构、依赖升级、bug 修复），保留对关键决策的审批权
- **痛点**：
  1. 现有工具不可扩展——无法自定义 Agent 行为
  2. VS Code 插件响应慢，终端 CLI 无法展示图形化 Diff
  3. 写文件和执行命令是高危操作，现有工具的审批粒度太粗
  4. AI 生成的代码需要逐行审阅，接受/拒绝操作不够高效
  5. 大项目上下文超过现有工具的 Token 上限，缺少分层检索策略
- **使用频次**：每天 2-4 小时，执行 5-15 个编码任务
- **设备**：Windows 11 台式机（32GB RAM），多显示器
- **付费意愿**：API 费用自付（$50-200/月），不期望免费

### 3.2 反画像（明确不服务的人）

- **编程初学者**：需要手把手教学，非"AI 驱动编码"的适用人群
- **非技术角色**：不会使用命令行、不理解代码版本控制
- **企业团队**：需要 SSO、RBAC、审计日志等企业功能
- **移动端用户**：手机屏幕不适合代码审阅和编辑

---

## 4. 用户故事

### US-01 自然语言驱动编码任务

作为 Vibe Coding solo developer
我希望用自然语言描述一个编码任务（如"在 /api/users 加上分页"）
以便 AI Agent 自动搜索代码库、理解上下文、生成修改并展示 Diff 供我审阅

**触发情境**：我在开发中遇到一个需要跨文件修改的任务，不想手动 grep + 逐文件编辑
**期望结果**：Agent 完成搜索 → 计划 → 执行 → 展示 Diff，我在 3 分钟内完成审批

### US-02 图形化 Diff 逐块审批

作为 Vibe Coding solo developer
我希望看到 Agent 修改的每个文件以图形化 Diff 形式展示
以便我能清楚地看到每一处改动，并逐文件接受或拒绝

**触发情境**：Agent 完成了一个跨 5 个文件的修改任务
**期望结果**：Diff 视图清晰展示增/删/改，点击 Accept/Reject 后自动应用或回滚

### US-03 多步骤任务的计划审批与逐步执行

作为 Vibe Coding solo developer
我希望在 Agent 开始执行复杂任务前，看到它的计划并有权修改/批准
以便我能防止 Agent 走错方向，浪费 Token 和时间

**触发情境**：我要做一个跨 10+ 文件的重构，Agent 生成了一份计划
**期望结果**：Plan 模式只读分析 → 我审批/修改计划 → Act 模式逐步执行，每步可中断

### US-04 项目级集成体验

作为 Vibe Coding solo developer
我希望用类似终端的方式启动 DeepCoder
以便它无缝融入我现有的开发工作流（VS Code 编辑 + DeepCoder Agent + 终端 Git）

**触发情境**：我在项目根目录打开终端，启动 DeepCoder
**期望结果**：Agent 自动感知当前项目结构，无需手动配置即可开始工作

---

## 5. 功能列表与范围

### 5.1 In-Scope（MVP v1.0 必须有）

| ID | 功能名 | 一句话描述 | 关联用户故事 | 优先级 |
|---|---|---|---|---|
| F1 | Agent 主循环 | 接受自然语言任务 → Plan/Act 双模 → 执行 → 输出 Diff | US-01, US-03 | P0 |
| F2 | Agentic Search | ripgrep 优先的代码搜索，支持跨文件标识符搜索 | US-01 | P0 |
| F3 | Plan 审批门控 | Plan 模式只读工具集，生成计划后暂停等待用户审批 | US-03 | P0 |
| F4 | 图形化 Diff 审阅 | Monaco DiffEditor 渲染文件变更，逐文件 Accept/Reject | US-02 | P0 |
| F5 | 文件写入审批 | write_file / edit_file 操作永远需要用户确认 | US-01 | P0 |
| F6 | 对话面板 | Chat 式交互流，支持 SSE 流式输出 Agent 状态 | US-01 | P0 |
| F7 | JS/TS 工具沙箱 | QuickJS WASM 执行 Agent 生成的 JS/TS 代码 | US-01 | P0 |

### 5.2 Should-have（v1.0 尽量有）

| ID | 功能名 | 一句话描述 | 关联用户故事 | 优先级 |
|---|---|---|---|---|
| F8 | Shell 命令执行 | 高危命令黑名单 + 审批门控 | US-01 | P1 |
| F9 | 文件树导航 | 项目文件树侧栏，可视化浏览项目结构 | US-04 | P1 |
| F10 | Token 用量显示 | 实时显示当前会话已消耗 Token 数 | US-01 | P1 |
| F11 | Checkpoint 回滚 | 支持撤销到上一个 Checkpoint | US-02 | P1 |

### 5.3 Could-have（v1.0 有就更好）

| ID | 功能名 | 一句话描述 |
|---|---|---|
| F12 | 基于 Tree-sitter 的 AST 分块语义索引 | 补充 ripgrep 的纯文本搜索，提升语义理解 |
| F13 | Sub-agent 并发 | 独立子任务并发执行，降低主 Agent 上下文压力 |
| F14 | MCP Server 集成 | 支持社区 MCP Server（GitHub、Jira 等） |

### 5.4 Out-of-Scope（v1.0 明确不做）

- ❌ Electron 桌面壳——MVP 为 Web 界面 + 终端启动，桌面打包移到 v1.1
- ❌ 逐块（hunk-level）Diff 审批——v1.0 仅逐文件 Accept/Reject
- ❌ 多项目/多工作区——v1.0 仅单项目
- ❌ 多语言沙箱（Python/Rust 等）——v1.0 仅 JS/TS
- ❌ 语义索引（Chroma/向量数据库）——v1.0 仅 ripgrep + 可选 Tree-sitter

---

## 6. 详细功能描述

### F1 Agent 主循环

**触发**：用户在对话面板输入自然语言任务并按 Enter

**输入**：
- `task`: string，自然语言描述的任务（必填，1-2000 字符）

**核心流程**：
1. Agent 进入 **Plan 模式**（只读工具集：ripgrep 搜索、glob 文件匹配、read_file）
2. Agent 阅读相关代码，生成结构化计划（修改哪些文件、大致步骤）
3. 计划展示给用户 → **HITL 门控 1**：用户可批准/修改/拒绝
4. 用户批准后，Agent 进入 **Act 模式**（全工具集：写入、编辑、命令执行）
5. Agent 逐步执行，每步调用工具前检查审批策略
6. 文件写入操作 → **HITL 门控 2**：展示 Diff，用户 Accept/Reject
7. 高危命令执行 → **HITL 门控 3**：展示命令，用户批准/拒绝
8. 任务完成后，Agent 总结变更清单

**输出**：
- `plan`: 结构化计划（Markdown 格式）
- `changes`: 文件变更列表（每文件 Diff + Accept/Reject 状态）
- `summary`: 任务完成摘要

**边界条件**：
- 用户拒绝计划 → Agent 不执行，返回对话等待新指令
- Agent 执行超过 25 步仍未完成 → 触发摘要中间件，压缩上下文后继续
- 模型返回格式异常（非 JSON/tool_call）→ 重试 1 次，仍失败则暂停等待用户介入
- 用户中途关闭应用 → 任务状态丢失（v1.0 不做会话持久化）

**异常处理**：
- API 超时（30s）→ 自动重试 1 次，仍失败提示用户
- Token 接近上限（200K 的 90%）→ 触发自动摘要，警告用户
- DeepSeek API 不可用 → 提示用户检查 API Key 和网络

**性能要求**：Agent 从接收任务到输出 Plan 的首次响应 < 3s（流式第一个 Token）

---

### F2 Agentic Search（ripgrep 优先代码搜索）

**触发**：Agent 工具调用（搜索标识符/正则）或用户手动触发搜索

**输入**：
- `pattern`: string，搜索的标识符或正则表达式（必填）
- `path`: string，搜索目录（选填，默认项目根目录）
- `glob`: string，文件过滤（选填，如 `*.ts`）

**核心流程**：
1. 接收搜索请求
2. 调用 ripgrep 执行搜索（优先级：ripgrep > Node.js glob+grep fallback）
3. 格式化结果（文件路径 + 行号 + 匹配行）
4. 返回给 Agent 或展示在 UI

**输出**：
- `matches`: 匹配结果列表 [{file, line, content}]
- `count`: 匹配总数
- `elapsed_ms`: 耗时（毫秒）

**边界条件**：
- 搜索结果 > 500 条 → 截断，返回前 500 条 + 提示
- ripgrep 未安装（Web 端）→ 自动降级为 Node.js glob+grep
- 二进制文件/大文件（>1MB）→ 自动跳过
- `.gitignore` 中的路径 → 自动排除

**性能要求**：95 万行代码库搜索 < 0.5s

---

### F3 Plan 审批门控

**触发**：Agent 完成 Plan 模式分析，生成计划后自动触发

**输入**：
- `plan`: Agent 生成的结构化计划（Markdown，包含文件列表、修改步骤）

**核心流程**：
1. Agent 以只读工具（搜索+阅读）分析任务
2. 生成计划并输出到对话面板（含修改文件列表 + 步骤说明）
3. 对话面板展示 **"批准计划" / "修改计划" / "重新生成"** 三个按钮
4. **用户点"批准"** → Agent 切换到 Act 模式，开始执行
5. **用户点"修改"** → 用户编辑计划文本，确认后 Agent 按修改后的计划执行
6. **用户点"重新生成"** → Agent 废弃当前计划，重新分析生成

**输出**：
- `decision`: `approved | modified | rejected`
- `final_plan`: 最终执行的计划文本

**边界条件**：
- 计划为空（Agent 无法分析）→ 提示用户补充信息
- 用户 5 分钟未响应 → 不自动执行（安全考虑），保留计划等待用户返回
- 用户拒绝后重新输入不同任务 → 废弃旧计划，开始新 Plan 周期

---

### F4 图形化 Diff 审阅

**触发**：Agent 执行文件写入操作（write_file/edit_file）后自动触发

**输入**：
- `file_path`: 修改的文件路径
- `original`: 修改前内容
- `modified`: 修改后内容

**核心流程**：
1. Agent 完成文件修改
2. 界面展示 **左右对比 Diff 视图**（红色删除、绿色新增）
3. 文件列表侧栏显示变更文件清单（文件名 + 变更行数）
4. 用户可切换查看不同文件的 Diff
5. 每个文件提供 **Accept（✓）/ Reject（✗）** 按钮
6. Accept → 写入磁盘，Reject → 丢弃变更
7. 全部文件审批完成后，Agent 继续下一步

**输出**：
- `decisions`: 每文件的 Accept/Reject 决策

**边界条件**：
- 文件不在工作区边界内 → 阻止写入，提示用户
- 同一文件被多次修改 → 每个修改单独展示 Diff
- 二进制文件 → 不展示 Diff，仅提示"二进制文件已修改，大小从 X 变为 Y"

**性能要求**：Diff 渲染 < 2s（10 万行文件）

---

### F5 文件写入审批

**触发**：Agent 调用 `write_file` 或 `edit_file` 工具

**核心流程**：
1. Agent 发起文件写入请求
2. 系统**永远**暂停执行，等待用户确认（不可跳过）
3. 展示目标路径 + Diff 预览
4. 用户点"批准" → 执行写入；点"拒绝" → 跳过

**边界条件**：
- 工作区外路径 → 直接拒绝，不展示审批 UI
- 系统目录（/etc, /System, C:\Windows） → 直接拒绝
- 单次任务写入 > 10 个文件 → 提供"全部批准"快捷操作但仍可逐文件审查
- `.env` / `.secret` 类型文件 → 额外警告"可能包含敏感信息"

---

### F6 对话面板

**触发**：页面加载后默认展示

**输入**：
- 用户输入的自然语言文本，或 Agent 的工具调用输出

**核心流程**：
1. 用户输入文本 → 发送到 Agent
2. Agent 响应以 **SSE 流式** 推送到对话面板
3. 流式过程中展示正在调用的工具（如"🔍 正在搜索：`getUserById`"）
4. 工具调用完成展示结果摘要
5. Agent 最终回复渲染为 Markdown

**输出**：流式文本 + 工具调用摘要

**边界条件**：
- SSE 连接中断 → 自动重连，展示"重连中..."
- 消息列表 > 500 条 → 前端虚拟滚动

**性能要求**：Agent 第一个 Token < 3s（从发送消息算起）

---

### F7 JS/TS 工具沙箱

**触发**：Agent 需要在隔离环境中执行 JS/TS 代码

**输入**：
- `code`: JS/TS 代码片段
- `timeout_ms`: 超时时间（默认 30s，最大 60s）

**核心流程**：
1. Agent 发起代码执行请求
2. 代码在 QuickJS WASM 沙箱中执行
3. 沙箱无文件系统访问、无网络访问、无 Node.js API
4. 返回 stdout / stderr / 执行耗时
5. 超时则强制终止

**输出**：
- `stdout`: 控制台输出
- `stderr`: 错误输出
- `exit_code`: 退出码
- `elapsed_ms`: 执行耗时

**边界条件**：
- 超时 → 强制终止，返回 "执行超时（30s）"
- 代码大小 > 100KB → 拒绝执行
- 输出大小 > 10MB → 截断

---

### F8 Shell 命令执行（Should-have）

**触发**：Agent 需要执行 Shell 命令（npm install、git status 等）

**输入**：
- `command`: Shell 命令字符串
- `cwd`: 工作目录（默认项目根）

**核心流程**：
1. Agent 发起命令执行请求
2. 系统检查命令是否在高危黑名单中：
   - 黑名单：`rm -rf /`, `git push --force`, `chmod 777 /`, `DROP TABLE`, 等
   - 高危但不在黑名单的：展示完整命令，用户审批
3. 安全的读操作命令（ls, cat, git status, git diff）自动放行
4. 用户确认后执行，流式返回 stdout/stderr
5. 命令执行完成后返回退出码

**输出**：
- `stdout`: 标准输出
- `stderr`: 错误输出
- `exit_code`: 退出码

**边界条件**：
- 黑名单命令 → 直接拒绝
- 命令执行超 120s → 强制终止
- cwd 在工作区外 → 拒绝执行

---

## 7. 非功能需求（NFR）

### 7.1 性能

| 指标 | 目标 | 测量方式 |
|------|------|---------|
| Agent 首个 Token 响应 | p95 < 3s | 从用户发送到第一个 SSE 事件 |
| ripgrep 搜索 | < 0.5s | 95 万行代码库，单标识符搜索 |
| Diff 渲染 | < 2s | 10 万行文件 |
| 文件树加载 | < 1s | 1 万文件项目 |
| 计划生成 | < 10s | 首次 Plan 完成（含搜索+分析） |

### 7.2 可用性

- 从启动到可输入第一个任务的体验 ≤ 5 分钟（含 API Key 配置）
- 任务完成率 ≥ 70%（Agent 完全按计划执行并产出可用代码）
- 输入窗口 200K Token 硬上限（模型上下文），输出窗口 20K Token 硬上限

### 7.3 安全

- **文件写入**：100% 需要用户批准，无例外
- **高危命令**：100% 拦截率，黑名单 + 审批双保险
- **工作区边界**：Agent 的所有文件操作约束在项目根目录内
- **API Key**：仅存储在本地环境变量/配置文件，不经过任何中间服务器
- **代码隐私**：代码通过用户自己的 DeepSeek API Key 直连传输，不经过第三方

### 7.4 合规

- 开源许可：Apache 2.0（与参考项目保持一致）
- 用户数据：不收集、不存储、不上传
- 第三方模型：使用用户自己的 API Key，用户自行承担与 DeepSeek 的服务协议

### 7.5 数据

- v1.0 不做服务端数据存储
- 会话状态存储在浏览器本地（localStorage / IndexedDB）
- Checkpoint 数据存储在项目根 `.deepcoder/` 目录

---

## 8. UI / 交互说明

### 8.1 信息架构

```
┌─────────────────────────────────────────────────┐
│ DeepCoder                          [Token: 12.5K]│ ← 顶部状态栏
├────────────┬────────────────────────────────────┤
│ 文件树      │  对话 + Diff 面板                     │
│ (F9)       │                                    │
│            │  ┌────────────────────────────────┐ │
│ 📁 src/    │  │ User: 加一个分页功能               │ │
│  📁 api/   │  │ Agent: [Plan 生成中...]           │ │
│  📁 comp/  │  │ ## Plan                          │ │
│  📄 app.ts │  │ 1. GET /api/users 需要 page 参数   │ │
│  ...       │  │ 2. 修改 users.ts 查询逻辑           │ │
│            │  │ [批准] [修改] [重新生成]            │ │
│            │  └────────────────────────────────┘ │
│            │  ┌────────────────────────────────┐ │
│            │  │ Diff: users.ts                   │ │
│            │  │ ┌──────────┬──────────────────┐  │ │
│            │  │ │  - old   │  + new           │  │ │
│            │  │ │ const u  │  const u = await │  │ │
│            │  │ │ = await  │  db.users.findM  │  │ │
│            │  │ │ db.users │  Any({page, lim  │  │ │
│            │  │ │ [✓ Accept] [✗ Reject]          │ │
│            │  │ └──────────────────────────────┘  │ │
│            │  └────────────────────────────────┘ │
├────────────┴────────────────────────────────────┤
│ > _                                    [发送]    │ ← 输入区域
└─────────────────────────────────────────────────┘
```

### 8.2 关键页面

- **单页应用**（Web）：四面板 IDE 布局——文件树（左）+ 对话面板（中上）+ Diff 面板（中下）+ 输入区（底部）
- 不使用多页面路由，所有状态在单一视图中管理

### 8.3 关键交互流程

1. **发起任务**：用户在底部输入区输入 → 对话面板新增用户消息 → Agent 在对话面板流式输出 Plan → 用户审批 → Agent 逐步执行
2. **Diff 审阅**：Agent 修改文件 → Diff 面板自动打开 → 用户逐文件 Accept/Reject → Agent 继续下一步
3. **命令审批**：Agent 调用 Shell 命令 → 对话面板弹出确认框（命令 + 风险等级）→ 用户确认/拒绝

### 8.4 状态指示

- **Plan 模式进行中**：对话面板展示 "📋 正在分析..."
- **Act 模式执行中**：对话面板展示当前步骤 + 工具调用
- **等待审批**：Diff 面板或确认框高亮，输入区禁用
- **错误状态**：红色提示，可重试操作

---

## 9. 验收标准

### AC-F1-01：完整任务执行

**Given** 用户在新项目中启动 DeepCoder，有一个 `app.ts` 文件包含 Express 基础路由
**When** 用户输入"给 /api/users 路由加上分页，参数是 page 和 limit，默认 page=1 limit=20"
**Then**
- Agent 在 < 10s 内输出 Plan（包含修改文件列表 + 步骤）
- 用户批准后 Agent 执行修改
- Diff 面板正确展示 app.ts 的变更
- 用户 Accept 后文件成功写入磁盘
- 用户可验证 app.ts 包含分页逻辑

### AC-F1-02：用户拒绝计划

**Given** Agent 完成 Plan 生成
**When** 用户点击"重新生成"或"拒绝"
**Then** Agent 不执行任何写入操作，返回对话等待新指令

### AC-F2-01：ripgrep 搜索

**Given** 项目有 1000+ 个 TypeScript 文件
**When** Agent 搜索 `getUserById`
**Then** 在 < 0.5s 内返回所有匹配结果（精确匹配 + 部分匹配的文件路径和行号）

### AC-F3-01：只读 Plan 模式

**Given** Agent 在 Plan 模式下
**When** Agent 尝试调用 write_file 或 execute_command
**Then** 调用被拒绝，Agent 收到"Plan 模式下不可执行写入操作"提示

### AC-F4-01：Diff Accept/Reject

**Given** Agent 修改了 3 个文件
**When** 用户在 Diff 面板中 Accept 2 个文件、Reject 1 个文件
**Then** Accepted 的 2 个文件写入磁盘，Rejected 的 1 个文件保持原样

### AC-F5-01：写入审批

**Given** Agent 在 Act 模式下执行文件写入
**When** Agent 调用 write_file 工具
**Then** 系统永远暂停并向用户展示审批 UI，用户确认后才写入

### AC-F5-02：工作区外写入拒绝

**Given** Agent 尝试写入 `/etc/config`（工作区外路径）
**When** 系统检测到目标路径不在项目根目录内
**Then** 直接拒绝写入，不展示审批 UI

### AC-F7-01：沙箱执行

**Given** Agent 生成一段 JS 代码需要在沙箱执行
**When** 系统在 QuickJS WASM 中执行该代码
**Then** 代码无文件系统访问、无网络访问、无 Node.js API，30s 超时强制终止

### AC-NFR-01：Agent 响应速度

**Given** 用户发送一个简单任务
**When** DeepSeek API 正常
**Then** Agent 第一个 Token 在 < 3s 内到达

---

## 10. 优先级 / MVP 范围

### 10.1 MVP 范围（v1.0）

**核心 7 件事**（其他都暂缓）：

1. **F1 Agent 主循环**——整个产品的核心，无此不可用
2. **F2 Agentic Search**——Agent 理解代码库的前提
3. **F3 Plan 审批门控**——安全底线，Plan/Act 分离
4. **F4 图形化 Diff 审阅**——用户信任 Agent 的基础
5. **F5 文件写入审批**——安全底线
6. **F6 对话面板**——交互界面本身
7. **F7 JS/TS 沙箱**——Agent 执行代码的安全边界

**Should-have 4 件**（F8-F11）：尽力在 v1.0 完成，但不能阻塞上线

### 10.2 MVP 验证假设

通过 MVP 我们要验证：

- **假设 1**：DeepSeek V4 Pro 的 tool calling 能力和指令遵循质量能满足编码 Agent 的需求（任务完成率 ≥ 70%）
- **假设 2**：Agentic Search（ripgrep 优先）能覆盖 95% 的代码搜索场景，无需语义索引
- **假设 3**：Plan/Act 双模 + 文件写入审批的 HITL 模式是足够安全的，不需要更细粒度的审批
- **假设 4**：Web 界面 + 终端启动的形态能被 solo developer 日常接受，不需要 Electron 桌面壳

### 10.3 v1.1 计划（MVP 之后）

- Electron 桌面壳（系统托盘、全局快捷键、窗口管理）
- 逐块（hunk-level）Diff 审批
- Checkpoint 回滚增强版
- 项目配置持久化（`.deepcoder/config.yml`）

### 10.4 优先级定义

- **P0** = 必须有——缺了不能上线
- **P1** = 应该有——缺了体验大打折扣但可上线
- **P2** = 可以有——锦上添花

---

## 11. 度量指标

### 11.1 北极星指标（North Star）

**"我自己每周有 ≥ 3 天用它替代 Claude Code"**

这是唯一的北极星。不需要 DAU/留存等虚荣指标——产品的唯一用户是我自己，指标是"依赖度"。

### 11.2 关键指标

| 指标 | 目标 | 测量方式 |
|------|------|---------|
| 每周使用天数 | ≥ 3 天 | 手动记录 |
| 任务完成率 | ≥ 70% | 完成任务数 / 总发起任务数 |
| Agent 跑飞率 | < 10% | 需要手动中断的任务占比 |
| Token 效率 | 平均每次任务 < 50K Token | API 账单统计 |
| 用户干预频率 | 每次任务平均 < 3 次手动干预 | 手动记录 |
| 从启动到首次任务 | < 5 分钟 | 秒表 |

### 11.3 反指标（防止自欺欺人）

- **"用了但实际在手动修"**：如果每个 Agent 产出的代码我都手动改 > 30%，那其实不是 Agent 在干活
- **"简单任务刷指标"**：不能为了完成率高而只让 Agent 做简单任务
- **"假装信任"**：如果每次 Accept 前仍然仔细读每一行（跟手写一样累），那 Diff 审批就没创造价值

### 11.4 Kill Line

出现以下任一情况，停止投入：

1. Agent 任务完成率 < 50%（DeepSeek V4 Pro 不适合编码 Agent）
2. DeepAgents TS 存在未解决的阻塞级 bug，阻止核心流程运行
3. 架构可扩展性达到极限（如 Agent 循环设计无法支持新工具类型）
4. Token 消耗远超预期（平均每次任务 > 200K Token，成本不可持续）

---

## 12. 依赖与约束

### 12.1 外部依赖

| 依赖项 | 提供方 | 就绪状态 | 风险等级 |
|---|---|---|---|
| DeepSeek API（V4 Pro + Flash） | DeepSeek | 已就绪 | 低 |
| riprep（代码搜索 CLI） | 开源（BurntSushi/ripgrep） | 已就绪，v14.x 稳定 | 低 |
| QuickJS WASM | 开源（bellard/quickjs） | 已就绪，@langchain/quickjs 封装 | 低 |
| npm registry | npmjs.com | 已就绪 | 低 |

### 12.2 内部依赖

无——本项目的用户、设计、开发、测试均为同一人。

### 12.3 约束

| 约束 | 说明 |
|------|------|
| **时间** | 6 周内上线 MVP（2026-07-05 前） |
| **人力** | 1 人（solo developer + Vibe Coding AI 辅助） |
| **预算** | DeepSeek API 费用 $50-200/月 |
| **平台** | Web 应用（Next.js + React），Windows 11 开发环境 |
| **语言** | 中文界面，代码为英文 |
| **API Key 归属** | 用户自己的 DeepSeek API Key，产品不提供中转 |

### 12.4 硬性技术约束

以下约束来自架构基线决策（06-架构基线决策.md），属于 PRD 中的"例外技术提及"（参见 prd-vs-trd-boundary.md 场景 1）：

- **Agent 引擎**：基于 TypeScript DeepAgents 框架（LangChain 生态，Apache 2.0）
- **Agent 编排**：参考 Cline 的 Plan/Act 双模 + Checkpoint 模式（架构参考，非代码分叉）
- **桌面架构**（v1.1）：参考 Goose 的 Electron IPC 安全模型（contextBridge 最小暴露）
- **模型接入**：使用用户自己的 DeepSeek API Key 直连，不经过中间服务

---

## 13. 风险与开放问题

### 13.1 风险登记

| ID | 风险 | 严重 | 概率 | 对策 |
|---|---|---|---|---|
| R-01 | DeepSeek V4 Pro tool calling 质量不足，Agent 频繁调用错误的工具/参数 | 高 | 中 | 降低任务复杂度 + 加强工具描述明确性 + 考虑备选模型 |
| R-02 | DeepAgents TS 存在未修复的阻塞 bug（如 #131 HITL `interruptOn` 丢失 `interrupts` 属性） | 高 | 低 | Phase 1 先验证 HITL 完整流程，若未修复则自建 `SafeInterruptMiddleware` 兜底 |
| R-03 | Agent 生成高危命令（`rm -rf` 等）bypass 黑名单 | 高 | 低 | 黑名单 + 工作区边界双保险，高危命令一律审批 |
| R-04 | Token 消耗过大，成本不可持续 | 中 | 中 | 200K 硬上限 + 摘要中间件 + 监控每次任务 Token 消耗 |
| R-05 | 单人力+业余时间，6 周可能不够 | 中 | 高 | Kill line 机制 + v1.1 延后非核心功能 |
| R-06 | ripgrep 在 Web 端（WASM）性能远低于本地二进制 | 中 | 低 | MVP 开发环境直接用本地 ripgrep Electron/Node.js 侧 |

### 13.2 开放问题（Open Questions）

| # | 问题 | 来源 | 阻塞 MVP？ | 跟进 |
|---|------|------|:---:|------|
| OQ-01 | DeepAgents TS HITL bug #131 修复状态？Issue 已关闭但未确认修复方式，需最小脚本验证 | PRD | **是** | Phase 1 第一件事 |
| OQ-02 | Plan/Act 在 DeepAgents 中的实现策略——自定义 Middleware 动态切换工具 vs 双 Agent 实例？ | 06 §5.2 | **是** | Phase 1 技术方案 |
| OQ-03 | ripgrep 在 Web 端不可用时的降级方案（WASM ripgrep vs Node.js glob+grep），两端体验差异是否可接受？ | PRD | **是** | Phase 1 集成测试 |
| OQ-04 | Diff 审批粒度最终选择——v1.0 逐文件，逐块推迟到 v1.1？ | PRD | **是** | 已决策：v1.0 逐文件 |
| OQ-05 | Goose IPC 安全模型（Rust→TS）映射深度——同语言 Node.js→Renderer IPC 的威胁模型差异？ | 06 §5.1 | 否 | v1.1 Electron 阶段 |
| OQ-06 | Daytona vs E2B 沙箱选型——MVP Web 端只需 QuickJS WASM，生产沙箱何时决策？ | 06 §5.3 | 否 | MVP 后评估 |
| OQ-07 | Cline MCP 生态"直接复用"验证——独立应用中 MCP Server 是否需要适配？ | 06 §5.4 | 否 | MCP 在 Could-have |
| OQ-08 | Cline CLI 2.0 开源且架构稳定否？是否应在 Phase 1 前评估？ | 06 §5.5 | 否 | 可选优化 |
| OQ-09 | DeepSeek API 降级策略——当 V4 Pro 不可用时，自动降级到 Flash 还是明确告知用户等待？ | PRD | 否 | 先不实现自动降级 |
| OQ-10 | 模型降级后任务质量可能显著下降——静默降级 vs 明确告知？ | PRD | 否 | 默认明确告知 |

### 13.3 决策记录

- ✅ DR-01：v1.0 不做 Electron 桌面壳 → Web 界面 + 终端启动（见 §5.4 Out-of-Scope）
- ✅ DR-02：v1.0 Diff 审批为逐文件粒度，逐块（hunk-level）推迟到 v1.1
- ✅ DR-03：架构基线锁定为 Cline + Goose 复合策略（06-架构基线决策.md），PRD 不重新讨论
- ✅ DR-04：模型使用 DeepSeek V4 Pro（主力推理）+ DeepSeek Flash（快速/降级）

### 13.4 Alternatives Considered

以下方案在 brainstorming 阶段被考虑但最终未被采纳：

| 方案 | 被否原因 | 决策来源 |
|------|---------|---------|
| **CLI-only（纯终端）** | 无法展示图形化 Diff，审阅体验差 | Brainstorming MoSCoW |
| **VS Code 插件** | 与"独立应用、不绑定宿主"的目标矛盾 | 01-产品形态.md §1.1 |
| **Electron-first MVP** | 增加 ~15-20 人日桌面开发成本，v1.0 先验证 Web 核心 | MoSCoW Won't |
| **纯 Cline-primary 策略** | 集成评估师评分 7/10，桌面 IPC 安全参考缺失 | 06-架构基线决策.md §4.4 |
| **OpenHands-primary 策略** | Python 63% 零代码复用 + Docker 中心架构冲突 | 06-架构基线决策.md §4.1 |
| **全自建策略** | 170-250 人日，评分 4/10，丢弃 12 个成熟项目的工程验证 | 06-架构基线决策.md §4.3 |
| **语义索引（Chroma）MVP 引入** | ripgrep 覆盖 95% 场景，语义索引边际收益低，推迟到 v1.1 | MoSCoW Could-have |
| **逐块 Diff 审批 MVP 引入** | 增加 ~8 人日，v1.0 逐文件已满足安全需求 | MoSCoW Won't |

---

## 14. 里程碑

### 14.1 关键节点

| 里程碑 | 目标日期 | 交付物 |
|---|---|---|
| M1 PRD Approved | 2026-05-26 | 本文档 v1.0 Approved |
| M2 TRD（技术方案）+ 架构设计 | 2026-06-01 | TRD 文档 + 架构图 |
| M3 Agent 核心 + HITL 验证 | 2026-06-08 | Agent 循环 + Plan/Act + 审批 Demo |
| M4 前端 + Diff 审阅 UI | 2026-06-15 | Web 界面 + Diff 面板 |
| M5 集成测试 + 端到端可用 | 2026-06-22 | 完整任务流程可演示 |
| M6 自用上线 | 2026-07-05 | 每周 ≥ 3 天使用的首个版本 |

### 14.2 6 周节奏

- **第 1 周（5/26-6/1）**：TRD 技术方案 + 搭建 DeepAgents 骨架 + HITL #131 验证
- **第 2 周（6/2-6/8）**：Agent 主循环 + Plan/Act 模式 + 审批中间件
- **第 3 周（6/9-6/15）**：Agentic Search 集成 + 前端对话面板 + Diff 审阅 UI
- **第 4 周（6/16-6/22）**：文件树 + Shell 执行 + QuickJS 沙箱 + 集成测试
- **第 5 周（6/23-6/29）**：端到端测试 + bug 修复 + 边界打磨
- **第 6 周（6/30-7/5）**：自用上线 + 每日使用 + 积累修复清单

### 14.3 风险缓冲

- 6 周是硬性目标，但第 6 周是自用上线（非公开发布），可接受未完成的 Should-have
- 如第 4 周发现 Agent 质量 < 50%，触发 Kill line（§11.4），及时止损

---

## 下一步

本 PRD 已完成。继续走技术方案设计：

1. 使用 `superpowers:writing-plans` skill 基于本 PRD 生成实现计划
2. 关注点：DeepAgents Middleware 链设计、Plan/Act 状态机实现策略、HITL 审批流架构、Agentic Search 集成路径
3. 技术依赖详见 specs/research/06-架构基线决策.md 复用矩阵（§3）
