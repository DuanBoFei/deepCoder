# Implementation Plan: DeepCoder Agent Core MVP

**Branch**: `001-agent-core-mvp` | **Date**: 2026-05-24 | **Spec**: [spec.md](./spec.md)
**Input**: Feature specification from `specs/001-agent-core-mvp/spec.md`

## Summary

实现 DeepCoder MVP 核心闭环：用户以自然语言下达编码任务 → Agent 搜索代码库理解上下文 → 生成结构化 Plan 等待审批 → 用户批准后 Act 模式执行文件修改 → 可视化 Diff 逐文件审阅 → Accept/Reject 写入磁盘。基于 DeepAgents TS Middleware 链架构，Plan/Act 双模分离，三个 HITL 门控点（Plan 审批、文件写入审批、工作区边界强制）。Web-first（Next.js + React + shadcn/ui），本地文件系统 + 本地 API Key 存储，v1.0 无数据库、无会话持久化。

## Technical Context

**Language/Version**: TypeScript 5.x, Node.js ≥ 20
**Primary Dependencies**: DeepAgents TS (v1.8.5+), Next.js (App Router), React 18/19, shadcn/ui, Monaco Editor, ripgrep
**Storage**: 本地文件系统（API Key 存 `.env`，会话状态仅浏览器内存，关闭即丢失）
**Testing**: Vitest + React Testing Library + Playwright（E2E）
**Target Platform**: Web 端（Next.js 开发服务器，现代浏览器 Chrome/Firefox/Edge 最新两个大版本）；Electron 桌面端推迟 v1.1
**Project Type**: Web application（全栈 TypeScript，Agent 编排在 Node.js 服务端，UI 在浏览器端）
**Performance Goals**: Plan 首个 Token 流式展示 ≤ 3s（p95 API 正常时）；ripgrep 搜索 95 万行代码 ≤ 0.5s；10 万行 Diff 渲染 ≤ 2s
**Constraints**: 文件写入 100% 经用户审批无绕过；Plan 模式 100% 阻止写入；文件操作约束在工作区根目录边界内；API Key 仅存本地 `.env`；v1.0 不引入数据库/容器/语义检索
**Scale/Scope**: 单用户单项目模式，MVP 仅 P1 的 4 个 User Story，目标 Task 完成率 ≥70%

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

| 宪法原则 | 状态 | 说明 |
|----------|:----:|------|
| **I. Technology Stack Mandate** | ⚠️ 部分冲突 | 宪法锁定 React 18 + Vite + Tailwind，但当前架构基线（CLAUDE.md）已锁定 Next.js + React + shadcn/ui。**裁决**：由于 Next.js App Router API Routes 承载 Agent 编排逻辑（需要 Node.js 服务端运行时），Vite SPA 无法满足 Agent 服务端需求，本次 MVP 采用 CLAUDE.md 栈。宪法需在后续修订中同步。 |
| **II. Code Standards** | ✅ 通过 | 共享类型置 `packages/shared`（monorepo 阶段）；API Key 仅 `.env` 不暴露前端（FR-028）；文件操作约束工作区边界（FR-029）；命令执行不在 MVP 范围（deferred） |
| **III. Project Positioning** | ✅ 通过 | 本地工具（Agent 运行在本地 Node.js，Web UI 为界面壳）；分发形态待定（v1.0 先 `npm run dev` 启动，v1.1 考虑 `npx` 分发）；License Apache 2.0（与宪法 MIT 有差异，当前决策汇总 §3.3 已锁定 Apache 2.0） |
| **IV. Development Discipline** | ✅ 通过 | Spec 先行（本 spec.md 已完成）；TDD 强制（tasks.md 将包含测试编写步骤）；Storybook 验证（UI 组件将包含 Storybook stories） |

**Gate 结论**: 通过。两处冲突已记录且有合理裁决，不阻塞实现。宪法需在 v1.0 上线前修订以同步技术栈和 License 变化。

## Project Structure

### Documentation (this feature)

```text
specs/001-agent-core-mvp/
├── spec.md                  # 需求规格（已完成，250 行）
├── plan.md                  # 本文件 — 技术实现方案
├── research.md              # Phase 0 — 技术调研与决策记录
├── data-model.md            # Phase 1 — 核心数据实体与状态机
├── quickstart.md            # Phase 1 — 开发者快速上手指南
├── contracts/               # Phase 1 — 接口契约定义
│   ├── agent-tools.ts       # Agent 工具集 TypeScript 接口
│   ├── hitl-gates.ts        # HITL 审批门控协议
│   └── stream-events.ts     # SSE 流式事件契约
└── checklists/
    └── requirements.md      # 需求质量检查清单
```

### Source Code (repository root)

```text
deepCoder/
├── package.json                     # 项目根配置（npm workspace 预留）
├── tsconfig.json                    # TypeScript 根配置
├── next.config.ts                   # Next.js 配置
├── .env                             # 用户 API Key（DEEPSEEK_API_KEY=sk-xxx）
├── .gitignore                       # 排除 .env, node_modules, .next, dist
├── .eslintrc.json                   # ESLint 配置
├── vitest.config.ts                 # 测试配置
│
├── src/                             # 应用源代码
│   ├── agent/                       # ═══ Agent 核心（DeepAgents Middleware 链）════
│   │   ├── agent-loop.ts            # Agent 主循环：createAgent + Middleware 编排
│   │   ├── middlewares/
│   │   │   ├── planning-middleware.ts   # Plan/Act 模式切换 + 只读工具约束
│   │   │   ├── approval-middleware.ts   # HITL 审批门控（interruptOn 封装）
│   │   │   ├── guard-middleware.ts      # 安全护栏：步数上限/Token 监控/工作区边界
│   │   │   └── context-middleware.ts    # 上下文管理：摘要触发 + 历史压缩
│   │   ├── plan-builder.ts          # Plan 对象构建与结构化输出
│   │   └── state-machine.ts         # Agent 状态机：idle→planning→plan-review→acting→diff-review
│   │
│   ├── tools/                       # ═══ 工具定义（Agent 可调用工具集）════
│   │   ├── search/
│   │   │   ├── grep-tool.ts         # ripgrep 正则搜索工具（FR-011~015）
│   │   │   ├── glob-tool.ts         # 文件 glob 匹配工具
│   │   │   └── read-tool.ts         # 文件内容读取工具
│   │   ├── file/
│   │   │   ├── write-tool.ts        # 文件写入工具（含审批门控，FR-017）
│   │   │   └── edit-tool.ts         # 文件编辑工具（含审批门控）
│   │   └── tool-registry.ts         # 工具注册中心（Plan/Act 模式动态工具集）
│   │
│   ├── context/                     # ═══ 上下文索引（代码库理解）════
│   │   ├── search-engine.ts         # ripgrep 封装（js 调用 rg 进程）
│   │   ├── file-indexer.ts          # 文件树扫描 + .gitignore 规则应用
│   │   └── gitignore-parser.ts      # .gitignore 规则解析
│   │
│   ├── hitl/                        # ═══ 审批引擎（HITL 安全协议）════
│   │   ├── approval-engine.ts       # 审批流程引擎（pending→approved→rejected）
│   │   ├── path-guard.ts            # 工作区边界检查 + 高危路径拦截
│   │   └── sensitive-file-detect.ts # 敏感文件检测（.env, .secret, 密钥文件）
│   │
│   ├── diff/                        # ═══ Diff 计算引擎 ════
│   │   ├── compute-diff.ts          # 基于 jsdiff 的 Diff 计算
│   │   └── binary-detect.ts         # 二进制文件检测
│   │
│   ├── gui/                         # ═══ Web 前端（Next.js + React + shadcn/ui）════
│   │   ├── app/                     # Next.js App Router 页面
│   │   │   ├── layout.tsx           # 根布局：CSS 变量注入 + 主题 Provider
│   │   │   ├── page.tsx             # 主页面：四面板 IDE 布局
│   │   │   ├── globals.css          # 全局样式：CSS 自定义属性 + Reset + 动画
│   │   │   └── providers.tsx        # React Context Provider（主题/Agent 状态）
│   │   ├── components/
│   │   │   ├── layout/              # 布局组件
│   │   │   │   ├── topbar.tsx       # 顶部栏：品牌 + 状态指示灯 + Token 计数 + 主题切换
│   │   │   │   ├── file-tree.tsx    # 文件树：递归展开 + Active 状态 + 修改标记
│   │   │   │   └── ide-shell.tsx    # IDE 外壳：CSS Grid 四面板布局
│   │   │   ├── chat/                # 对话面板组件
│   │   │   │   ├── chat-panel.tsx   # 消息列表容器（含虚拟滚动 FR-025）
│   │   │   │   ├── message-bubble.tsx  # 消息气泡：用户/AI/工具调用三种样式
│   │   │   │   ├── plan-card.tsx    # Plan 卡片：结构化展示 + 审批按钮
│   │   │   │   ├── tool-call-card.tsx  # 工具调用卡片：名称 + 状态 + 展开详情
│   │   │   │   └── markdown-renderer.tsx  # Markdown 渲染（FR-024）
│   │   │   ├── diff/                # Diff 审阅面板组件
│   │   │   │   ├── diff-panel.tsx   # Diff 面板容器：文件列表 + 对比视图
│   │   │   │   ├── diff-viewer.tsx  # Monaco DiffEditor 封装
│   │   │   │   ├── diff-file-list.tsx  # 变更文件列表（文件名 + 统计 + Accept/Reject）
│   │   │   │   └── diff-controls.tsx   # 操作按钮组（逐文件 + 全部批准）
│   │   │   ├── input/               # 输入区组件
│   │   │   │   ├── input-area.tsx   # 输入区域容器：模式标识 + 输入框 + 发送按钮
│   │   │   │   └── mode-badge.tsx   # 模式标识（Plan/Act/idle）
│   │   │   └── ui/                  # 基础 UI 组件（shadcn/ui 模式）
│   │   │       ├── button.tsx       # 按钮（7 variants: primary/secondary/ghost/success/danger/sm/icon）
│   │   │       ├── input.tsx        # 输入框
│   │   │       ├── card.tsx         # 卡片
│   │   │       ├── badge.tsx        # 徽章
│   │   │       ├── toggle.tsx       # 开关/切换
│   │   │       └── icon-box.tsx     # 图标容器
│   │   └── hooks/                   # React Hooks
│   │       ├── use-agent.ts         # Agent 状态管理 Hook
│   │       ├── use-stream.ts        # SSE 流式响应 Hook
│   │       ├── use-diff.ts          # Diff 状态管理 Hook
│   │       └── use-theme.ts         # 主题切换 Hook
│   │
│   ├── api/                         # ═══ API 路由层（Next.js API Routes）════
│   │   ├── chat/
│   │   │   └── route.ts             # POST /api/chat — Agent 对话入口（SSE 流式）
│   │   ├── approve/
│   │   │   ├── plan/route.ts        # POST /api/approve/plan — Plan 审批
│   │   │   └── diff/route.ts        # POST /api/approve/diff — Diff 逐文件审批
│   │   ├── config/
│   │   │   └── route.ts             # GET/POST /api/config — API Key 验证 + 配置
│   │   └── health/
│   │       └── route.ts             # GET /api/health — 健康检查
│   │
│   ├── lib/                         # ═══ 公共库（工具函数/常量/类型）════
│   │   ├── constants.ts             # 全局常量（步数上限 25、Token 上限 200K、搜索截断 500）
│   │   ├── types.ts                 # 共享 TypeScript 类型（Task/Plan/Change/ToolCall/Approval）
│   │   ├── errors.ts               # 标准化错误类型（ToolError, ConfigError, AuthError）
│   │   └── utils.ts                 # 通用工具函数
│   │
│   └── server/                      # ═══ 服务端仅有的代码（不渲染到浏览器）════
│       ├── env-loader.ts            # .env 文件加载 + 校验（DEEPSEEK_API_KEY）
│       └── ripgrep.ts               # ripgrep 子进程调用封装
│
├── tests/                           # 测试
│   ├── unit/                        # 单元测试
│   │   ├── agent/                   # Agent 主循环测试（state-machine, plan-builder）
│   │   ├── tools/                   # 工具测试（grep-tool, glob-tool, write-tool）
│   │   ├── hitl/                    # 审批引擎测试（approval-engine, path-guard, sensitive-detect）
│   │   └── diff/                    # Diff 计算测试（compute-diff, binary-detect）
│   ├── integration/                 # 集成测试
│   │   ├── agent-loop.test.ts       # Agent 完整循环测试（Plan→审批→Act→Diff）
│   │   └── hitl-gates.test.ts       # HITL 门控集成测试（Plan 模式拦截写入等）
│   └── e2e/                         # E2E 测试（Playwright）
│       ├── task-flow.test.ts        # 完整任务流程 E2E
│       └── approval-flow.test.ts    # 审批流程 E2E
│
├── temp/                            # 设计原型（参考，非源码）
│   ├── index.html                   # 启动页
│   ├── app.html                     # IDE 原型（暗/亮主题）
│   └── landing.html                 # 落地页
│
└── specs/                           # 所有设计文档（已完成）
```

**Structure Decision**: 采用单一 Next.js 应用结构（非 monorepo）。原因：MVP 仅 Web 端，Electron 端推迟到 v1.1。当 v1.1 启动时，将按 05-决策汇总 §5 的 `packages/core` + `packages/ui` + `packages/shared` 结构拆分为 monorepo。当前 `src/` 目录按模块职责分区（agent / tools / context / hitl / diff / gui / api / lib / server），为后续 monorepo 拆分提供天然边界。

## Core Data Flow

### 1. 完整任务执行流程

```
用户输入自然语言任务
        │
        ▼
┌─────────────────────────────────────┐
│  1. Chat Panel (gui/chat)           │
│     用户消息 → POST /api/chat (SSE)  │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  2. Context Indexing (context/)     │
│     扫描项目文件树                   │
│     加载 .gitignore 规则             │
│     构建上下文注入 Agent              │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  3. Plan Mode (agent/middlewares)   │
│     Agent 只读探索代码库：           │
│     grep-tool (ripgrep 搜索)        │
│     glob-tool (文件匹配)            │
│     read-tool (文件读取)            │
│                                     │
│     → planning-middleware 确保      │
│       仅只读工具可用                 │
│     → guard-middleware 监控         │
│       步数/Token/边界               │
│     → 生成结构化 Plan (plan-builder)│
└──────────────┬──────────────────────┘
               │ SSE: plan_generated 事件
               ▼
┌─────────────────────────────────────┐
│  4. Plan Review (HITL Gate 1)       │
│     plan-card.tsx 展示结构化计划     │
│     用户选择：                       │
│     [✓ 批准] [✎ 修改] [↻ 重新生成]  │
└──────────────┬──────────────────────┘
               │ 批准 → POST /api/approve/plan
               ▼
┌─────────────────────────────────────┐
│  5. Act Mode (agent/middlewares)    │
│     planning-middleware 切换到      │
│     完整工具集（含 write-tool 等）   │
│     Agent 逐步执行 Plan：            │
│                                     │
│     每步文件写入 →                   │
│     ┌──────────────────────┐        │
│     │ approval-middleware   │        │
│     │ interruptOn() 暂停     │        │
│     │ → 用户审批后继续      │        │
│     └──────────────────────┘        │
│                                     │
│     guard-middleware:               │
│     → 步数 ≤ 25 (FR-007)           │
│     → Token ≤ 180K (FR-*)          │
│     → 路径在工作区内 (FR-029)       │
└──────────────┬──────────────────────┘
               │ SSE: tool_call → diff_ready 事件
               ▼
┌─────────────────────────────────────┐
│  6. Diff Review (HITL Gate 2)       │
│     diff-viewer.tsx 展示左右对比     │
│     用户逐文件操作：                 │
│     [Accept] → 写入磁盘             │
│     [Reject] → 丢弃变更             │
│     [全部批准] → 批量写入 (FR-021)  │
│                                     │
│     路径守卫 (hitl/path-guard)：    │
│     → 越界路径直接拒绝 (FR-019)     │
│     → 敏感文件警告 (FR-*)           │
└──────────────┬──────────────────────┘
               │ Accept → POST /api/approve/diff
               ▼
          ✅ 任务完成
```

### 2. 状态机流转

```
  idle ──→ planning ──→ plan-review ──→ acting ──→ diff-review ──→ idle
   ▲                       │               │            │             │
   │                       │               │            │             │
   └─────── 取消/拒绝 ──────┘               │            │             │
                                           │            │             │
                                  暂停 ←───┘            │             │
                                    │                    │             │
                                    └── 继续 ───────────┘             │
                                                                       │
                              错误/重试 ──────────────────────────────┘
```

### 3. SSE 事件流（/api/chat）

```
Client (SSE Consumer)         Server (Agent Loop)
       │                            │
       │──── POST /api/chat ───────→│ 创建 Agent + Middleware 链
       │                            │
       │←─── event: status ─────────│ { state: "planning" }
       │←─── event: stream ─────────│ "正在分析项目结构..."
       │←─── event: tool_call ──────│ { tool: "grep", args: {...} }
       │←─── event: tool_result ────│ { output: "...", elapsed: 0.3s }
       │←─── event: plan ───────────│ { plan: {...}, files: [...] }
       │                            │
       │── [用户审批] ─────────────→│ POST /api/approve/plan
       │                            │
       │←─── event: status ─────────│ { state: "acting" }
       │←─── event: tool_call ──────│ { tool: "write_file", args: {...} }
       │←─── event: interrupt ──────│ { gate: "file_write", diff: {...} }
       │                            │
       │── [用户审批 Diff] ────────→│ POST /api/approve/diff
       │                            │
       │←─── event: stream ─────────│ "任务完成！修改了 3 个文件"
       │←─── event: done ───────────│ { token_used: 45000, elapsed: 120s }
```

## Dependencies

### Runtime Dependencies

| 包 | 版本 | 用途 | 选择原因 |
|---|------|------|---------|
| `deepagents` | ^1.8.5 | Agent 编排核心 | Middleware 链 + Planning + HITL `interruptOn` |
| `@langchain/core` | ^0.3.x | LLM 抽象层 | DeepAgents 的底层依赖 |
| `next` | ^15.x | Web 框架 | App Router + API Routes 承载 Agent 逻辑 |
| `react` / `react-dom` | ^18.x / ^19.x | UI 框架 | shadcn/ui + Monaco Editor 依赖 |
| `@monaco-editor/react` | ^4.x | 代码编辑器 | Diff 对比视图（FR-016），VSCode 同款引擎 |
| `jsdiff` | ^5.x | Diff 计算引擎 | Unified Diff 格式生成，轻量无依赖 |
| `zod` | ^3.x | 类型校验 | 工具参数校验 + API 请求验证 |
| `class-variance-authority` | ^0.7.x | 组件变体管理 | shadcn/ui 模式的核心依赖 |
| `lucide-react` | ^0.x | 图标库 | shadcn/ui 默认图标集 |
| `rehype` / `remark` 系列 | latest | Markdown 渲染 | Agent 输出 Markdown → React（FR-024） |

### Dev Dependencies

| 包 | 用途 |
|---|------|
| `vitest` | 单元测试 + 集成测试 |
| `@testing-library/react` | React 组件测试 |
| `playwright` | E2E 浏览器测试 |
| `typescript` | 类型检查（strict mode） |
| `eslint` + `@typescript-eslint` | 代码规范 |
| `prettier` | 代码格式化 |
| `storybook` | UI 组件独立开发与预览 |

### External Tools (System)

| 工具 | 用途 | 安装方式 |
|------|------|---------|
| `ripgrep` (rg) | 代码搜索主力引擎 | 用户自行安装（`winget install BurntSushi.ripgrep.MSVC`），Agent 启动时检测可用性 |
| Node.js ≥ 20 | 运行时 | 用户自行安装 |

### No Dependencies

- ❌ 无数据库（v1.0 不引入 SQLite/better-sqlite3）
- ❌ 无 Docker（不引入）
- ❌ 无向量数据库（语义索引推迟 v1.1）
- ❌ 无 session store（会话关闭即丢失）

## Design Reference: temp/ Prototypes

`temp/` 目录包含三个 HTML 原型文件，作为前端实现的视觉参考而非可复用代码。关键提取：

### 复用的设计资产（非代码）

| 资产 | 来源 | 在 src/ 中的落地 |
|------|------|-----------------|
| CSS 自定义属性（暗/亮双主题） | `temp/app.html` L14-93 | `src/gui/app/globals.css` — 完整 Design Token 系统 |
| 暗主题 `#080b12` 画布 + `#3dd68c` 绿色强调 | `temp/app.html` L69-93 | CSS variables `--accent` |
| 亮主题 `#fafafa` bg + `#2f6feb` 蓝色强调 | `temp/app.html` L14-66 | `[data-theme="light"]` 覆盖 |
| 四面板 IDE 布局 (CSS Grid) | `temp/app.html` `.ide` (L124-129) | `src/gui/components/layout/ide-shell.tsx` |
| 文件树递归渲染 + active 状态 + 修改标记 | `temp/app.html` JS ~L800-880 | `src/gui/components/layout/file-tree.tsx` |
| 对话消息三态（user/ai/tool_call） | `temp/app.html` `.msg` 系列样式 | `src/gui/components/chat/` |
| Topbar: 品牌 + 状态点 + Token + 主题切换 | `temp/app.html` L132-200 | `src/gui/components/layout/topbar.tsx` |
| Diff 面板左右对比（`.diff-line.added` / `.diff-line.removed`） | `temp/app.html` CSS ~L700-760 | `src/gui/components/diff/diff-viewer.tsx` |
| 5 种按钮变体 × 4 尺寸 | `temp/app.html` `.btn-*` 样式 | `src/gui/components/ui/button.tsx` (cva) |
| 状态机 JS 实现（STATE + simulateAgentFlow） | `temp/app.html` JS ~L900-1050 | 参考 `src/agent/state-machine.ts` 设计 |

### 不复用的部分

- HTML/CSS/JS 全部为演示原型代码，不直接复制到 TypeScript/React 组件
- 原型中的 `simulateAgentFlow` 为前端模拟，实际 Agent 循环在 Node.js 服务端运行
- 原型无真实 ripgrep 集成、无真实 DeepSeek API 调用、无真实文件系统操作

## Integration Strategy

由于项目为 greenfield（无现有 `src/` 代码），集成策略聚焦于模块间接口对齐：

### 1. 模块集成顺序

```
Phase 1: 基础设施 (P0)
├── src/lib/types.ts          ← 所有模块的共享类型定义
├── src/lib/constants.ts      ← 全局常量
├── src/lib/errors.ts         ← 错误类型体系
├── package.json + tsconfig   ← 项目骨架
└── .env 加载机制              ← 环境变量校验

Phase 2: Agent 核心 (P0)
├── src/agent/state-machine.ts
├── src/agent/plan-builder.ts
├── src/tools/tool-registry.ts
├── src/agent/middlewares/    ← 4 个 Middleware
└── src/agent/agent-loop.ts   ← 集成所有 Middleware

Phase 3: 工具集 (P0)
├── src/tools/search/         ← ripgrep + glob + read
├── src/tools/file/           ← write + edit（含审批拦截）
├── src/context/              ← ripgrep 进程管理 + .gitignore
└── src/server/               ← 服务端独有代码

Phase 4: HITL 审批引擎 (P0)
├── src/hitl/approval-engine.ts
├── src/hitl/path-guard.ts
└── src/diff/compute-diff.ts  ← jsdiff 封装

Phase 5: API 路由 (P1)
├── src/api/chat/route.ts     ← Agent SSE 流式入口
├── src/api/approve/          ← 审批端点
└── src/api/config/           ← 配置管理

Phase 6: 前端 UI (P1)
├── src/gui/app/globals.css   ← Design Token 系统
├── src/gui/components/ui/    ← 基础组件（button/input/card/badge/toggle/icon-box）
├── src/gui/components/layout/← Topbar + FileTree + IDE Shell
├── src/gui/components/chat/  ← 对话面板（含流式渲染）
├── src/gui/components/diff/  ← Diff 审阅面板（Monaco 封装）
└── src/gui/components/input/ ← 输入区
```

### 2. 模块间接口

```
gui/chat/chat-panel.tsx
    │ useStream() → fetch('/api/chat', SSE)
    ▼
api/chat/route.ts
    │ 创建 AgentLoop 实例
    ▼
agent/agent-loop.ts
    │ createAgent({ tools: toolRegistry.planTools(), middlewares: [...] })
    ▼
agent/middlewares/planning-middleware.ts
    │ 根据状态机切换工具集
    ▼
tools/tool-registry.ts       tools/search/grep-tool.ts
    │                            │
    │ 返回对应模式工具列表         │ spawn('rg', [...args])
    ▼                            ▼
tools/file/write-tool.ts      context/search-engine.ts
    │                            │
    │ 触发 approval-middleware     │ ripgrep 子进程通信
    ▼                            ▼
hitl/approval-engine.ts       context/gitignore-parser.ts
    │
    │ interruptOn → SSE 发送 → 等待 POST /api/approve/diff
    ▼
diff/compute-diff.ts → 返回 unified diff → gui/diff/diff-viewer.tsx
```

### 3. DeepAgents TS 集成模式

```typescript
// agent/agent-loop.ts — 核心集成点
import { createAgent } from "deepagents";
import { planningMiddleware } from "./middlewares/planning-middleware";
import { approvalMiddleware } from "./middlewares/approval-middleware";
import { guardMiddleware } from "./middlewares/guard-middleware";
import { contextMiddleware } from "./middlewares/context-middleware";
import { toolRegistry } from "../tools/tool-registry";

export async function createAgentLoop(config: AgentConfig) {
  return createAgent({
    model: config.model,           // DeepSeek V4 Pro via @langchain/core
    tools: toolRegistry.planTools(), // Plan 模式初始工具集
    middleware: [
      contextMiddleware,            // 上下文注入 + 摘要触发
      planningMiddleware,           // Plan/Act 模式切换
      guardMiddleware,              // 安全护栏（步数/Token/边界）
      approvalMiddleware,           // HITL 门控（interruptOn）
    ],
    checkpointer: new MemorySaver(), // v1.0 内存存储，无持久化
  });
}
```

## Risk Assessment

### 高优先级风险

| # | 风险 | 概率 | 影响 | 缓解措施 |
|---|------|:---:|:---:|------|
| R1 | **DeepAgents TS `interruptOn` 不可靠**（已知 bug #131） | 中 | 高 | Phase 1 最小脚本验证；若不可用，自建 `SafeInterruptMiddleware` 替代 HITL 门控 |
| R2 | **DeepSeek V4 Pro tool calling 质量不达标**（错误率 >30%） | 中 | 高 | 每次任务记录工具调用准确率；若超阈值，降级到备选模型（如 Claude Sonnet）或降低任务复杂度 |
| R3 | **Token 消耗失控**（单任务 >200K） | 中 | 高 | GuardMiddleware 实时监控 + 预算硬限制 + 自动摘要触发；API 费用仪表板实时展示 |

### 中优先级风险

| # | 风险 | 概率 | 影响 | 缓解措施 |
|---|------|:---:|:---:|------|
| R4 | **Monaco Editor Diff 模式在 10 万行文件性能不达标**（>2s SC-004） | 低 | 中 | Monaco 内置虚拟化 + 仅加载变更行周边的可视区域；Phase 3 用测试文件验证 |
| R5 | **ripgrep 子进程稳定性**（Windows 路径编码问题） | 低 | 中 | 所有 ripgrep 调用统一使用 UTF-8 编码 + `--path-separator /`；CI 仅在 Windows 环境验证 |
| R6 | **Next.js 服务端 SSE 长连接超时**（>30s 无事件） | 低 | 中 | SSE heartbeat 每 10s 发送 keepalive；连接断开自动重建 |
| R7 | **虚拟滚动（FR-025）在流式消息场景闪烁**（新消息不断进入） | 低 | 低 | `@tanstack/react-virtual` 动态高度模式 + 用户主动滚动到底部时锁定跟随 |

### 已规避的风险（不在 MVP 范围）

- ❌ Electron IPC 安全模型（推迟 v1.1）
- ❌ QuickJS WASM 沙箱逃逸（推迟 v1.0 post-MVP）
- ❌ Shell 命令注入攻击（推迟 v1.0 post-MVP）
- ❌ 会话持久化数据丢失（v1.0 不做持久化，已明确告知用户）
- ❌ 多用户并发/隔离（v1.0 单用户模式）

## Complexity Tracking

> 无宪法违规需要豁免。项目采用单一 Next.js 应用结构（非 monorepo），组件/模块数量在 MVP 合理范围内。测试覆盖率目标 ≥80%（Agent 核心 + HITL 审批 100%）。
