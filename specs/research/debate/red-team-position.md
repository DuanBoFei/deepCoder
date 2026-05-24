# 红队立场书：全自建是最优选择

> 立场：反对所有 fork/参考策略。全自建 = 不依赖任何单一开源项目作为主要参考蓝本，所有模块从零构建，仅从各项目吸取概念级启发。
> 日期：2026-05-24

---

## 目录

1. [对每个候选策略的致命质疑](#1-对每个候选策略的致命质疑)
   - [1.1 Cline-primary 的三条致命缺陷](#11-cline-primary-的三条致命缺陷)
   - [1.2 Goose-primary 的三条致命缺陷](#12-goose-primary-的三条致命缺陷)
   - [1.3 OpenHands-primary 的三条致命缺陷](#13-openhands-primary-的三条致命缺陷)
2. [全自建方案估算](#2-全自建方案估算)
3. [换思路方案](#3-换思路方案)

---

## 1. 对每个候选策略的致命质疑

### 1.1 Cline-primary 的三条致命缺陷

#### 致命缺陷 1：VS Code 扩展架构不可映射为独立应用

**证据**：03 报告 B3 明确描述了 Cline 的架构：

```
VS Code Extension (Node.js) ←→ gRPC ←→ React Webview UI
     ├── Extension Controller（状态管理中枢）
     ├── Task Executor（Agent 主循环 + 工具调用）
     ├── ClineProvider（状态广播到 React UI）
     └── MCP Integration（100+ 工具服务器）
```

Cline 的每一层都**深度绑定 VS Code Extension API**：
- **Extension Controller** 依赖 VS Code 的 `window.createWebviewPanel`、`workspace.onDidChangeTextDocument` 等 API
- **ClineProvider** 继承自 VS Code 的 `WebviewViewProvider`，负责 VS Code 与 React Webview 之间的状态同步
- **终端集成** 直接使用 `vscode.Terminal` API —— 这个 API 在独立 Electron 应用中**完全不存在**

将 Cline 从 VS Code 扩展"映射"为独立应用，需要：
1. 替换所有 VS Code Extension API 调用（`workspace.*`, `window.*`, `commands.*`, `extensions.*`）
2. 用 IPC（Electron contextBridge）+ node-pty 重新实现终端集成
3. 用 `fs` 重写工作区文件访问逻辑
4. 自行实现状态同步机制（替代 `ClineProvider` 的 webview postMessage）

**这本质上不是"参考"，而是重写整个 I/O 层和 UI Shell。** 03 报告 C4 自身也承认："Cline 是 VS Code 扩展，我们是独立应用"、"Cline 是 VS Code 扩展架构，映射为独立应用需大量重写"。这相当于你 fork 了一个房子的设计图，却发现这个房子是建在另一块地基上的——你得先把地基挖掉重打，然后发现墙也对不上了。

#### 致命缺陷 2：Cline 生态的不稳定性——Roo Code 的前车之鉴

**证据**：03 报告 B4：

> "Roo Code（原名 Roo Cline）是 Cline 的 fork。2026 年 5 月宣布停止 VS Code 扩展并转向 Roomote 云服务。社区立即 fork 为 Zoo Code 继续维护。"

关键事实链：
- Roo Code 是 Cline 最成功的 fork，20.9K stars，曾被视为 Cline 生态的重要组成部分
- **就在本月（2026-05-16）**，Roo Code 宣布归档仓库，转向云服务
- 社区紧急 fork 为 Zoo Code——新项目、新团队、零历史

这说明什么？**Cline 的架构分支不稳定，随时可能消失或改方向。** 如果你选择 Cline-primary 策略：
- 你今天参考的 Roo Code 模式体系（Architect/Code/Debug/Ask），明天可能不再维护
- Zoo Code 是新 fork，"仍在构建中，不适合作基线"（03 报告 B4 原话）
- 你无法确定 6 个月后 Cline 自身的架构方向（会不会也转云服务？毕竟它的衍生品已经这么做了）

#### 致命缺陷 3：Plan/Act 模式并非 Cline 独有——不需要"primary"

**证据**：01 报告 §4.2 明确指出 Plan/Act 双模是**行业事实标准**，不是 Cline 的发明。多个产品都实现了这个模式：
- OpenHands 有 Plan/Code 双模（03 报告 B1）
- Codex CLI 有 Plan/YOLO 模式（03 报告 B7）
- Aider 有架构师模式（双模型流水线：规划 + 执行分离）（03 报告 B2）
- Claude Code（Anthropic 官方产品）也是 Plan/Act 模式

选择 Cline-primary 策略的核心理由是"参考其 Agent 编排架构"，但 Cline 的 Task Executor 本身就是 VS Code 扩展上下文中的实现——它的状态管理、审批门控、Checkpoint 机制都依赖 VS Code 的 `workspace.fs` 和 `commands` API。**脱离了 VS Code 的 Task Executor 不叫 Task Executor，叫"需要从头实现的 Agent 循环"。**

"以 Cline 为主要参考"意味着你承诺跟随一个 VS Code 扩展的架构演进，而你的产品是独立应用。这是方向性错误。

---

### 1.2 Goose-primary 的三条致命缺陷

#### 致命缺陷 1：58% Rust 核心技术栈与我们 100% TypeScript 不兼容

**证据**：03 报告 B6 明确列出：

| 指标 | 数值 |
|------|------|
| **语言** | Rust (~58%，核心引擎) + TypeScript (~34%，Desktop/VS Code) + JS + Python + Shell |

Goose 的核心引擎 58% 是 Rust 代码。这包括：
- Agent 核心循环
- Recipe 工作流引擎
- MCP/ACP 协议实现
- 多 Agent 编排逻辑

**我们能参考的 TypeScript 部分仅占 34%，而且这 34% 只是 Desktop UI 和 VS Code Extension 的壳。**

03 报告 C4 对此的评估是：
> "集成难度：仅参考——核心引擎是 Rust，不能直接 fork。但 Desktop App 的 Electron + TypeScript 架构可以参考。整体评价：架构参考价值高，代码复用价值低。"

"架构参考价值高，代码复用价值低"翻译成白话就是：**你只能看看图，一行代码都用不了。** 一个策略如果只能让你"看看架构图"，却号称是"primary"策略——这不是技术决策，这是自我安慰。

#### 致命缺陷 2：Electron Desktop 架构不复杂——不值得为此绑定一个 Rust 项目

**证据**：04 报告 §5.4 关于 Electron 端的描述：

> "为什么不用 Tauri 替代 Electron：Tauri 更轻量但 Rust 后端增加了开发栈复杂度，且 Node.js 生态（DeepAgents、LangChain）无法直接复用。Electron 允许 Agent 核心（TypeScript）与主进程共用同一 Node.js 运行时，零跨语言开销。"

Goose-primary 策略的核心卖点是"Goose 有成熟的 Electron 桌面应用"。但仔细看：

1. **Goose 的 Electron 架构并不复杂**：Main Process（Rust Core）→ Renderer（React/TS）。我们做的是 DeepAgents Core（Node.js/TS）→ Electron Renderer（React），这比 Goose 的架构**更简单**——因为 Agent Core 和 Electron Main 是同一进程、同一语言、同一运行时。

2. **零跨语言开销 vs 跨语言 IPC**：我们全 TS 栈意味着 Agent 代码可以直接 `import` 到 Electron 主进程。Goose 需要 Rust→TS 的 IPC 桥接——这正是我们应该**避免**的复杂度。

3. **Electron 桌面壳本身不复杂**：Electron 主进程（创建窗口、系统托盘、菜单）+ preload（contextBridge）+ Renderer（React）。这是标准模式，不需要参考任何项目。04 报告的工作量估算是 3-4 周。

**结论：为了参考一个 3-4 周工作量的 Electron 壳，去绑定一个 58% Rust 代码、无法复用的项目——这完全不成比例。**

#### 致命缺陷 3：Goose 是 Block/Square 单一公司主导项目——存在战略转向风险

**证据**：
- 03 报告 B6：Goose 由 Block（Square）公司维护，核心团队 400+ 贡献者
- 03 报告 B4：Roo Code（Block 并非其维护者，但类比成立）本月突然归档并转向云服务
- 03 报告 B9：Void Editor（29K stars，YC 投资）核心开发暂停

企业主导的开源项目存在天然的"战略转向"风险：
- 如果 Block 决定将 Goose 转向内部工具或商业化，开源版可能停滞或改 license
- 如果 Block 决定用 Rust 重写更多模块（符合其技术栈趋势），Goose 的 TS 比例将进一步降低
- 400+ 贡献者中绝大多数是 Block 员工，社区自持力存疑

**对比：DeepAgents 由 LangChain（独立的 AI 框架公司，而非支付公司）维护，且 LangGraph.js 已被 Klarna、Uber、LinkedIn、Replit 等多个独立实体使用——生态依赖更分散。**

---

### 1.3 OpenHands-primary 的三条致命缺陷

#### 致命缺陷 1：63% Python + Docker 架构——与我们技术栈的根本性冲突

**证据**：03 报告 B1：

| 指标 | 数值 |
|------|------|
| **语言** | Python (~63%，Agent hub) + TypeScript (~36%，GUI agent-canvas) |
| **核心能力** | 作为 Docker 沙箱中运行的自主 AI 软件工程师 |

03 报告 C4 的评估：
> "集成难度：Agent 部分是 Python，无法直接复用代码；前端可以参考架构和组件设计。整体评价：仅参考"

> "Python 技术栈与我们的 TS 生态不兼容，但 Agent Hub 架构思路有价值"

**这是三个候选策略中语言不匹配最严重的一个。** 63% 的代码是 Python，包含 Agent 调度、工具注册、事件总线、环境封装——这些恰恰是我们最需要"参考"的部分。而 36% 的 TypeScript 只是 GUI（`agent-canvas`），是我们最不需要参考的部分（因为我们的 React + Monaco + shadcn/ui 方案已经确定）。

一个选型逻辑问题：如果 63% 的核心代码无法复用，**"primary reference" 的 "primary" 体现在哪里？** 你是在"主要参考"一个你不能用的东西。

#### 致命缺陷 2：Docker 中心化的安全模型与 Electron 端根本冲突

**证据**：04 报告 §3.4 明确指出了 Web 端和 Electron 端的沙箱差异：

| 维度 | Web 端 | Electron 端 |
|------|--------|------------|
| **命令执行** | 仅在工作区内（需审批） | 可执行任意 shell 命令（需审批 + 高危命令拦截） |
| **文件访问范围** | `FilesystemBackend({ virtualMode: true })` → 仅工作区 | **用户任意目录** |

而 OpenHands 的安全模型是：
> "Docker 沙箱中运行的自主 AI 软件工程师"（03 报告 B1）

04 报告 §3.5 对 Electron 端的沙箱建议是：
> "本地子进程 + 高危命令拦截 + 工作区边界强制。用户机器上不引入 Docker 依赖。"

**OpenHands 的 Docker 中心化架构与我们的 Electron 策略是直接矛盾的。** 你参考 OpenHands 设计出来的 Agent 安全模型，在 Electron 端会面临一个尴尬的问题：用户机器上没有 Docker，你的安全模型怎么落地？

重新设计 = 你参考了等于没参考。照搬 = 你强制用户装 Docker = 你的桌面应用安装门槛比 VS Code 还高。

#### 致命缺陷 3：OpenHands 的 Agent Hub 架构（事件溯源）在 TS 生态中有更成熟的替代方案

**证据**：03 报告 A1（DeepAgents）和 05 决策汇总：

OpenHands 的核心架构价值在于：
- Agent Hub：工具注册和环境封装
- 事件溯源状态管理（Event Sourcing）

但这些概念在 DeepAgents 中已有现成的、**原生的 TypeScript 实现**：

| OpenHands 概念 | DeepAgents 等价物 | 优势 |
|---------------|-------------------|------|
| Agent Hub 工具注册 | `FilesystemMiddleware` + `TodoListMiddleware` + `SubAgentMiddleware` | 纯 TS，即插即用 |
| 事件总线 | LangGraph StateGraph + Streaming | checkpoint 持久化 |
| 环境封装 | `BaseSandbox` backend | 多后端可插拔 |
| HITL 审批 | `interruptOn` 配置 | 原生支持 |

**DeepAgents 已经解决了 OpenHands 试图解决的大部分问题，而且是 100% TypeScript。** 你不需要参考一个 Python 项目来理解如何在 TS 中做 Agent 编排——你已经在用比它更现代、更贴合你场景的框架了。

---

## 2. 全自建方案估算

### 2.1 什么是"全自建"

**定义澄清**：全自建 ≠ 从零写所有代码。全自建 = 不依赖任何单一开源项目作为主要架构参考蓝本。具体而言：

- **用**：开源库（npm packages）—— Monaco Editor、xterm.js、node-pty、tree-sitter、jsdiff、Chroma、DeepAgents（已锁定框架）
- **不用**：任何单一开源**产品**的架构模式、状态机设计、组件层次结构作为"主要参考"
- **仅从各项目吸取概念级启发**：例如知道"存在 Plan/Act 模式"这个概念，但不参考 Cline 或 OpenHands 对该模式的具体实现
- **所有模块的架构设计从第一性原理出发**：基于 DeepAgents 框架的能力边界和产品需求文档，自行设计数据流、组件树、状态管理

### 2.2 各模块拆分估算

以下估算基于 04 报告的模块划分，但在全自建场景下增加了额外的设计探索和迭代时间（因为没有现成架构可直接参考，需要更多实验和修正）。

**关键假设**：
- 团队 3-5 人，全栈 TypeScript 能力
- 框架层 DeepAgents TS 已锁定（不在本次估算范围）
- 可用 LLM 辅助代码生成（减少重复劳动 ~30-40%）
- 不包括 UI/UX 设计时间（假设设计稿已就绪）
- 1 人日 = 8 小时有效开发时间

| 模块 | 子任务 | 工作量（人日） | 说明 |
|------|--------|:---:|------|
| **Agent 编排层** | | **20-30** | |
| | Task Executor 核心循环 | 8-12 | 基于 LangGraph StateGraph 自行设计 Agent 主循环：工具调用 → 模型推理 → 结果处理 → 下一轮迭代。不参考 Cline 的 Task Executor（VS Code 绑定），仅参考 DeepAgents 的 Middleware 模式 |
| | HITL 中断与恢复 | 4-6 | DeepAgents `interruptOn` 配置 + LangGraph Checkpointer + 自定义审批流状态机。需处理已知 bug #131 的 workaround |
| | GuardMiddleware（防跑飞） | 4-6 | 四层熔断：步数上限 + 并发控制 + token 速率监测 + 连续无产出检测 |
| | 自定义 PlanningMiddleware | 4-6 | 基于 TodoListMiddleware 注入项目结构上下文，Todo-Diff 绑定 |
| **Diff/审阅 UI** | | **20-30** | |
| | Monaco DiffEditor 集成 | 5-8 | `@monaco-editor/react` 的 `<DiffEditor>` 封装 + 主题适配 |
| | jsdiff Patch 引擎 | 5-8 | `createPatch` / `parsePatch` / `applyPatch` 封装，支持多文件批量 Patch 管理 |
| | 逐块审阅组件 | 8-10 | 自行设计 Hunk 级别 Accept/Reject 状态机 + Diff 列表组件 + 键盘快捷键。不参考 Continue.dev 的 VerticalDiffManager 架构 |
| | 流式 Diff 更新 | 2-4 | SSE 事件 → Patch 增量应用的防抖和去重逻辑 |
| **终端集成** | | **10-15** | |
| | node-pty 伪终端 | 3-5 | Electron 主进程侧：创建 PTY、管理多终端会话、流式输出 |
| | xterm.js 前端集成 | 4-6 | Renderer 侧：终端渲染、ANSI 颜色、输入转发、窗口 resize |
| | 命令审批门控 | 3-4 | 高风险命令拦截（基于正则黑名单）+ 审批 UI + 命令历史审计 |
| **上下文索引** | | **35-50** | |
| | Tree-sitter AST 分块器 | 10-15 | 支持 TS/JS/Python/Go/Rust 等主流语言的 AST 解析 + 函数/类/模块粒度分块策略。**仅参考 Aider 的 repo-map 概念（"应该做 AST 级别的结构化理解"），不参考其具体实现（Python）** |
| | Chroma 向量库本地索引 | 8-12 | 嵌入式 Chroma 集成 + embedding 管线 + 增量索引更新 |
| | BM25 词汇索引 | 5-8 | 基于 ripgrep 的词汇索引 + 与语义搜索的混合排序（RRF） |
| | Agentic Search 策略 | 5-8 | Agent 自主 grep/glob/read 的启发式策略 + 结果缓存 |
| | 上下文组装器 | 7-7 | 三层混合检索结果融合 + Token 预算自适应 + 依赖图谱优先级排序 |
| **Electron 桌面壳** | | **15-25** | |
| | 主进程架构 | 5-8 | 窗口管理 + 系统托盘 + 菜单 + 自动更新 |
| | IPC Bridge（contextBridge） | 4-6 | Agent Core → Renderer 的安全通信协议设计 |
| | 文件系统直连封装 | 3-5 | DeepAgents `FilesystemBackend`（local mode）+ 工作区边界强制 |
| | 本地执行 Backend | 3-6 | 子进程管理 + 环境变量注入 + 进程生命周期 |
| **Web 前端** | | **35-50** | |
| | Next.js App Router 项目搭建 | 3-5 | Monorepo 结构 + 路由设计 + SSR/CSR 边界 |
| | 聊天 UI（assistant-ui + shadcn/ui） | 5-8 | 对话面板 + 消息流 + 模型选择器 |
| | 文件树组件 | 5-8 | 虚拟滚动文件树 + 文件操作上下文菜单 |
| | AG-UI SSE 流式集成 | 5-8 | SSE 客户端 + 16 种事件类型处理 + 断线重连 |
| | Agent 状态可视化 | 5-8 | Todo 计划看板 + 子 Agent 执行树 + Token/成本计数器 |
| | 设置/配置页面 | 5-8 | 模型 API Key 管理 + 工作区配置 + 沙箱设置 |
| | 代码编辑器集成（非 Diff 场景） | 4-5 | Monaco Editor 作为文件查看器 + 轻量编辑 |
| **MCP 集成层** | | **8-12** | |
| | MCP Client 实现 | 4-6 | 基于 `@modelcontextprotocol/sdk` 的 stdio/SSE 传输 |
| | MCP Server 注册与管理 | 2-3 | Server 发现、配置持久化、健康检查 |
| | 与 DeepAgents Tools 的桥接 | 2-3 | MCP Tool → DeepAgents StructuredTool 的适配层 |
| **Docker 沙箱集成** | | **12-20** | |
| | Docker SDK 封装 | 4-6 | 容器创建/销毁 + 镜像管理 + 文件挂载 |
| | 安全策略配置 | 3-5 | seccomp profile + 只读 rootfs + 网络限制 |
| | QuickJS WASM 集成 | 3-5 | `@langchain/quickjs` 作为 JS/TS 轻量沙箱 |
| | 沙箱生命周期管理 | 2-4 | 超时自动销毁 + 资源限额 + 并发池 |
| **集成测试与联调** | | **15-20** | |
| | 模块集成测试 | 8-10 | Agent → Diff → 终端 → 沙箱的端到端流程测试 |
| | 跨平台兼容性测试 | 4-6 | Windows/macOS/Linux Electron + Chrome/Safari/Firefox Web |
| | 性能与压力测试 | 3-4 | 大仓库索引性能 + 多 Agent 并发 + token 消耗基线 |

### 2.3 总工作量汇总

| 场景 | 人日 | 说明 |
|------|:---:|------|
| **乐观估算** | **170 人日** | 一次性通过、最小返工、较好的 LLM 辅助效率 |
| **保守估算** | **250 人日** | 包含架构迭代、技术预研失败、部分模块推翻重来 |
| **推荐预算** | **170-250 人日** | |

**团队规模换算**：

| 团队 | 乐观工期 | 保守工期 | 备注 |
|------|:---:|:---:|------|
| 3 人 | ~14 周（3.5 个月） | ~21 周（5 个月） | 需 3 人全部是全栈 TS |
| 5 人 | ~9 周（2 个月） | ~13 周（3 个月） | 可并行推进 Agent + 前端 + 上下文 |

### 2.4 主要风险

| 风险 | 严重程度 | 说明 | 缓解策略 |
|------|:---:|------|------|
| **Agent 编排设计偏差** | **高** | 没有 Cline/OpenHands 的具体架构参考，自行设计的 Task Executor 可能存在状态管理漏洞、死锁、或性能问题 | 基于 LangGraph 的成熟 StateGraph 模式构建；从 DeepAgents Python 版（23K stars）的实践文档中提取设计原则（这不违反全自建原则——Python 版是同框架的不同语言实现，不是"参考其他产品"） |
| **Diff 审阅交互设计失败** | **中高** | 逐块审阅的用户体验设计需要多轮迭代才能打磨好。没有 Continue.dev 的 VerticalDiffManager 作为参考，可能走弯路 | 先做最小可用版本（只支持 Accept All/Reject All），快速验证后逐步细化到逐块审阅 |
| **上下文索引性能不达标** | **中** | 大仓库（100K+ 文件）的初始索引时间和增量更新效率是硬挑战 | Chroma + Tree-sitter 的组合已有充分的开源文档和社区案例；设定 50K 文件规模为 MVP 目标 |
| **工期超出预期** | **中** | 全自建的最大风险：设计探索时间不可预测 | 模块间硬边界清晰（Agent Core ↔ UI ↔ Backend），即使某个模块延迟也不阻塞其他模块 |
| **DeepAgents TS 框架 bug** | **中** | 已知 #131 HITL bug、#384 回归。框架自身的问题不能怪全自建策略 | 锁定 v1.8.5 + 自建 workaround |

### 2.5 相对 fork/参考策略的潜在收益

> 以下收益不是"假设"全自建更好，而是 fork/参考策略**结构性无法获得**的优势。

**1. 完全掌控架构演进方向**

Fork/参考策略的用户受制于上游项目的演进方向：
- Cline 如果强化 VS Code 绑定 → 你的独立应用越来越难同步上游改进
- Goose 如果用更多 Rust 替代 TS → 你可参考的部分持续缩水
- OpenHands 如果深耕 Docker + Python → 你和它的技术栈分歧越来越大

全自建：你的架构只服务于你的产品需求。DeepAgents 框架升级 → 你自行决定是否跟进。新功能 → 从第一性原理设计，不受"上游项目没做所以我们也没做"的思维限制。

**2. 零外部依赖风险**

| 风险类型 | Fork/参考策略 | 全自建 |
|---------|-------------|--------|
| License 变更 | 参考项目改 license → 产生合规风险（Sourcegraph 前车之鉴，03 报告 §3.3） | 不存在——你自己的代码 |
| 项目停维 | Void Editor 式停摆（29K stars）→ 参考基线消失 | 不存在 |
| 战略转向 | Roo Code → Roomote 式云化 → 分支断裂 | 不存在 |
| 法律风险 | OpenCode 被 Anthropic 警告删除代码 → 你的"参考"可能有法律阴影 | 不存在 |
| 社区分裂 | Cline/Roo Code/Zoo Code/Kilo Code 四分支 → 不知道跟着谁走 | 不存在 |

**3. 技术栈 100% 统一**

全自建意味着整个项目从 Agent Core 到 UI 到 Electron Shell 到沙箱层**全部使用 TypeScript**。这会带来：
- **零跨语言开销**：不需要 Rust↔TS IPC（Goose 模式）、Python↔TS 翻译（OpenHands 模式）
- **统一调试体验**：Chrome DevTools 可以看到从 UI 到 Agent 的完整调用链
- **低招聘门槛**：只需要招 TypeScript/React 开发者——不需要 Rust 或 Python 人才
- **统一代码规范**：一套 ESLint 配置、一套 tsconfig、一套测试框架

**4. 创新空间不受上游约束**

现有 Coding Agent 产品的共同缺陷：
- Cline/Continue/Roo Code 都是 VS Code 扩展 → 受 VS Code API 限制
- Goose 核心 Rust → 扩展 Agent 行为需要写 Rust
- OpenHands Docker-centric → 本地文件系统操作不自然

全自建从零设计每一个模块时，可以针对"独立应用 + Electron + Web 双端"这个使用场景做最优决策，而不是在"VS Code 扩展架构"的废墟上修修补补。

### 2.6 关键假设

所有估算基于以下假设。如果任何假设不成立，需重新评估：

1. **团队 3-5 人，全栈 TypeScript 能力** —— 不需要 Rust/Python 人才
2. **DeepAgents TS（v1.8.5）作为 Agent 框架已锁定** —— 不在此次范围
3. **开源库（npm packages）可以自由使用** —— 全自建反对的是"参考产品架构"，不是"禁用 npm"
4. **LLM（Claude/Gemini）辅助开发** —— 可以用 AI 生成样板代码，减少约 30-40% 重复劳动
5. **UI/UX 设计稿已就绪** —— 前端工作量估算不包括设计探索时间
6. **Monaco Editor、xterm.js、Chroma、Tree-sitter 等开源库功能满足需求** —— 如果发现不满足，需额外工作量
7. **不做 FIM 自动补全** —— 这是可选功能，不在 MVP 范围
8. **不做本地模型推理** —— 仅支持云端 API（离线降级另议）

---

## 3. "换思路"方案

以下方案并非对 fork/参考策略的妥协，而是**对"全自建"路径本身的大胆简化**——通过缩减产品范围来降低全自建的风险和工期。

### 3.1 方案 A：放弃 Electron，专注 Web 先行

**思路**：将所有资源集中在 Web 端，Electron 桌面版推迟到 V2。

**架构变化**：
- 删除 `apps/desktop/`、`packages/backend/local/`、`packages/sandbox/local/`
- Agent 只运行在服务器端（Next.js API Route）
- 执行环境只用 Docker + QuickJS WASM
- 不做 node-pty、不做子进程黑名单、不做工作区边界强制

**工作量**：

| 模块 | 全自建（双端）| Web-only | 节省 |
|------|:---:|:---:|:---:|
| Agent 编排 | 20-30 | 20-30 | 0（相同） |
| Diff/审阅 UI | 20-30 | 20-30 | 0（相同） |
| 终端集成 | 10-15 | 0 | **-10~15**（Web 端不需要本地终端，Docker 命令输出直接展示） |
| 上下文索引 | 35-50 | 30-40 | **-5~10**（无需本地 Chroma 嵌入式，服务器端集中索引） |
| Electron 桌面壳 | 15-25 | 0 | **-15~25** |
| Web 前端 | 35-50 | 35-50 | 0（相同） |
| MCP 集成 | 8-12 | 8-12 | 0（相同） |
| Docker 沙箱 | 12-20 | 12-20 | 0（相同） |
| 集成测试 | 15-20 | 10-15 | **-5** |
| **合计** | **170-250** | **135-197** | **节省 35-55 人日** |

**优势**：
- 全自建团队可专注单一交付物，不被双端架构分散精力
- Web 端零安装 = 更快的用户反馈循环 = 更早发现 Agent 编排设计问题
- 05 决策汇总 §1.1 本身就推荐 "Phase 1 MVP Web 先行"——这不违背现有决策

**劣势**：
- 放弃本地文件系统的零延迟优势
- 大仓库上传痛苦（但可在 V2 解决）
- 用户对隐私敏感项目有顾虑

### 3.2 方案 B：放弃 Web，专注 Electron 先行

**思路**：做出市场上最好的桌面 AI 编码 Agent，Web 端后续跟进。

**工作量和方案 A 类似，约 140-200 人日。**

**优势**：
- 编码场景天然适合本地运行（04 报告 §6.2）
- 不需要 Docker 依赖（Web 端的沙箱工作量为 0）
- 文件系统直连 = 最佳性能

**劣势**：
- ~150MB 安装包 = 用户获取门槛
- 无法做团队共享和 CI/CD
- 用户期望 Web 版 = MVP 就少了大量潜在用户

### 3.3 方案 C：放弃 GUI，先做 CLI 验证 Agent 质量

**思路**：先做一个 `deepcoder-cli`（类似 Claude Code / Codex CLI），验证我们的 Agent 编排设计是否有效，再在 Agent 成熟后套 GUI。

**工作量**：约 **80-120 人日**（不到全自建的一半）。

**优势**：
- Agent 质量是根本——如果 Agent 不强，再好的 GUI 也没用
- CLI 可以最快速度获得用户反馈（终端用户）
- 可以复用 DeepAgents 的 `FilesystemBackend` (local mode) 和 `LocalShellBackend`
- **最大程度降低"全自建 Agent 编排"的风险**——在投入大量前端资源之前先验证核心

**劣势**：
- "带 GUI 的 AI 编码 Agent"是立项要求——CLI 只是中间态
- CLI 到 GUI 的转型可能带来架构返工（但可控——CLI 核心与 Electron 主进程核心 95% 共享）

### 3.4 推荐：方案 A（Web-only 全自建）作为全自建派的第一优先

在三个换思路方案中，方案 A（放弃 Electron，专注 Web 先行）最符合全自建派的立场：

1. **工期最短**：135-197 人日，5 人团队约 7-10 周
2. **风险最低**：不需要解决 Electron 端的特有安全问题（高危命令拦截、工作区边界、本地子进程管理）
3. **与现有决策一致**：05 决策汇总 §1.1 本就推荐 Phase 1 MVP Web 先行
4. **不依赖任何外部项目架构**：Web 端 Agent 架构（Next.js API Route + DeepAgents）完全自设计，不需要参考 Goose 的 Electron 模式或 OpenHands 的 Docker 模式

唯一需要"借鉴"的是 AG-UI 协议——但这是开放标准，不是开源产品。

---

## 总结

三个候选策略各有致命的、**基于事实而非感觉**的缺陷：

- **Cline-primary**：VS Code 扩展架构 → 独立应用的鸿沟不可跨越，"参考"变成"重写"。Roo Code 本月归档说明 Cline 生态不确定。
- **Goose-primary**：58% Rust 代码不可复用。为了参考一个 3-4 周的 Electron 壳去绑定一个 Rust 项目，性价比倒挂。
- **OpenHands-primary**：63% Python + Docker 中心化架构，与我们的 TS 全栈 + Electron 双端规划根本性冲突。

**全自建 170-250 人日**不是天价。5 人团队约 2-3 个月。换来的却是：架构完全自主、技术栈 100% TypeScript 统一、零外部依赖风险、不受任何上游项目的架构约束。如果需要进一步降低风险，**方案 A（Web-only 全自建，135-197 人日）**是最佳折中——放弃 Electron 先行但保留全自建的核心优势。
