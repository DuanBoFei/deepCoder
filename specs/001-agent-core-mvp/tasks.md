# Tasks: DeepCoder Agent Core MVP

**Input**: `specs/001-agent-core-mvp/plan.md`, `spec.md`, `data-model.md`, `contracts/`
**Tests**: TDD 强制 — 每个实现任务必须先写测试并验证 RED（失败），再写实现至 GREEN（通过）。

## Format: `[ID] [P?] [Story] Description`

- **[P]**: 可并行执行（无文件冲突）
- **[Story]**: 覆盖的 User Story（US1=Agent 主循环, US2=代码搜索, US3=Plan/Act 分离, US4=Diff 审阅）
- 每个任务标注精确文件路径

---

## Phase 1: 基础设施 (Setup)

**目标**: 项目骨架就绪，所有后续阶段可在其上构建。完成后 `npm run dev` 可启动空白页面。

### T001 [P] 项目骨架搭建

- **文件**: `package.json`, `tsconfig.json`, `next.config.ts`, `.gitignore`, `.env.example`, `vitest.config.ts`, `.eslintrc.json`
- **入参**: 无（greenfield 初始化）
- **出参**: `npm install && npm run dev` 启动 Next.js 空页面；`npm run typecheck` 零错误；`npm run test` 空白套件通过
- **覆盖 FR**: FR-028 (`.env` 模板 + `.gitignore` 排除规则)
- **覆盖 US**: US1（基础设施）

### T002 [P] 共享类型、常量与错误体系

- **文件**: `src/lib/types.ts`, `src/lib/constants.ts`, `src/lib/errors.ts`
- **入参**: `data-model.md` 中的 5 个核心实体定义 + `plan.md` 中的常量值
- **出参**:
  - `types.ts`: `Task`, `TaskState`, `Plan`, `PlanStep`, `Change`, `DiffHunk`, `DiffLine`, `ToolCall`, `ToolResult`, `Approval` 类型定义
  - `constants.ts`: `MAX_STEPS=25`, `MAX_TOKENS=200000`, `TOKEN_WARN_THRESHOLD=0.9`, `SEARCH_MAX_RESULTS=500`, `MAX_FILE_SIZE=1048576`, `TASK_MAX_LENGTH=2000`, `PLAN_TIMEOUT_MS=300000`, `SYSTEM_PATH_BLACKLIST`
  - `errors.ts`: `ToolError`, `ConfigError`, `AuthError`, `PathBoundaryError`, `ApprovalRequiredError` 类
- **验证**: `tsc --noEmit` 通过；类型与 `contracts/agent-tools.ts` 及 `contracts/hitl-gates.ts` 兼容

### T003 [P] Agent 状态机与 Plan Builder

- **文件**: `src/agent/state-machine.ts`, `src/agent/plan-builder.ts`
- **入参**: `data-model.md` 中的 `TaskState` 转换规则 + `contracts/hitl-gates.ts` 中的审批状态
- **出参**:
  - `state-machine.ts`: `AgentStateMachine` 类
    - `transition(from, event) → TaskState` — 所有合法转换；非法转换 throw `ToolError`
    - `canTransition(from, to) → boolean`
    - `getAvailableActions(state) → string[]`
  - `plan-builder.ts`: `PlanBuilder` 类
    - `parseFromMarkdown(markdown: string) → Plan` — 从 Agent 输出提取 `PlanStep[]` + `affectedFiles`
    - `validate(plan: Plan) → { valid: boolean; errors: string[] }` — 至少 1 步骤 + 至少 1 文件
- **覆盖 FR**: FR-004, FR-005, FR-006
- **覆盖 US**: US3 (Plan 状态流转核心)

---

## Phase 2: Agent 引擎 (Core)

**目标**: Agent 核心就绪，可通过单元测试验证 Plan/Act 分离、工具集切换、HITL 门控。后端 API 可接收请求并流式返回。

### T004 ripgrep 集成与上下文引擎

- **文件**: `src/server/ripgrep.ts`, `src/context/search-engine.ts`, `src/context/file-indexer.ts`, `src/context/gitignore-parser.ts`
- **入参**: `contracts/agent-tools.ts` 中的 `GrepInput`/`GrepOutput`/`GlobInput`/`GlobOutput` 接口
- **出参**:
  - `ripgrep.ts`: `spawnRipgrep(input: GrepInput) → Promise<GrepMatch[]>` — 调用系统 `rg --json` 并解析输出
  - `search-engine.ts`: `SearchEngine` 类
    - `grep(input: GrepInput) → GrepOutput` — 含截断逻辑（>500 结果）、二进制跳过（检测 null byte）、大文件跳过（>1MB）
  - `file-indexer.ts`: `FileIndexer` 类
    - `scan(rootPath: string) → FileNode[]` — 递归文件树
    - `glob(pattern: string) → string[]` — glob 匹配
  - `gitignore-parser.ts`: `parseGitignore(rootPath) → IgnoreRules` — 解析 `.gitignore` 为匹配规则
- **覆盖 FR**: FR-011, FR-012, FR-013, FR-014, FR-015
- **覆盖 US**: US2 (代码搜索)

### T005 Agent 工具集定义与注册

- **文件**: `src/tools/search/grep-tool.ts`, `src/tools/search/glob-tool.ts`, `src/tools/search/read-tool.ts`, `src/tools/file/write-tool.ts`, `src/tools/file/edit-tool.ts`, `src/tools/tool-registry.ts`
- **依赖**: T004 (需要 `SearchEngine`/`FileIndexer` 实例)
- **入参**: `contracts/agent-tools.ts` 中的 5 个工具接口 (`GrepInput→GrepOutput`, `GlobInput→GlobOutput`, `ReadInput→ReadOutput`, `WriteFileInput→WriteFileOutput`, `EditFileInput→EditFileOutput`)
- **出参**:
  - 5 个工具实现文件：每个导出符合 `ToolDefinition` 接口的对象（`name`, `description`, `schema` (Zod), `mode`, `execute`）
    - `write-tool.ts` 和 `edit-tool.ts` 不直接写磁盘 — 仅生成 `UnifiedDiff` 并 throw `ApprovalRequiredError`（实际写入在审批通过后由 `hitl/approval-engine` 执行）
  - `tool-registry.ts`: `ToolRegistry` 类
    - `planTools() → ToolDefinition[]` — 仅只读工具（grep + glob + read）
    - `actTools() → ToolDefinition[]` — 完整工具集（planTools + write + edit）
- **覆盖 FR**: FR-002, FR-003 (Plan 只读/Act 完整工具集)
- **覆盖 US**: US3 (Plan/Act 工具切换)

### T006 安全护栏：路径守卫与敏感文件检测

- **文件**: `src/hitl/path-guard.ts`, `src/hitl/sensitive-file-detect.ts`
- **入参**: `contracts/hitl-gates.ts` 中的 `PathGuardCheckResult` 接口 + `constants.ts` 中的 `SYSTEM_PATH_BLACKLIST`
- **出参**:
  - `path-guard.ts`: `PathGuard` 类
    - `check(filePath: string, workspaceRoot: string) → PathGuardCheckResult` — 检查越界/系统路径/符号链接逃逸
    - `SYSTEM_PATH_BLACKLIST` — `/etc`, `/usr`, `/bin`, `/boot`, `/dev`, `/proc`, `/sys`, `C:\Windows`, `C:\Program Files`, `C:\Program Files (x86)`, `C:\System32`
  - `sensitive-file-detect.ts`: `detectSensitive(filePath: string) → { isSensitive: boolean; reason?: string }` — `.env`, `.secret`, `*.pem`, `*credentials*`, `*privatekey*`
- **覆盖 FR**: FR-019, FR-020, FR-029
- **覆盖 US**: US3/US4 (安全底线)

### T007 Planning Middleware — Plan/Act 模式切换

- **文件**: `src/agent/middlewares/planning-middleware.ts`
- **依赖**: T003 (state-machine), T005 (tool-registry)
- **入参**: `state-machine.ts` 的状态转换规则 + `tool-registry.ts` 的工具列表
- **出参**: `planningMiddleware` 函数（符合 DeepAgents Middleware 签名）
  - `before_model` 钩子：检测当前 `TaskState`，动态调用 `toolRegistry.planTools()` 或 `toolRegistry.actTools()` 替换工具列表
  - `after_model` 钩子：检测 Agent 是否生成了 Plan（含 `affectedFiles` + `steps`），若是则调用 `stateMachine.transition('planning' → 'plan-review')`
  - `after_tool` 钩子：若在 Plan 模式下检测到 write/edit 工具调用 → 拦截并返回错误（FR-027 双重保险）
- **覆盖 FR**: FR-002, FR-003, FR-027
- **覆盖 US**: US3 (Plan/Act 分离)

### T008 Guard Middleware — 安全护栏

- **文件**: `src/agent/middlewares/guard-middleware.ts`
- **依赖**: T003 (constants)
- **入参**: `constants.ts` 中的阈值常量
- **出参**: `guardMiddleware` 函数（符合 DeepAgents Middleware 签名）
  - `before_tool` 钩子：
    - 步数计数器 `stepCount++`；`stepCount > MAX_STEPS(25)` → 触发 `contextMiddleware.summarize()`
    - Token 计数器（通过 LLM `usage` 累积）；`tokenCount / MAX_TOKENS > TOKEN_WARN_THRESHOLD(0.9)` → 触发摘要 + 前端警告
  - `after_tool` 钩子：
    - 对 write/edit 工具：调用 `PathGuard.check()` 和 `detectSensitive()`；越界路径直接 reject 不展示 UI（FR-019）；敏感文件标记 `isSensitive: true` 额外警告
    - 步数/Token 越限时触发 `contextMiddleware` 或 `TaskState → failed`
- **覆盖 FR**: FR-007, FR-008 (暂停/取消 — 步数计数基础), FR-019, FR-020, FR-026
- **覆盖 US**: US3 (安全护栏)

### T009 Approval Middleware — HITL 门控

- **文件**: `src/agent/middlewares/approval-middleware.ts`, `src/hitl/approval-engine.ts`
- **依赖**: T003 (state-machine), T006 (path-guard, sensitive-detect)
- **入参**: `contracts/hitl-gates.ts` 中的 `PlanApprovalRequest`/`FileWriteApprovalRequest` 接口
- **出参**:
  - `approvalMiddleware` 函数：
    - `after_model` 钩子：Plan 生成后 → 调用 `interruptOn({ gate: 'plan_approval', ... })` 暂停
    - `before_tool` 钩子：write/edit 工具调用前 → 调用 `interruptOn({ gate: 'file_write_approval', ... })` 暂停
    - resume 逻辑：从 `interruptOn` 恢复后，根据审批结果决定继续或取消
  - `approval-engine.ts`: `ApprovalEngine` 类
    - `requestApproval(request) → Promise<ApprovalResponse>` — 创建审批会话，SSE 通知前端，等待 POST `/api/approve/*`
    - `resolveApproval(requestId, decision) → void` — 前端审批后触发恢复
    - `fileWrite(filePath, content) → void` — 审批通过后执行实际磁盘写入（FR-017）
    - 支持 `applyToAll` 批量审批（>10 文件时，FR-021）
- **覆盖 FR**: FR-017, FR-018, FR-021
- **覆盖 US**: US1, US3, US4 (核心 HITL 闭环)

### T010 Context Middleware + Agent 主循环

- **文件**: `src/agent/middlewares/context-middleware.ts`, `src/agent/agent-loop.ts`
- **依赖**: T003~T009 (所有 Middleware + ToolRegistry + StateMachine)
- **入参**: 所有 Middleware 实例 + `ToolRegistry` 实例 + DeepSeek API 配置
- **出参**:
  - `contextMiddleware` 函数：
    - `before_model` 钩子：注入项目文件树摘要 + `.gitignore` 规则 + `AGENTS.md`（若存在）
    - 步数 >25 或 Token >90% → 调用 DeepAgents `summarize()` 压缩历史
  - `agent-loop.ts`: `createAgentLoop(config: AgentConfig) → AgentLoop`
    - 集成 5 个 Middleware（context → planning → guard → approval）
    - `run(input: string) → AsyncGenerator<StreamEventPayload>` — 返回 SSE 事件流
    - `pause() / resume() / cancel()` — 暂停/继续/取消（FR-008, FR-009）
    - 错误恢复：API 失败重试 1 次 → 仍失败暂停等待用户重试，保留 `Plan` + 已 `accepted` 的 `Change`（FR-010）
- **覆盖 FR**: FR-001, FR-007, FR-008, FR-009, FR-010
- **覆盖 US**: US1 (Agent 主循环核心)

---

## Phase 3: API 层 + Diff 引擎

**目标**: 前后端通信就绪，Diff 计算引擎可产出标准 Unified Diff。

### T011 Diff 计算引擎

- **文件**: `src/diff/compute-diff.ts`, `src/diff/binary-detect.ts`
- **入参**: `contracts/agent-tools.ts` 中的 `UnifiedDiff`/`DiffHunk`/`DiffLine` 类型
- **出参**:
  - `compute-diff.ts`:
    - `computeDiff(oldContent: string, newContent: string, filePath: string) → UnifiedDiff` — 基于 jsdiff 生成 unified diff，含 `addedLines`/`removedLines` 统计
    - `applyPatch(filePath: string, diff: UnifiedDiff) → void` — 将已审批的 diff 写入磁盘
  - `binary-detect.ts`:
    - `isBinary(buffer: Buffer) → boolean` — 检测 null byte
    - `getBinaryChangeInfo(oldBuf: Buffer, newBuf: Buffer) → { oldSize: number; newSize: number; byteDelta: number }`
- **覆盖 FR**: FR-016 (Diff 计算基础)
- **覆盖 US**: US4 (Diff 审阅)

### T012 API 路由层

- **文件**: `src/api/chat/route.ts`, `src/api/approve/plan/route.ts`, `src/api/approve/diff/route.ts`, `src/api/config/route.ts`, `src/api/health/route.ts`, `src/server/env-loader.ts`
- **依赖**: T010 (AgentLoop), T011 (Diff 引擎)
- **入参**: `contracts/stream-events.ts` 中的 9 种事件类型
- **出参**:
  - `env-loader.ts`: `loadApiKey() → string` — 读取校验 `.env` 中的 `DEEPSEEK_API_KEY`
  - `POST /api/chat` — SSE 流式端点
    - Request: `{ input: string }`（1-2000 字符校验）
    - Response: `text/event-stream`，逐条发送 `StreamEventPayload` JSON
    - heartbeat 每 10s
  - `POST /api/approve/plan` — Plan 审批
    - Request: `{ planId: string; decision: "approved"|"rejected"|"modified"; modifiedMarkdown?: string }`
    - Response: `{ success: boolean; nextState: TaskState }`
  - `POST /api/approve/diff` — Diff 审批
    - Request: `{ changeId: string; decision: "accepted"|"rejected"; applyToAll?: boolean }`
    - Response: `{ success: boolean; writtenToDisk: boolean }`
  - `GET /api/config` — 返回 `{ configured: boolean; model: string }`（不暴露 Key）
  - `GET /api/health` — 返回 `{ ok: true; ripgrep: boolean; nodeVersion: string }`
- **覆盖 FR**: FR-022 (流式响应)
- **覆盖 US**: US1, US3, US4 (API 通信层)

---

## Phase 4: 前端 UI

**目标**: IDE 四面板 UI 完整可用，对话面板支持流式渲染，Diff 面板支持逐文件审阅。

### T013 [P] CSS Design Token 系统 + 基础 UI 组件

- **文件**: `src/gui/app/globals.css`, `src/gui/app/providers.tsx`, `src/gui/app/layout.tsx`, `src/gui/components/ui/button.tsx`, `src/gui/components/ui/input.tsx`, `src/gui/components/ui/card.tsx`, `src/gui/components/ui/badge.tsx`, `src/gui/components/ui/toggle.tsx`, `src/gui/components/ui/icon-box.tsx`
- **入参**: `temp/app.html` 中的 CSS 自定义属性（暗/亮双主题 60+ 变量）
- **出参**:
  - `globals.css`: 完整 Design Token 系统
    - `:root` (亮主题 `#fafafa`/`#2f6feb`) + `[data-theme="dark"]` (暗主题 `#080b12`/`#3dd68c`)
    - 覆盖：颜色（bg/surface/fg/accent/success/warn/danger/muted/border）、字体（font-display/body/mono）、字号（text-2xs~2xl）、间距（space-1~8）、圆角（radius-xs~lg）、动效（ease-standard/motion-fast/base）、Diff 专用（diff-added-bg/removed-bg）
    - Reset、scrollbar、selection、动画（pulse/spin/blink/msgIn/fadeIn）
  - `providers.tsx`: `ThemeProvider` + `AgentStateProvider` (React Context)
  - `layout.tsx`: 根布局注入 CSS 变量 + Provider wrappers
  - 6 个 UI 组件（cva 变体模式）：
    - `button.tsx` — 7 variants × 4 sizes, `asChild` (Radix Slot)
    - `input.tsx` — Textarea 封装, focus ring 动画
    - `card.tsx` — hover 边框 + boxShadow transition
    - `badge.tsx` — 3 variants × 2 shapes × 2 sizes
    - `toggle.tsx` — 选项列表切换（主题切换用）
    - `icon-box.tsx` — 3 variants (accent/neutral/custom)
- **验证**: Storybook 中 6 个组件暗/亮双主题截图一致；`globals.css` 无未使用的 CSS 变量
- **覆盖 US**: US1~US4 (UI 基础)

### T014 [P] 布局组件：Topbar + FileTree + IDE Shell

- **文件**: `src/gui/components/layout/topbar.tsx`, `src/gui/components/layout/file-tree.tsx`, `src/gui/components/layout/ide-shell.tsx`, `src/gui/hooks/use-theme.ts`
- **依赖**: T013 (UI 组件 + CSS)
- **入参**: `temp/app.html` 中的 `.topbar`/`.filetree`/`.ide` 样式 + `plan.md` 中的模块接口
- **出参**:
  - `topbar.tsx`:
    - Props: `agentState`, `tokenUsed`, `tokenMax`, `theme`, `onThemeChange`
    - 品牌 "DeepCoder" + 状态指示灯（idle 绿/busy 黄动画）+ Token 计数 + 主题 Toggle
  - `file-tree.tsx`:
    - Props: `files: FileNode[]`, `activeFile?: string`, `onSelectFile`
    - 递归展开/折叠（folder 图标 ▸/▾）+ Active 高亮 + modified "·" 标记 + 深度缩进
  - `ide-shell.tsx`:
    - Props: `topbar`, `fileTree`, `mainContent`, `chatPanel` (ReactNode slots)
    - CSS Grid 四面板布局：`grid-template-rows: var(--topbar-height) 1fr auto`
  - `use-theme.ts`: `useTheme() → { theme, toggle, setTheme }` — 操作 `<html data-theme>`
- **覆盖 US**: US1~US4

### T015 对话面板：消息列表 + 流式渲染 + 工具调用可视化

- **文件**: `src/gui/components/chat/chat-panel.tsx`, `src/gui/components/chat/message-bubble.tsx`, `src/gui/components/chat/plan-card.tsx`, `src/gui/components/chat/tool-call-card.tsx`, `src/gui/components/chat/markdown-renderer.tsx`, `src/gui/components/input/input-area.tsx`, `src/gui/components/input/mode-badge.tsx`, `src/gui/hooks/use-agent.ts`, `src/gui/hooks/use-stream.ts`
- **依赖**: T012 (API 路由), T013 (UI 组件)
- **入参**: `contracts/stream-events.ts` 中的 SSE 事件类型
- **出参**:
  - `use-stream.ts`: `useStream() → { messages, send, isStreaming, error }` — SSE `EventSource` 消费，解析 9 种事件，累积消息列表
  - `use-agent.ts`: `useAgent() → { state, task, send, approvePlan, approveDiff, pause, resume, cancel }` — 封装 Agent 交互
  - `chat-panel.tsx`: 消息列表容器 + `@tanstack/react-virtual`（>500 条启用虚拟滚动，FR-025）
  - `message-bubble.tsx`: 3 种样式 — 用户消息（右对齐蓝底）、AI 消息（Markdown 渲染）、工具调用卡片
  - `plan-card.tsx`: 结构化计划展示 — 标题 + 步骤列表 + 修改文件 + 3 个按钮（批准/修改/重新生成，FR-005）。支持编辑计划文本（FR-006）
  - `tool-call-card.tsx`: 工具名称 + 状态（running spinner/success green/failed red/blocked red）+ 展开详情
  - `markdown-renderer.tsx`: `remark` + `rehype` 渲染 Agent Markdown 输出（FR-024）
  - `input-area.tsx`: 文本输入框（1-2000 字符限制）+ 发送按钮 + 暂停/继续/取消按钮（busy 时显示，FR-008）
  - `mode-badge.tsx`: 当前模式标签（Plan/Act/Idle）+ 状态指示
- **覆盖 FR**: FR-004, FR-005, FR-006, FR-008, FR-022, FR-023, FR-024, FR-025
- **覆盖 US**: US1, US3 (对话面板 + 流式 + Plan 审批)

### T016 Diff 审阅面板：Monaco 集成 + 逐文件 Accept/Reject

- **文件**: `src/gui/components/diff/diff-panel.tsx`, `src/gui/components/diff/diff-viewer.tsx`, `src/gui/components/diff/diff-file-list.tsx`, `src/gui/components/diff/diff-controls.tsx`, `src/gui/hooks/use-diff.ts`, `src/gui/app/page.tsx`
- **依赖**: T011 (Diff 引擎), T012 (API 路由), T014 (布局组件), T015 (对话面板)
- **入参**: `contracts/agent-tools.ts` 中的 `UnifiedDiff` 类型
- **出参**:
  - `use-diff.ts`: `useDiff() → { changes, activeChange, setActive, accept, reject, acceptAll }` — 管理 Change 列表状态
  - `diff-viewer.tsx`: Monaco `DiffEditor` 封装 — 左手原稿/右手修改稿，红色删除行/绿色新增行。Props: `original: string`, `modified: string`, `language?: string`。懒加载 Monaco（`@monaco-editor/react`），文件路径推断语言
  - `diff-file-list.tsx`: 变更文件侧栏 — 文件名 + `+N / -M` 统计 + pending/accepted/rejected 状态图标
  - `diff-controls.tsx`: Accept/Reject 按钮 + "全部批准"（>10 文件时出现，FR-021）+ 二进制文件特殊提示（"大小从 X 变为 Y"）
  - `diff-panel.tsx`: 容器组件 — 左侧文件列表 + 右侧 Diff 视图。处理空状态（无变更时提示"无待审阅的变更"）
  - `page.tsx`: IDE 主页 — 组装 `ide-shell(topbar, filetree, main=diff-panel, chat=chat-panel + input-area)`
- **覆盖 FR**: FR-016, FR-018, FR-021
- **覆盖 US**: US4 (图形化 Diff 审阅)

---

## 依赖关系图

```
Phase 1: 基础设施
  T001 (项目骨架) ──┬── T002 (类型/常量/错误) [P]
                    │
                    └── T003 (状态机/PlanBuilder) [P] ──┐
                                                        │
Phase 2: Agent 引擎                                      │
  T004 (ripgrep/上下文引擎) ── T005 (工具集/注册) ──────┤
                              │                          │
  T006 (路径守卫/敏感检测) ──┤                          │
                              │                          │
                              ├── T007 (Planning MW) ───┤
                              ├── T008 (Guard MW) ──────┤
                              ├── T009 (Approval MW) ───┤
                              └── T010 (Context MW + Loop)
                                                        │
Phase 3: API + Diff                                      │
  T011 (Diff 引擎) ──┬── T012 (API 路由) ───────────────┘
                     │
Phase 4: 前端 UI                                         │
  T013 (CSS + UI组件) [P] ── T014 (布局组件) [P] ── T015 (对话面板)
                                                       │
                     T011 ──────────────────── T016 (Diff面板 + page.tsx)
                                                       │
                                                  MVP 就绪
```

## 并行执行策略

```bash
# Phase 1 — 全部可并行
T001 & T002 & T003 &

# Phase 2 — T004→T005 串行；T006 独立可并行
T004 → T005 &
T006 &

# T005 + T006 就绪后 → 4 个 Middleware 可并行
T007 & T008 & T009 &
→ T010 (依赖全部 Middleware)

# Phase 3 — T011 独立
T011 → T012

# Phase 4 — T013→T014→T015 串行；T016 可以与 T015 部分并行
T013 → T014 → T015 &
          T011 → T016
```

## FR 覆盖矩阵

| FR | 描述 | 覆盖任务 |
|----|------|---------|
| FR-001 | 自然语言输入 1-2000 字符 | T010, T012 |
| FR-002 | Plan 模式仅只读工具 | T005, T007 |
| FR-003 | Act 模式完整工具集 | T005, T007 |
| FR-004 | 结构化计划展示 | T003, T015 |
| FR-005 | 批准/修改/重新生成选项 | T003, T015 |
| FR-006 | 用户编辑计划 | T003, T015 |
| FR-007 | 25 步上下文摘要 | T008, T010 |
| FR-008 | 暂停/取消按钮 | T008, T010, T015 |
| FR-009 | 取消不回滚已写入 | T010 |
| FR-010 | API 失败恢复 | T010 |
| FR-011 | 正则搜索返回路径/行号/内容 | T004 |
| FR-012 | glob 过滤搜索结果 | T004 |
| FR-013 | 结果 >500 截断 | T004 |
| FR-014 | 跳过二进制和大文件 | T004 |
| FR-015 | 遵循 .gitignore | T004 |
| FR-016 | 左右对比 Diff 视图 | T011, T016 |
| FR-017 | 文件写入前审批 UI | T009, T012 |
| FR-018 | 逐文件 Accept/Reject | T009, T016 |
| FR-019 | 越界路径拒绝 | T006, T008 |
| FR-020 | 系统目录路径拒绝 | T006 |
| FR-021 | >10 文件"全部批准" | T009, T016 |
| FR-022 | 流式展示首个 Token | T012, T015 |
| FR-023 | 工具调用状态展示 | T015 |
| FR-024 | Markdown 渲染 | T015 |
| FR-025 | >500 条虚拟滚动 | T015 |
| FR-026 | 文件写入 100% 审批 | T008, T009 |
| FR-027 | Plan 模式 100% 阻止写入 | T007 |
| FR-028 | API Key 仅 .env | T001, T012 |
| FR-029 | 文件操作约束根目录边界 | T006 |

**覆盖**: 29/29 MVP FRs ✅ | Deferred FR-D01~D09 不在 MVP 范围

## 实现顺序（单人）

```
Day 1-2:  T001 + T002 + T003 → Phase 1 完成 checkpoint
Day 3-5:  T004 + T005 + T006 → 工具集就绪 checkpoint
Day 6-8:  T007 + T008 + T009 → Middleware 链就绪 checkpoint
Day 9-10: T010 + T011 → Agent 循环 + Diff 引擎 就绪 checkpoint
Day 11:   T012 → API 层就绪，可 curl 测试
Day 12-13: T013 + T014 → UI 骨架可见
Day 14-15: T015 + T016 → 完整闭环可用 → 端到端验证
```
