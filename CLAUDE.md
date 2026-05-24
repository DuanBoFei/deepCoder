# CLAUDE.md

## Project Identity

**DeepCoder** — 独立、可扩展的 AI 编码代理。让 solo developer 用自然语言驱动完整编码任务，通过可控的 Human-in-the-Loop（HITL）审批保证安全性。

- **用户画像**：Vibe Coding Solo Developer（就是我），TypeScript/Node.js/React 技术栈
- **模型**：DeepSeek V4 Pro（主力推理）+ DeepSeek Flash（快速/降级），用户自己的 API Key 直连
- **语言**：界面中文，代码英文
- **许可**：Apache 2.0

## Current Phase

**PRD 已批准 → 即将进入 TRD + 实现阶段。** 架构基线已锁定，不应在后续讨论中重新争辩。

- 上一里程碑：PRD v1.0（`specs/prd.md`）
- 下一里程碑：TRD 技术方案（M2, 目标 2026-06-01）

## Architecture Baseline (LOCKED)

架构基线决策：**Cline + Goose 复合策略（"C2' 变体"）** — `specs/research/06-架构基线决策.md`

| 模块 | 参考来源 | 处理方式 |
|------|---------|---------|
| Agent 编排（主循环） | Cline Task Executor | 架构参考 → DeepAgents Middleware |
| Agent 编排（Plan/Act） | Cline Plan/Act 双模 | 架构参考 → 自定义 PlanningMiddleware |
| MCP 集成层 | Cline 100+ MCP 生态 | 直接复用社区 MCP Server |
| Diff/审阅 UI | Cline + Continue.dev + Monaco | 参考架构 + 自建组件 |
| 桌面架构（IPC） | Goose Electron Desktop | 架构参考（v1.1） |
| Web 端 GUI 布局 | OpenHands 四面板 IDE | UX 参考 |
| 上下文索引 | Agentic Search (ripgrep) + Tree-sitter | 自建 |
| 工具沙箱（Web） | @langchain/quickjs + Daytona/E2B | 独立选型 |

**核心原则**：Cline 提供 Agent 编排参考（100% TS），Goose 提供桌面 IPC 安全参考（TS UI 层），沙箱/上下文独立选型。

## Tech Stack

| 层 | 选择 | 约束 |
|----|------|------|
| Agent 引擎 | DeepAgents TS（LangChain 生态） | Apache 2.0，锁定 v1.8.5+ |
| 运行时 | TypeScript 5.x, Node.js ≥ 20 | 全栈 TS |
| Web 前端 | Next.js + React + shadcn/ui | v1.0 Web-first |
| 桌面 | Electron（v1.1） | 参考 Goose IPC 安全模型 |
| 代码搜索 | ripgrep（本地） | 主力搜索，语义索引推迟 v1.1 |
| 沙箱 | QuickJS WASM | v1.0 仅 JS/TS，多语言推迟 v1.1 |
| Diff 渲染 | Monaco Editor DiffEditor | 左右对比视图 |

## Directory Structure

```
deepCoder/
├── specs/                         # 设计文档（当前阶段主要产物）
│   ├── prd.md                     # 产品需求文档
│   └── research/                  # 调研 + 架构决策
│       ├── 01-产品形态.md
│       ├── 02-上下文与代码源.md
│       ├── 03-开源项目.md
│       ├── 04-实现方案.md
│       ├── 05-决策汇总.md
│       ├── 06-架构基线决策.md      # ⭐ 架构基线（LOCKED）
│       └── debate/                # 法庭辩论产物
├── .claude/                       # Claude Code 配置
│   └── skills/                    # 项目级 Skills
│       ├── adversarial-architecture-selection/
│       └── prd-writer/
├── src/                           # 源代码（待创建）
│   ├── agent/                     # Agent 核心（DeepAgents Middleware 链）
│   ├── tools/                     # 工具定义（搜索/文件/沙箱/Shell）
│   ├── sandbox/                   # QuickJS WASM 沙箱
│   ├── gui/                       # Web 前端（四面板 IDE）
│   └── ipc/                       # IPC 通道（v1.1 Electron）
└── tests/                         # 测试（待创建）
```

## Key Reference Files

按优先级排列：

1. `specs/prd.md` — 产品需求，所有实现决策的源头
2. `specs/research/06-架构基线决策.md` — 架构基线 + 复用矩阵（LOCKED）
3. `specs/research/05-决策汇总.md` — 技术选型决策汇总
4. `specs/research/04-实现方案.md` — 实现方案细节
5. `specs/research/03-开源项目.md` — 开源项目调研（DeepAgents/Cline/Goose/OpenHands）

## Code Conventions

- **TypeScript strict mode**，所有公共 API 带类型签名
- **文件命名**：kebab-case（`agent-loop.ts`, `diff-panel.tsx`）
- **目录命名**：kebab-case（`src/agent/`, `src/tools/`）
- **React 组件**：函数组件 + Hooks，无类组件
- **错误处理**：工具层抛标准化错误（`ToolError`），Middleware 层统一捕获并转换为用户可读消息
- **测试**：核心 Agent 循环、HITL 审批流、沙箱安全边界必须有测试覆盖
- **安全**：
  - 文件写入永远需要用户审批（不可跳过）
  - 高危命令黑名单 + 审批双保险
  - Agent 文件操作约束在工作区边界内
  - API Key 仅存储在本地，不经过任何中间服务
- **提交信息**：中文，格式 `<类型>: <简述>`（类型：feat/fix/refactor/docs/test）

## Build & Development Commands

> 以下为预期命令，项目初始化后更新。

```bash
# 开发环境
npm run dev          # 启动开发服务器（Web 端）
npm run build        # 生产构建
npm run typecheck    # TypeScript 类型检查
npm run lint         # ESLint
npm run test         # 运行所有测试
npm run test:watch   # 监听模式
```

## HITL Safety Protocol

三个不可绕过的门控点：

1. **Plan 审批**：Agent 只读分析 → 生成计划 → 用户批准/修改/拒绝 → 才可进入 Act
2. **文件写入审批**：write_file / edit_file 永远需要用户确认
3. **高危命令审批**：黑名单直接拒绝，灰名单展示完整命令待审批

## Known Risks (Active Monitoring)

| 风险 | 监控方式 | 触发条件 |
|------|---------|---------|
| DeepAgents TS HITL bug #131 | Phase 1 最小脚本验证 | `interruptOn` 不工作 → 自建 SafeInterruptMiddleware |
| DeepSeek V4 Pro tool calling 质量 | 每次任务记录工具调用准确率 | 错误率 > 30% → 降低任务复杂度或考虑备选模型 |
| Token 消耗失控 | API 账单监控 | 平均每次任务 > 200K Token → Kill line |

## Brainstorming → PRD → TRD → Implementation Flow

```
想法 → 调研 → Brainstorming（superpowers:brainstorming）→ PRD（prd-writer）→ TRD → 实现
                                                                    ↑ 当前在这
```

PRD 已生成（`specs/prd.md`），下一步：`superpowers:writing-plans` → 生成 TRD + tasks.md。

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan
<!-- SPECKIT END -->

## Active Technologies
- TypeScript 5.x, Node.js ≥ 20 + DeepAgents TS (v1.8.5+), Next.js (App Router), React 18/19, shadcn/ui, Monaco Editor, ripgrep (001-agent-core-mvp)
- 本地文件系统（API Key 存 `.env`，会话状态仅浏览器内存，关闭即丢失） (001-agent-core-mvp)

## Recent Changes
- 001-agent-core-mvp: Added TypeScript 5.x, Node.js ≥ 20 + DeepAgents TS (v1.8.5+), Next.js (App Router), React 18/19, shadcn/ui, Monaco Editor, ripgrep
