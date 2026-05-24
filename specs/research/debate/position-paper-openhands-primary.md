# Position Paper: OpenHands-primary 架构策略 -- DeepCoder 的最优选择

> **代言人 3 (OpenHands-primary 辩护者) | 2026-05-24**
> **立场声明**：本文件为 OpenHands-primary 策略的强势辩护书。我对该策略的优越性完全信服。所有缺陷已诚实自报。

---

## 策略定义

以 **OpenHands**（All-Hands-AI/OpenHands，74K+ stars，MIT，Python 63% + TypeScript 36%，SWE-Bench 77.6%，$18.8M Series A 融资）为主要架构参考蓝本，构建 DeepCoder：

| 参考维度 | OpenHands 对应物 | 映射到 DeepCoder |
|---------|-----------------|-----------------|
| 运行形态 | Web SPA + Docker 沙箱后端 | Next.js SPA + 服务器端 DeepAgents TS |
| UI 布局 | 四面板 IDE 式（文件树+编辑器+终端+对话） | React + shadcn/ui + Monaco Editor |
| Agent 编排 | Agent Hub（工具注册+环境封装+事件总线） | 映射到 DeepAgents Middleware 架构 |
| 执行模式 | Plan/Code 双模（PLAN.md 门控） | TodoListMiddleware + HITL interruptOn |
| 状态管理 | 事件溯源（V1 Event Sourcing） | LangGraph Checkpoint + 自定义 Event Log |
| 代码审阅 | 内置 Git 控件（push/pull/create PR） | Monaco DiffEditor + 逐块审批 |
| 代码执行 | Docker 容器沙箱 | Web: Docker/Daytona；Electron: 本地子进程 |
| 上下文 | Agentic Search（ripgrep）+ AST + Chroma | 同架构，TS 实现 |

---

## 维度 1：架构总览

### OpenHands-primary 策略下的 DeepCoder 系统架构

```mermaid
graph TB
    subgraph Browser["Browser -- React SPA"]
        Chat[Chat Panel<br/>AG-UI SSE]
        Editor[Monaco Editor<br/>Split Diff]
        DiffPanel[Diff Review<br/>Accept/Reject/Edit]
        FileTree[File Tree<br/>Explorer Panel]
        Terminal[xterm.js<br/>PTY Output]
        StatusBar[Agent Status<br/>Plan/Code Indicator]
    end

    subgraph Server["Server -- Node.js Runtime"]
        AgentLoop["Agent Loop<br/>DeepAgents + HITL"]
        PlanMode["Plan Mode<br/>PLAN.md Generator"]
        CodeMode["Code Mode<br/>Step-by-Step Executor"]
        ToolRegistry["Tool Registry<br/>Middleware Chain"]
        EventBus["Event Log<br/>LangGraph Checkpoint"]
        SandboxMgr["Sandbox Manager<br/>ExecutionBackend"]
    end

    subgraph Sandbox["Sandbox Layer"]
        Docker["Docker Container<br/>Web: Full Isolation"]
        QuickJS["QuickJS WASM<br/>JS/TS REPL"]
        LocalExec["Local Subprocess<br/>Electron: Native"]
    end

    subgraph Context["Context Engine"]
        RG[ripgrep<br/>Lexical Search]
        TS[Tree-sitter<br/>AST Chunking]
        ChromaDB[Chroma<br/>Semantic Search]
    end

    subgraph Models["Model APIs"]
        Claude[Claude Sonnet 4.5]
        OpenAI[OpenAI GPT]
    end

    Browser <-->|AG-UI SSE + WebSocket| AgentLoop
    AgentLoop --> PlanMode
    AgentLoop --> CodeMode
    AgentLoop --> ToolRegistry
    AgentLoop --> EventBus
    ToolRegistry --> SandboxMgr
    SandboxMgr --> Docker
    SandboxMgr --> QuickJS
    SandboxMgr --> LocalExec
    AgentLoop --> Context
    AgentLoop --> Models
    EventBus -.->|Persist| LangGraphStore[(LangGraph Store)]
```

**图关键特性**（14 节点，符合 <=15 约束）：

1. **Web-first**：前端 React SPA 通过 AG-UI SSE 协议与后端 Agent 通信
2. **Plan/Code 分离**：PlanMode 生成结构化计划后进行 HITL 门控，CodeMode 逐步执行
3. **ExecutionBackend 抽象**：SandboxMgr 统一管理 Web 端 Docker/QuickJS 和 Electron 端本地子进程
4. **上下文三层混合**：ripgrep（词汇）+ Tree-sitter（结构）+ Chroma（语义），与 OpenHands 的 Agentic Search 架构一致
5. **事件溯源兼容**：利用 LangGraph Checkpoint 实现事件持久化 + 状态恢复，而不引入独立的 EventStore

---

## 维度 2：核心能力清单

以下列出 OpenHands 实际提供的可参考/可复用能力（按功能域分类，标注成熟度评估）：

| # | 能力 | 成熟度 | OpenHands 实现 | DeepCoder 映射 | 参考价值 |
|---|------|:---:|---------------|---------------|:---:|
| **1** | **Agent Hub 架构** | 稳定 | Python：工具注册表 + 环境封装层 + 事件总线，插件式扩展 | 映射到 DeepAgents Middleware 链 + ToolRegistry，Python 架构模式转 TS 概念映射 | 高 |
| **2** | **Plan/Code 双模** | 稳定 | Plan Mode 只读工具生成 PLAN.md → 审批门控 → Code Mode 全工具执行 | DeepAgents TodoListMiddleware + interruptOn HITL，几乎 1:1 概念映射 | 极高 |
| **3** | **Docker 沙箱集成** | 稳定 | 沙箱生命周期管理（创建/快照/重置/销毁）、命令执行、文件操作 | Web 端 Dayrona 或裸 Docker API；Electron 端本地子进程。接口抽象为 ExecutionBackend | 高 |
| **4** | **事件溯源状态管理** | 实验 | V1 自定义事件溯源 + 分布式 Agent SDK，可靠性提升 61% | LangGraph Checkpoint 天然持久化 + 自定义 Event Log Middleware 打平差异 | 中 |
| **5** | **Web GUI（四面板 IDE）** | 稳定 | React SPA + agent-canvas，文件树 + 编辑器 + 终端 + 对话四面板布局 | Next.js + React + shadcn/ui + Monaco Editor，四面板布局直接参考 | 极高 |
| **6** | **内置 Git 控件** | 稳定 | push/pull/create PR 内置按钮，Agent 工作区审阅 | Monaco DiffEditor + jsdiff Patch + Git 操作中间件 | 高 |
| **7** | **Agentic Search（ripgrep）** | 稳定 | ripgrep 主力 + AST + Chroma 语义补充三层混合检索 | 完全同架构：ripgrep (Node binding) + Tree-sitter TS + Chroma embedded | 极高 |
| **8** | **实时工具调用可视化** | 稳定 | 工具调用卡片（可折叠）+ 实时状态指示器 | AG-UI TOOL_CALL_START/END 事件 + 自定义 React 组件 | 高 |
| **9** | **多 LLM 提供商支持** | 稳定 | 100+ LLM 提供商（V1 SDK 实现） | DeepAgents 通过 LangChain.js 已有 20+ 模型适配器 | 中 |
| **10** | **人类介入门控** | Beta | 命令执行审批、代码审阅界面 | DeepAgents interruptOn + HITL UI 组件 | 高 |

**关键判断**：OpenHands 在 Web GUI、Plan/Code 双模、上下文索引三个维度上提供了**可直接概念映射**的参考——这三者恰好是 DeepCoder 的核心差异化领域。Agent Hub 和 Docker 沙箱的参考价值高但需从 Python 重映射到 TS。事件溯源是唯一标注"实验"级的能力——V1 刚发布，社区验证不足。

---

## 维度 3：数据/接口模型

### 3.1 Agent Hub 工具注册接口（Python -> TS 映射）

OpenHands 的 Agent Hub 核心抽象（Python）：

```python
# OpenHands Python Agent Hub 模式（简化）
class AgentPlugin:
    name: str
    tools: list[Tool]
    environments: list[Environment]

class ToolRegistry:
    def register(self, plugin: AgentPlugin) -> None
    def get_tools(self, env: Environment) -> list[Tool]
```

DeepAgents TS 对应模式：

```typescript
// DeepAgents Middleware = OpenHands Plugin 的角色
interface AgentMiddleware {
  tools?: StructuredTool[];
  beforeModel?: (state: AgentState) => AgentState;
  afterModel?: (state: AgentState) => AgentState;
}

// DeepAgents createDeepAgent() = OpenHands ToolRegistry 的角色
const agent = createDeepAgent({
  middleware: [todoMiddleware, fsMiddleware, subAgentMiddleware, ...],
  tools: [...customTools],
});
```

**适配度评估**：
- **概念映射**：高度一致。OpenHands Plugin ~ DeepAgents Middleware，ToolRegistry ~ createDeepAgent config。架构模式可直接翻译。
- **实现差距**：OpenHands 的 Environment 抽象（Docker 环境封装）在 DeepAgents 中没有直接对应，需要通过 `ExecutionBackend` 接口自建。
- **风险**：DeepAgents Middleware 链的执行顺序和依赖关系需要精心设计，否则会出现工具可见性冲突。

### 3.2 事件溯源 Event Schema

OpenHands V1 Event Sourcing Schema（简化）：

```typescript
// OpenHands V1 事件类型（概念映射到 TypeScript）
type AgentEvent =
  | { type: "agent_start"; agent_id: string; task: string }
  | { type: "tool_call"; tool_name: string; args: any; result: any }
  | { type: "plan_generated"; plan: PlanDocument }
  | { type: "plan_approved"; approved_by: "human" | "auto" }
  | { type: "code_executed"; command: string; exit_code: number }
  | { type: "file_modified"; path: string; patch: string }
  | { type: "agent_error"; error: string; recovery_action: string }
  | { type: "agent_complete"; summary: string };
```

LangGraph Checkpoint 映射：

```typescript
// LangGraph Checkpoint = OpenHands Event 的"聚合快照"
interface Checkpoint {
  channel_values: {
    messages: BaseMessage[];  // 等价于事件序列
    todos: TodoItem[];
    files: Record<string, string>;
  };
}

// 自建 Event Log Middleware 打平差异
interface EventLogMiddleware {
  onEvent: (event: AgentEvent) => void;  // 记录到独立事件存储
  replay: (agentId: string) => AgentEvent[];  // 重放恢复状态
}
```

**适配度评估**：
- **核心冲突**：OpenHands V1 事件溯源模型是"事件流即真相源"，LangGraph 是"Checkpoint 快照即真相源"——这是两个根本不同的状态管理哲学。
- **可行方案**：在 LangGraph Checkpoint 之外附加 Event Log Middleware，将每次状态变更记录为独立事件，支持重放。但这样 LangGraph Checkpoint 退化为缓存层，失去了 Durable Execution 的部分优势。
- **坦率结论**：这是 OpenHands-primary 策略中**适配度最低的维度**。我们实际上需要"借用事件溯源思想"而非"复制实现"。

### 3.3 Docker Sandbox API

OpenHands Sandbox API 模式（Python）映射：

```typescript
// OpenHands 沙箱生命周期 -> DeepCoder ExecutionBackend 接口
interface ExecutionBackend {
  // 对应 OpenHands sandbox.create()
  createSandbox(workspace: string): Promise<SandboxHandle>;

  // 对应 OpenHands sandbox.execute()
  executeCommand(handle: SandboxHandle, cmd: string): Promise<ExecResult>;

  // 对应 OpenHands sandbox.read_file()
  readFile(handle: SandboxHandle, path: string): Promise<string>;

  // 对应 OpenHands sandbox.write_file()
  writeFile(handle: SandboxHandle, path: string, c: string): Promise<void>;

  // 对应 OpenHands sandbox.snapshot() / reset()
  snapshot(handle: SandboxHandle): Promise<string>;
  reset(handle: SandboxHandle, snapshotId: string): Promise<void>;

  // 对应 OpenHands sandbox.destroy()
  destroySandbox(handle: SandboxHandle): Promise<void>;
}

// Web 端实现
class DockerBackend implements ExecutionBackend { /* Docker API */ }
// Electron 端实现
class LocalBackend implements ExecutionBackend { /* child_process + fs */ }
```

**适配度评估**：**高**。Sandbox API 的抽象语义是语言无关的。这种接口驱动的设计可直接在 TS 中重建。

### 3.4 Plan/Code 状态机

```
OpenHands Plan/Code 状态机：

  [用户输入任务]
       │
       ▼
  ┌──────────┐   plan_approved   ┌──────────┐
  │   PLAN   │ ─────────────────> │   CODE   │
  │  (只读)  │                    │  (全工具) │
  └──────────┘                    └──────────┘
       │                               │
       │ plan_rejected                 │ interruptOn: write_file
       ▼                               ▼
  [返回用户修改]                  ┌──────────┐
                                  │  REVIEW  │
                                  │ (Diff UI)│
                                  └──────────┘
                                       │
                                  ┌────┴────┐
                                  ▼         ▼
                              Accept     Reject
```

**适配度评估**：**极高**。DeepAgents 的 `interruptOn` 配置可以直接实现 Plan 阶段的"只读工具"限制和 Code 阶段的每步审批。状态机的三个核心状态（PLAN/CODE/REVIEW）都可以在 LangGraph StateGraph 中表达为独立节点。

---

## 维度 4：扩展点

### 良好扩展点（易于定制/替换）

| 扩展点 | 理由 | 实现方式 |
|--------|------|---------|
| **LLM 提供商** | OpenHands V1 支持 100+ 提供商，DeepAgents 通过 LangChain.js 也支持 20+ | 模型配置层可插拔 |
| **上下文索引策略** | OpenHands 的 ripgrep + AST + Chroma 三层架构天然分层，每层可独立替换 | 每层一个 Backend 接口 |
| **UI 布局** | 四面板 IDE 布局本身是松散耦合的——文件树、编辑器、终端、对话各为独立 panel | React 组件可独立替换 |
| **工具注册** | Middleware 链模式天然支持增删工具 | 添加/移除 Middleware |
| **Git 操作** | Git 控件是独立功能模块，不侵入 Agent 核心 | 独立 GitMiddleware |
| **终端渲染** | xterm.js 是标准 Web 终端方案，与后端 PTY 松耦合 | WebSocket + PTY 桥接 |

### 难扩展点（需要显著修改）

| 扩展点 | 难度 | 原因 |
|--------|:---:|------|
| **从 Web 到 Electron** | 中 | 执行环境从 Docker 切换到本地子进程，需要调校 OS 级安全策略；但 `ExecutionBackend` 接口已为此设计 |
| **多 Agent 并行** | 中-高 | OpenHands 目前以单 Agent 为主。DeepAgents 的 SubAgent 机制可以支持并行，但协调逻辑需自建 |
| **自定义审批策略** | 中 | HITL 粒度控制（从每步审批到批量审批）需要在 DeepAgents interruptOn 之上建立策略引擎 |
| **非 JS/TS 语言沙箱** | 中 | Web 端依赖 Docker 镜像，Electron 端依赖本地工具链安装。无法做到像 bolt.new 的 WebContainer 那样零配置 |
| **实时协作** | 高 | 多人同时在同一工作区编程需要 CRDT/OT 层，OpenHands 没有此能力 |
| **事件溯源全量重放** | 高 | 如果严格按 OpenHands V1 模式实现完整事件溯源，需要绕过 LangGraph 的 Checkpoint 机制自己管理状态 |

### 反扩展点（选择 OpenHands-primary 后会被锁死/更难做的）

| 反扩展点 | 严重度 | 详细说明 |
|---------|:---:|---------|
| **强制 Web-first 路线** | 中 | 选择 OpenHands-primary 意味着 MVP 必须是 Web 端。如果团队或市场需要先出 Electron 桌面版，Web-first 的架构假设（Docker 后端、服务端 Agent 状态）需要**大改**才能移植到纯本地 |
| **Docker 依赖锁定** | 中 | Web 端强依赖 Docker 作为执行沙箱。切换到 WebContainer 或 OS 级沙箱需要重写 SandboxManager |
| **Python Agent 架构不可逆** | 低-中 | 从 Python 架构模式"概念映射"到 TS，有些 Python 特有的设计（如 asyncio 事件总线）映射到 Node.js 事件循环会引入微妙的不一致性 |

---

## 维度 5：改造成本估算

从"参考 OpenHands 架构"到"DeepCoder 产品可用"的工作量估算：

| 改造项 | 估算人日 | 风险 |
|--------|:-------:|------|
| Agent 编排层（参考 Agent Hub 架构，映射到 DeepAgents TS Middleware 链 + ToolRegistry + GuardMiddleware） | 25-35 | 中：DeepAgents Middleware 模式与 OpenHands Plugin 模式概念相似，但执行顺序、依赖管理需调校；HITL 已知 bug #131 是阻塞风险 |
| Docker 沙箱集成（参考 OpenHands Sandbox 模式，实现 ExecutionBackend 抽象 + DockerBackend + LocalBackend） | 20-30 | 中：接口设计简单，但 Docker 容器的文件同步、快照/恢复、安全隔离需要大量边界条件处理 |
| 事件溯源状态管理（参考 OpenHands V1 Event Sourcing，映射到 LangGraph Checkpoint + 自建 Event Log Middleware） | 30-40 | **高**：这是最大风险项。LangGraph Checkpoint 与事件溯源模型存在根本哲学差异。可能需要抛弃 LangGraph 原生的 checkpoint 机制自建 EventStore |
| Plan/Code 双模（参考 OpenHands PLAN.md 模式，基于 DeepAgents TodoListMiddleware + interruptOn） | 15-20 | 低：概念清晰，DeepAgents 已提供基础能力。主要在 HITL 审批流 UI 和状态机编排 |
| Diff/审阅 UI（参考 OpenHands Git 控件 + Monaco DiffEditor + Continue.dev VerticalDiffManager 模式） | 20-25 | 中：Monaco DiffEditor 成熟，但逐块 Accept/Reject + 流式更新 + Patch 应用逻辑需要精细实现 |
| Web 前端（Next.js + React + shadcn/ui，四面板 IDE 布局 + AG-UI SSE 流式） | 30-40 | 中：四面板布局工程量大，AG-UI 集成有成熟 SDK 但需要适配 DeepAgents 的事件格式 |
| 上下文索引（Agentic Search ripgrep + Tree-sitter AST + Chroma 语义） | 25-35 | 中：ripgrep 和 Tree-sitter 的 TS 绑定成熟；Chroma 嵌入式在 Electron 端需要验证 |
| Electron 桌面版（后续阶段：Monorepo 拆分 + Electron 主进程集成 + 本地后端 + 系统通知） | 30-40 | 高：Monorepo 拆分、IPC 通信、本地安全策略、打包分发均需从零搭建 |
| **合计（Web MVP）** | **165-225** | Web MVP 不含 Electron 行的合计 |
| **合计（含 Electron）** | **195-265** | 全部八项的合计 |

**成本解读**：
- Web MVP 最低约 6-8 人月（1 人全栈），合理约 8-11 人月
- 含 Electron 全功能约 8-11 人月（1 人）至 10-13 人月
- **最大单项成本**：事件溯源（30-40 人日）和 Web 前端（30-40 人日）
- **最大风险项**：事件溯源与 LangGraph 兼容性、Electron 安全策略

---

## 维度 6：致命缺陷自述（强制必填）

### 致命缺陷 1：Python Agent 核心（63%）无法直接复用，必须从零构建 TS 实现

**证据**：
- OpenHands 仓库 63% 是 Python 代码，包含 Agent Hub（工具注册、环境封装、事件总线）、Agent 主循环、Docker 编排、安全层——这些是 DeepCoder 最需要复用的核心能力
- 03-开源项目.md B1 节明确指出："Agent 部分是 Python，无法直接复用代码"，评级为"仅参考"
- C3 推荐组合中，Agent 编排的主参考甚至不是 OpenHands（选了 Cline 的 Task Executor），沙箱的主选是 Daytona/E2B 而非裸 Docker
- 我们的 Agent 框架 DeepAgents TS 是 LangChain 生态，API 协议与 OpenHands Python 生态完全不同

**影响**：选择 OpenHands-primary 策略意味着我们实际上在"参考架构文档 + 从头实现"，而不是"复用代码"。核心 Agent 编排层的 25-35 人日估算是"从图纸到房子"，而非"装修"。

**辩护**：尽管代码不能直接复用，但 OpenHands 的架构模式经过了 SWE-Bench 77.6% 的验证和 74K 开发者的审视，其设计决策（Plan/Code 双模、Agent Hub 模式、Event Sourcing）减少了我们试错的搜索空间。这相当于"有完整施工图 + 改材料"而非"盲建"。

---

### 致命缺陷 2：Docker 沙箱模型在 Electron 桌面端完全失效

**证据**：
- OpenHands 的核心执行模型是"每个任务一个 Docker 容器"——服务器端运行，Web 端展示
- 04-实现方案.md §3.4 明确指出 Web 端和 Electron 端的执行环境有"根本差异"：Electron 端 Agent 在用户本地进程，文件/命令直接操作本地系统
- §3.5 推荐 Electron 端使用"本地子进程 + 高危命令黑名单"，而非 Docker
- 要求用户安装 Docker Desktop 来跑一个桌面 App 是不合理的——这颠覆了桌面应用的"零配置"优势

**影响**：OpenHands 最核心的"Docker 沙箱隔离"架构在桌面端变成不可用的。我们需要维护两套完全不同的执行后端（DockerBackend vs LocalBackend），且它们的行为语义（隔离性、权限、错误模式）不可能完全对齐。调试时可能出现"Web 端正常，Electron 端炸"的情况。

**辩护**：这正是 `ExecutionBackend` 接口的价值所在——接口统一、实现分离。Electron 端不需要 Docker，但架构设计参考了 OpenHands 的沙箱生命周期管理（创建/快照/恢复/销毁），只是底层实现从容器变成了子进程。而且 Electron 端的"无 Docker 本地执行"实际上是一个**竞争优势**——用户不需要安装 Docker 即可获得完整 Agent 体验。

---

### 致命缺陷 3：事件溯源与 LangGraph Checkpoint 的哲学冲突，复杂度被低估

**证据**：
- OpenHands V1 采用完整的**事件溯源**模型：所有状态变更记录为不可变事件，状态从事件流重建
- LangGraph 采用 **Checkpoint 快照**模型：按时间点保存完整状态快照，从快照恢复
- 这是两个根本不同的状态管理哲学——事件溯源是"重放事件得状态"，Checkpoint 是"直接加载状态"
- 04-实现方案.md 没有提到这个兼容性问题；03-开源项目.md 标注事件溯源为"参考但不直接复用"
- 要在 LangGraph 之上实现事件溯源需要：
  1. 自建 Event Log Middleware 记录每个状态变更
  2. 放弃 LangGraph 原生 checkpoint（或用 checkpoint 仅做缓存）
  3. 自己实现事件重放逻辑
  4. 处理部分事件重放、幂等性、事件版本演进等复杂问题

**影响**：事件溯源实现的 30-40 人日估算可能严重低估。如果完整复刻 OpenHands V1 的事件溯源模型，这可能需要 50-70 人日，是最大的单项成本。如果只做"轻量事件日志"（记录关键事件但不用于状态重建），则损失了事件溯源的核心价值（时间旅行调试、多 Agent 状态合并、全量审计）。

**辩护**：我们的策略是**借鉴事件溯源思想，而非完整复刻实现**。LangGraph Checkpoint 已经提供了足够的状态恢复能力，我们只需要在其上附加一个轻量 Event Log 用于审计和 UI 时间线展示。状态重建仍由 LangGraph 快速高效的 Checkpoint 机制负责。这是"汲取其思想精华，结合我们技术栈的实际优势"的最优取舍，而非削足适履。

---

## 维度 7：与其他候选策略的集成可行性

### vs Cline-primary：部分集成，架构互补 -- 非互斥

Cline 在 Agent 编排（Plan/Act Task Executor）、Diff UI（React Webview 组件）、MCP 100+ 生态上是最好的 TS 参考。但 Cline 是 VS Code 扩展而非独立应用——这正是 OpenHands-primary 的 Web 架构所填补的空白。**两者互补**：OpenHands 提供"应用外壳"（Web 架构 + 四面板布局），Cline 提供"内脏参考"（Agent 循环 + Diff 组件 + MCP 集成）。可同时参考两个项目在不同维度的最佳实践。

### vs Goose-primary：部分集成，面向不同阶段 -- 非互斥

Goose 在 Electron 桌面架构（Rust Core + TS/React UI + IPC 桥接）上是最佳参考。但 Goose 没有 Web-first 策略，而我们的 MVP 明确是 Web 端。**时间线上互补**：MVP 阶段以 OpenHands 为 Web 端架构参考；Phase 2/3 Electron 阶段大量借鉴 Goose 的 Electron 模式。同时 Goose 的 Recipe 系统可作为 Agent 技能编排的补充参考。

### vs 全自建：可配合，OpenHands 提供"验证过的路线图" -- 非互斥

全自建意味着每个架构决策都需要从零论证、试错和验证。OpenHands 通过 74K stars 和 SWE-Bench 77.6% 提供了一个"经过实战验证的架构路线图"——Plan/Code 双模、Agent Hub 模式、四面板布局、三层混合检索、Docker 沙箱。即使代码一行不复制，这些**架构决策**本身节省了大量的探索成本。**OpenHands-primary + 自建实现 = "按图施工 + 换材料"而非"盲建"**，这是最务实的路线。

---

## 总结段：为什么 OpenHands-primary 策略是 DeepCoder 的最优架构方案

OpenHands-primary 策略是 DeepCoder 的最优架构方案，原因在于它提供了**正确的架构范式 + 经过验证的产品路线**，而非仅仅是可复用的代码。

**第一，Web-first 架构与我们的交付策略完全对齐。** 我们明确以 Web 端起步、后续扩展到 Electron 桌面端。OpenHands 是同类产品中唯一一个以 Web SPA + Docker 后端架构做到 74K stars 的成功案例。其四面板 IDE 布局（文件树 + 编辑器 + 终端 + 对话）经过多次迭代验证，直接回答了我们"Web Agent 应该长什么样"的核心问题。

**第二，Plan/Code 双模是业界最成熟的风险控制范式。** OpenHands 的 Plan Mode（只读生成 PLAN.md） -> 审批门控 -> Code Mode（逐步执行）的流程，已被 Cline、Windsurf 等产品采纳为事实标准。这种"计划与执行分离"的模式天然适配 DeepAgents 的 TodoListMiddleware + interruptOn 机制——概念映射几乎 1:1，不需要额外的基础设施投入。

**第三，Agent Hub 架构模式为我们的工具生态留出了最大的扩展空间。** OpenHands 的 Plugin 式工具注册 + Environment 封装 + Event Bus 架构，映射到 DeepAgents Middleware 链后，允许我们以最小耦合度添加 Git、LSP、MCP、自定义工具等能力。每个 Middleware 是独立模块，扩展时不需要修改 Agent 核心循环。

**第四，上下文的三层混合检索（ripgrep + Tree-sitter + Chroma）是经过数据验证的方案。** Zilliz 实证研究显示，仅 grep 消耗约 72K tokens/任务且准确率低，引入语义搜索后降至约 43K tokens（节省 40%）。OpenHands 率先在编码 Agent 中采用此架构，节省了我们的试错成本。

**我们诚实地承认三个致命缺陷——Python 核心不可复用、Docker 在桌面端失效、事件溯源与 LangGraph 的哲学冲突——但在每个缺陷上，我们都有务实的缓解策略。** 我们不是复制 OpenHands 的代码，而是"用 TS 材料重建经过 74K stars 验证的架构蓝图"。Python -> TS 的概念映射已在本 paper 中逐项分析；Docker 失效通过 ExecutionBackend 接口抽象解决；事件溯源复杂度通过"轻量 Event Log + LangGraph Checkpoint"的组合方案合理降级。

**综合评估**：OpenHands-primary 策略提供的不是代码层面的复用，而是更高价值的**架构确定性**——在 74K developers 和 SWE-Bench 77.6% 的背书下，我们知道自己正在走向一条已被验证可行的路线。其他候选策略（Cline-primary 受限于 VS Code 扩展架构、Goose-primary 缺少 Web 战略、全自建缺乏蓝图）都无法提供相同级别的方向确定性。

**推荐**：采用 OpenHands-primary 策略，以 OpenHands 为架构蓝本，用 DeepAgents TS 作为实现材料。MVP 阶段聚焦 Web 端四面板 IDE + Plan/Code 双模 + 三层混合检索 + Diff 审阅 UI，总计约 165-225 人日。这是最务实、最高概率成功的路线。
