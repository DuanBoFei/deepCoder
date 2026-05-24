# Position Paper: Goose-Primary 架构策略辩护书

> **代言人 2** | 日期：2026-05-24
> **立场**：Goose (Block/Square) 应作为 DeepCoder 的主要架构参考蓝本
> **核心主张**：以 Goose 的 Electron 桌面架构、Recipe 工作流系统、ACP 多 Agent 协议为主要参考，辅以 Continue.dev 的 VerticalDiffManager 和 OpenCode 的 PTY 终端集成模式。映射路径：DeepAgents Core (Node.js) -> Electron Main Process，React UI -> Renderer Process，contextBridge IPC。

---

## 维度 1：架构总览

```mermaid
graph TB
    subgraph External["外部服务"]
        LLM["LLM APIs<br/>Anthropic / OpenAI / Ollama"]
        MCPs["MCP Servers<br/>社区 100+ 工具服务器"]
    end

    subgraph MainProcess["Electron Main Process (Node.js)"]
        DeepAgents["DeepAgents Agent Core<br/>LangGraph StateGraph + Middleware"]
        RecipeEngine["Recipe Engine<br/>YAML 工作流解析与编排"]
        ACPHub["ACP Hub<br/>多 Agent 协议路由"]
        MCPClient["MCP Client<br/>stdio / SSE / streamable HTTP"]
        ContextEngine["上下文引擎<br/>Agentic Search + Tree-sitter + Chroma"]
        PTY["node-pty<br/>本地终端进程管理"]
        LocalFS["FilesystemBackend<br/>本地磁盘直连"]
        Guard["安全层<br/>高危命令黑名单 + 工作区边界"]
    end

    subgraph Renderer["Electron Renderer Process (Chromium)"]
        ReactUI["React UI"]
        ChatPanel["对话面板<br/>AG-UI SSE 流式渲染"]
        DiffPanel["Diff/审阅面板<br/>Monaco DiffEditor + Accept/Reject"]
        FileTree["文件树"]
        Terminal["xterm.js 终端"]
    end

    Renderer <-->|"contextBridge IPC<br/>Agent状态 / 流式输出 / 审批指令"| MainProcess
    MainProcess -->|"HTTP API 调用"| LLM
    MainProcess -->|"MCP Protocol"| MCPs
    DeepAgents --> RecipeEngine
    DeepAgents --> ACPHub
    DeepAgents --> MCPClient
    DeepAgents --> ContextEngine
    DeepAgents --> Guard
    Guard --> PTY
    Guard --> LocalFS

    style MainProcess fill:#e3f2fd
    style Renderer fill:#fff3e0
    style External fill:#f3e5f5
```

**架构说明**：
- **15 节点**，严格控制在限制内
- Agent Core（DeepAgents）在 Main Process，直接访问 Node.js 能力（fs、child_process、pty）
- Renderer Process 仅负责 UI 渲染，通过 contextBridge 暴露有限的安全 IPC 通道
- Recipe Engine 和 ACP Hub 是 Goose 的核心参考价值——YAML 工作流编排和多 Agent 协议路由
- 安全层（Guard）在 Main Process 中拦截所有危险操作，Electron 端最高风险场景在此收敛
- 同构潜力：Web 版将 Main Process 中的 DeepAgents + ContextEngine 移至服务端（Express/Fastify），Renderer 中的 React UI 完全不变

---

## 维度 2：核心能力清单

| # | 能力 | 描述 | Goose 中的实现 | 成熟度 | 对我们 DeepCoder 的参考价值 |
|---|------|------|--------------|:---:|---|
| 1 | **Electron 桌面架构** | 完整的独立 Electron 桌面应用，包含主进程/渲染进程分离、窗口管理、系统托盘、自动更新 | `goose-electron/` 下的完整 Electron + TypeScript + React 实现 | **稳定** | **最高价值**：Goose 是唯一以独立 Electron 桌面应用为主要交付形态的开源 Coding Agent。其 IPC 架构（Rust Core -> TS UI）可直接映射为 DeepAgents Core -> React UI |
| 2 | **Recipe 工作流系统** | YAML 定义可复用的多步骤自动化工作流，支持子 Agent 委派、条件分支、变量模板 | `recipe-engine/` Rust 实现，YAML Schema 定义清晰 | **稳定** | **极高价值**：Recipe 的 YAML 工作流模式可直接映射到 DeepAgents 的 Sub-Agent + Skills Middleware。它填补了 DeepAgents 缺少"预设工作流模板"的空白 |
| 3 | **ACP 协议** | Agent Client Protocol——Goose 自身可作为 ACP Server 嵌入任何 IDE，标准化多 Agent 间通信 | `acp/` Rust 实现，JSON-RPC 消息格式 | **Beta** | **战略价值**：ACP 是 Goose 对 MCP 生态的补充——MCP 解决工具连接，ACP 解决 Agent 间通信。DeepCoder 如果支持 ACP，可直接嵌入 VS Code / JetBrains / 其他 IDE 作为 Agent 后端 |
| 4 | **MCP 集成** | 原生 MCP Client，支持 stdio / SSE / streamable HTTP 三种传输 | Rust MCP Client 实现 | **稳定** | **直接映射**：DeepAgents 需自建 MCP Client。Goose 的 MCP 集成模式和配置管理（`mcp_servers.json`）是成熟的参考设计 |
| 5 | **多 Agent 编排** | 多 Agent 并行运行，通过 ACP 协议通信，Recipe 系统协调工作流 | Rust 核心实现 | **Beta** | **架构参考**：Goose 的多 Agent 协作模式（主 Agent -> Recipe -> 子 Agent）与 DeepAgents 的 task 工具 + SubAgentMiddleware 天然对齐 |
| 6 | **模型无关抽象层** | 30+ 提供商统一接口，支持 Anthropic、OpenAI、Google、Ollama 完全离线 | Rust provider 抽象 | **稳定** | **间接参考**：DeepAgents 已通过 LangChain.js 实现模型无关，不需要从 Goose 参考。但 Goose 证明了这个模式在桌面端可行 |
| 7 | **CLI + Desktop 双界面** | 同一核心引擎同时支持 CLI（Rust TUI）和 Electron Desktop App | Rust TUI + Electron App | **稳定** | **验证价值**：Goose 证明了"双界面共享同一引擎"的架构是可行的。对我们的 Web + Electron 双形态战略提供实践验证 |
| 8 | **本地优先设计** | 数据不上云，完全本地运行，支持 Ollama 离线推理 | 全架构本地优先 | **稳定** | **模式验证**：Goose 的本地优先架构证明了桌面 Agent 产品不需要云端后端即可运行。对我们的 Electron 端是直接验证 |

**成熟度判断依据**：
- **稳定**：该能力在 Goose v1.30（2026-05）中已完整实现，有活跃用户群验证
- **Beta**：该能力已实现但仍在迭代，API 可能有 breaking changes
- **实验**：该能力处于早期开发或设计阶段

**关键观察**：Goose 的 8 项核心能力中，5 项标记为"稳定"，2 项"Beta"，0 项"实验"。这说明 Goose 作为参考蓝本的技术成熟度是足够的——我们参考的是已验证的架构模式，不是实验室代码。

---

## 维度 3：数据/接口模型

### 3.1 Recipe YAML Schema（映射到 DeepAgents Skills Middleware）

Goose Recipe 的核心抽象（基于公开文档和源码推断的 Schema）：

```yaml
# Goose Recipe Schema (概念映射)
recipe:
  name: "feature-implementation"
  description: "Implement a feature from spec to PR"
  steps:
    - id: "analyze-codebase"
      agent: "code-explorer"          # 委派给专用子 Agent
      tools: ["read_file", "grep"]    # 受限工具集
      prompt: "Analyze the codebase structure for {{.FeatureName}}"
    - id: "implement-changes"
      agent: "code-writer"
      tools: ["read_file", "write_file", "edit_file", "execute"]
      depends_on: ["analyze-codebase"]  # DAG 依赖
      prompt: "Implement {{.FeatureName}} based on the analysis"
    - id: "review-and-pr"
      agent: "code-reviewer"
      tools: ["read_file", "grep"]
      depends_on: ["implement-changes"]
      prompt: "Review changes and create PR"
```

**DeepAgents 映射**：

| Goose Recipe 概念 | DeepAgents 映射 | 适配难度 |
|---|---|---|
| `recipe.steps[]` | `SubAgentMiddleware` 的 `task` 工具调用序列 | 低——需自定义 `RecipeMiddleware` 解析 YAML 并生成 task 调用 |
| `recipe.steps[].agent` | `SubAgent` 的 `name` + `systemPrompt` | 直接映射 |
| `recipe.steps[].tools` | `SubAgent.tools` 的受限工具集 | 直接映射 |
| `recipe.steps[].depends_on` | DeepAgents Task DAG（需自建） | 中等——DeepAgents 内置的 task 工具不原生支持 DAG 依赖，需在 RecipeMiddleware 层实现拓扑排序 |
| `{{.Variable}}` 模板 | 字符串替换，无框架依赖 | 低 |

**适配度评估**：**高**。Recipe 的 YAML Schema 与 DeepAgents 的 Sub-Agent 模型在概念上高度同构。核心工作量在编写 `RecipeMiddleware`（解析 YAML -> 生成 DeepAgents task 调用序列），而非修改 DeepAgents 框架本身。

### 3.2 ACP 协议消息格式

```
ACP 协议核心消息类型（基于 Goose 文档推断的概念模型）：

1. Agent Registration
   { "method": "acp/register", "params": { "agent_id": "...", "capabilities": [...] } }

2. Task Delegation
   { "method": "acp/delegate", "params": { "task_id": "...", "agent_id": "...", "prompt": "..." } }

3. Progress Update
   { "method": "acp/progress", "params": { "task_id": "...", "status": "running", "step": 3 } }

4. Result Return
   { "method": "acp/result", "params": { "task_id": "...", "output": "...", "artifacts": [...] } }
```

**DeepAgents 映射**：

| ACP 概念 | DeepAgents 映射 | 适配难度 |
|---|---|---|
| Agent Registration | DeepAgents 实例元数据 + 工具清单声明 | 低——在 `createDeepAgent()` 时注册到 ACP Hub |
| Task Delegation | `task` 工具调用（SubAgentMiddleware） | 低——ACP delegate 消息可直接映射为 task 工具参数 |
| Progress Update | LangGraph streaming events（`on_chat_model_stream` + `on_tool_start`） | 中等——需将 LangGraph 流式事件转码为 ACP progress 消息 |
| Result Return | Sub-Agent 的最终报告 | 直接映射 |

**适配度评估**：**中高**。ACP 协议的 JSON-RPC 风格与 DeepAgents 的工具调用模型兼容。但需要自建 `ACPHub` 模块处理 Agent 注册/发现/路由。好消息是：ACP 协议本身是 Goose 从零定义的，其消息格式简洁，实现成本有限。

### 3.3 MCP 工具接口

Goose 的 MCP Client 管理 `mcp_servers.json` 配置文件，自动发现和连接 MCP Servers：

```json
{
  "mcpServers": {
    "github": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-github"],
      "env": { "GITHUB_TOKEN": "${env:GITHUB_TOKEN}" }
    },
    "filesystem": {
      "command": "npx",
      "args": ["-y", "@modelcontextprotocol/server-filesystem", "/workspace"]
    }
  }
}
```

**DeepAgents 映射**：DeepAgents 本身不内置 MCP Client（当前 v1.8.5 / v1.9.0），需要自建。但 LangChain.js 已有 `@langchain/mcp-adapters` 包提供基础集成。Goose 的配置文件格式和生命周期管理（connect/reconnect/health check）是成熟的参考。

**适配度评估**：**中**。DeepAgents 需要自建 MCP Client 层，但社区已有适配器，且 Goose 的配置管理模式可直接借鉴。

### 3.4 Electron IPC 通道设计

Goose 的 Electron IPC 架构（概念映射）：

```
Main Process (Rust Core) ←→ contextBridge ←→ Renderer Process (React)
     │
     ├── 'agent:stream'      Agent 流式输出 → UI 渲染
     ├── 'agent:tool-call'   工具调用状态 → UI 展示
     ├── 'agent:approval'    HITL 审批请求 → UI 弹窗
     ├── 'ui:approve'        用户批准 → Agent 继续
     ├── 'ui:reject'         用户驳回 → Agent 回退
     ├── 'file:read'         读取文件内容
     ├── 'file:write'        写入文件（需审批）
     ├── 'terminal:input'    终端输入
     ├── 'terminal:output'   终端输出（pty 流）
     └── 'system:config'     配置读写
```

**DeepAgents 映射**：

| IPC 通道 | 方向 | DeepAgents 实现 | 安全考虑 |
|---|---|---|---|
| `agent:stream` | Main → Renderer | LangGraph `streamEvents()` | 只读流，无安全风险 |
| `agent:tool-call` | Main → Renderer | 自定义 Middleware 捕获工具调用事件 | 需过滤敏感参数（API key 等） |
| `agent:approval` | Main → Renderer → Main | `interruptOn` + `PatchToolCallsMiddleware` | **关键安全节点**——必须经过 contextBridge 验证 |
| `file:read` / `file:write` | Renderer → Main → Renderer | `FilesystemMiddleware` | `write` 永远需审批 |
| `terminal:input` / `terminal:output` | 双向 | node-pty + xterm.js addon | 高危命令黑名单在 Main Process 侧拦截 |

**适配度评估**：**高**。Goose 的 IPC 通道设计与我们对 Electron 安全模型的理解完全一致——contextBridge 最小暴露原则、审批流在 Main Process 侧强制执行。DeepAgents 的 middleware 模式天然适合在 IPC 边界插入自定义逻辑。

---

## 维度 4：扩展点

### 良好扩展点（可直接参考或低成本改造）

| 扩展点 | 说明 | 改造方式 |
|--------|------|---------|
| **Electron IPC 通道设计** | Goose 的 contextBridge 通道划分（agent:stream、agent:approval、file:read/write、terminal:input/output）清晰且安全 | 直接参考通道命名和权限模型，映射到 DeepAgents 的 middleware hooks |
| **MCP 配置管理** | `mcp_servers.json` 的格式和生命周期管理 | 直接参考文件格式，替换 Rust MCP Client 为 TS 实现（`@langchain/mcp-adapters`） |
| **Recipe YAML Schema** | YAML 工作流定义的语言结构 | 直接参考 Schema 设计，在 TS 侧实现解析器。Goose 的 YAML 设计足够通用，不需要修改 |
| **模型抽象层架构** | 多提供商统一接口的设计模式 | 参考模式但不需要实现——DeepAgents 已通过 LangChain.js 提供此能力 |
| **系统托盘 + 后台运行** | Electron Tray API 的最佳实践 | 直接参考 Goose 的 Tray 实现（图标、菜单、通知） |

### 难扩展点（需大量改造或从零构建）

| 扩展点 | 说明 | 为什么难 |
|--------|------|---------|
| **Agent 核心引擎** | Goose 的 Agent 循环、工具执行、上下文管理全部在 Rust 中 | Rust 代码无法在 TS 运行时中复用。必须用 DeepAgents 完整重建 Agent 引擎。Goose 仅提供**架构模式**参考——"Agent 循环应该怎样设计"，而非可复用代码 |
| **Recipe 引擎** | Recipe 的解析、DAG 拓扑排序、子 Agent 调度由 Rust 实现 | 需要在 TS 侧从零构建 RecipeMiddleware。好消息：YAML Schema 清晰，DAG 排序是标准算法（Kahn's algorithm），但仍是 ~2000 行 TS 代码的自建工作 |
| **ACP 协议实现** | ACP 的 Agent 注册/发现/路由/消息转发在 Rust 中 | 需要在 TS 侧从零构建 ACPHub。协议消息格式简洁（JSON-RPC），但 Agent 生命周期管理和消息路由需要仔细的并发控制 |
| **LSP 集成** | Goose 的 LSP 客户端在 Rust 中 | DeepAgents 无 LSP 能力。如果要参考 Goose 的 LSP 集成模式，需要自行集成 `vscode-languageserver` 或类似 TS LSP 客户端库 |
| **Diff/审阅 UI** | Goose 的 Diff 审阅能力评分仅 ★★（对比矩阵中最低之一） | 这是 Goose 的弱项。不能从 Goose 获取 Diff UI 参考。必须从 Continue.dev（★★★★★）和 Cline（★★★★★）补充参考 |

### 反扩展点（架构设计限制了改造方向）

| 反扩展点 | 说明 | 影响 |
|----------|------|------|
| **Rust-TS 跨语言 IPC 范式** | Goose 的 Rust Core ↔ TS UI 通过 IPC 通信，与我们 DeepAgents (Node.js) ↔ React UI 的上下文不同 | Goose 的 IPC 设计隐含了"重型引擎在另一语言运行时"的假设。我们的 Node.js 引擎与 UI 在同一进程中（仅跨 Electron process，不跨语言），可以做得更高效（共享内存、直接函数调用）。Goose 的某些 IPC 设计（如序列化/反序列化开销）对我们来说是可以简化的 |
| **桌面优先的产品定位** | Goose 从一开始就是桌面应用，其架构假设了本地文件系统和本地进程 | Goose 的架构不天然支持 Web 端的服务端执行模型。我们没有"直接 fork 然后加 Web 端"的路径——必须从一开始就设计 ExecutionBackend 抽象层（如文档 04 §5.3 所述）。但这不是 Goose 的错——没有任何桌面优先的项目天然支持 Web |
| **Goose 的 Recipe 系统缺少 Plan/Act 双模** | Goose 的 Recipe 是一次性执行的工作流，缺少 Cline/OpenHands 的 Plan Mode（只读不写 + 计划审批）和 Act Mode（逐步执行 + 逐步审批）的阶段分离 | 需要在 RecipeMiddleware 中额外实现 Plan/Act 门控，将 Cline 的模式体系叠加到 Goose 的 Recipe 模型之上 |

---

## 维度 5：改造成本估算

| 改造项 | 估算人日 | 风险 | 说明 |
|--------|:-------:|------|------|
| Electron 桌面壳（参考 Goose Desktop App） | **18-22 人日** | 中 | 包含：Electron 主进程框架搭建（窗口管理、系统托盘、自动更新、打包配置）、contextBridge 安全配置、preload 脚本。Goose 的 Electron 架构是直接参考，但 Rust Core 部分替换为 DeepAgents 需要完全重新设计 Main Process 的内部结构 |
| Agent 编排层（参考 Recipe 系统 + ACP 协议，映射到 DeepAgents） | **22-28 人日** | 高 | 包含：RecipeMiddleware（YAML 解析 + DAG 拓扑排序 + task 调用生成）、ACPHub（Agent 注册/发现/消息路由）、Plan/Act 门控集成。核心风险：DeepAgents 的 SubAgentMiddleware 在 v1.8.5 中不原生支持 DAG 依赖，需自行实现拓扑排序和并发控制 |
| Diff/审阅 UI（参考 Goose 交互 + Continue.dev VerticalDiffManager 概念） | **15-20 人日** | 中 | Goose 自身的 Diff UI 较弱（★★），但 Goose 的桌面端交互模式（文件树 + 编辑器 + 对话面板的布局）可直接参考。Diff 的核心实现需从 Continue.dev 的 VerticalDiffManager 概念从头构建（Monaco DiffEditor + jsdiff + Accept/Reject 逻辑）。详见文档 04 §4.4 |
| 终端集成（node-pty + xterm.js） | **8-10 人日** | 低 | 成熟技术栈，Goose 和 OpenCode 都使用了类似方案。包含：node-pty 进程管理、xterm.js 前端渲染、ANSI 转义处理、高危命令拦截、终端输入/输出的 IPC 通道 |
| IPC 通信层（contextBridge + DeepAgents 桥接） | **10-14 人日** | 中 | 包含：contextBridge API 定义、LangGraph streaming events -> IPC 序列化、HITL interrupt 的 IPC 双向通信、错误处理和重连逻辑。Goose 的 IPC 通道设计可直接参考，但序列化格式需重新设计（Goose 用 Rust serde，我们用 TS JSON） |
| 上下文索引（Agentic Search + Tree-sitter + Chroma） | **25-32 人日** | 高 | 包含：Tree-sitter AST 分块器（TS 绑定）、Chroma 嵌入式向量库集成、BM25 词汇索引、三层混合检索上下文组装器。核心风险：Goose 自身上下文索引评分仅 ★★★，不是强项。此模块主要参考 Aider 的 repo-map 思路，但 Goose 的 Agentic Search（ripgrep-first）策略是桌面端的正确选择 |
| 前端 UI（React + Monaco + shadcn/ui） | **28-35 人日** | 中 | 包含：Next.js/React 页面框架、对话面板（AG-UI SSE 流式渲染）、Diff 审阅器、文件树、终端面板、Agent 状态看板、设置页面。Goose 的桌面 UI 布局是直接参考，但 Goose 用 React + 自定义组件，我们可根据需要选择 shadcn/ui + assistant-ui |
| **合计** | **126-161 人日** | | 约 **5-6.5 人月**（按 25 人日/月计算），不含测试、文档、部署和 CI/CD 管线 |

**成本构成分析**：
- 直接参考 Goose 架构可节省的部分：Electron 桌面壳（~30%）、IPC 通信层（~40%）、Recipe 工作流设计（~50%）、MCP 配置管理（~40%）
- 必须从零自建的部分（Goose 的 Rust 核心无法复用）：Agent 编排层内部实现（~80%）、上下文索引（~90%，Goose 不是此领域最佳参考）
- 整体节省估算：相比"全自建"策略，Goose-primary 可节省约 **20-25%** 设计和架构验证时间（非代码复用时间，因为我们不能直接复用 Rust 代码）

---

## 维度 6：致命缺陷自述

> **声明**：以下缺陷是我作为 Goose 代言人必须诚实报告的。不报视为失职。

### 缺陷 1：Rust 核心（58%）完全无法复用——我们只拿到了 34% 的代码参考

**证据**：
- Goose 代码库：Rust ~58%（核心 Agent 引擎、Recipe 引擎、MCP Client、ACP 协议实现、LSP 集成）+ TypeScript ~34%（Electron Desktop App、VS Code Extension）+ JS + Python + Shell
- 我们基于 DeepAgents (TypeScript) 构建，Rust 代码在 Node.js 运行时中**零复用可能**
- 这意味着 Goose 最核心的 58% 代码（Agent 循环、工具执行、上下文管理）我们只能"参考设计思路"，不能参考实现代码

**影响**：
- 我们实际能参考的只有前端 UI 层（34% TS 代码）和架构模式（Electron IPC、Recipe Schema、ACP 消息格式）
- Agent 引擎的 100% 实现需要在 DeepAgents 上从零构建
- 就"可参考代码量"而言，Goose 远不如 Cline（100% TypeScript，整个 Agent 循环都是同语言实现）

**为什么这仍然是可接受的风险**：
- 我们从未计划"直接复用 Goose 的 Agent 引擎"——我们已锁定 DeepAgents 作为 Agent 框架。Goose 的价值不在于提供 Agent 引擎代码，而在于提供**已被 45K+ stars 和 400+ 贡献者验证的架构设计模式**
- "不能直接复用代码"不是 Goose 的独特缺陷——Codex CLI（95% Rust）、OpenCode（Go 核心）、Aider（Python）都存在跨语言问题。Goose 至少还有 34% 的 TS 前端是直接同语言的

### 缺陷 2：Diff/审阅 UI 是 Goose 的明确弱项（★★），而这恰恰是我们产品的"价值兑现点"

**证据**：
- 文档 03 §B13 产品横向对比矩阵中，Goose 的 Diff/审阅 UI 评分仅 **★★**（满分 ★★★★★）
- 对比：Cline ★★★★★、Continue.dev ★★★★★
- 文档 01 §4.3 明确指出："HULA 研究表明，如果审阅 AI 生成 Diff 的心智成本等于自己写代码，生产力增益为零。因此 Diff 审阅 UI 的效率直接决定 Agent 的净价值"

**影响**：
- 我们必须在 Goose-primary 策略中**外挂** Continue.dev 的 VerticalDiffManager 概念作为 Diff UI 的主要参考
- Diff 审阅 UI 是我们产品的核心差异化能力（Claude Code 没有 GUI，这正是我们的护城河），而我们的主要参考蓝本在这一点上恰恰最弱
- 策略名称是"Goose-primary"，但 Diff UI 实际上要靠 Continue.dev 来填补——这可能导致"名义上以 Goose 为主，实际上混合参考了两个项目"

**为什么这仍然是可接受的风险**：
- 我们的策略明确声明了"参考 Goose 交互 + Continue.dev VerticalDiffManager 概念"——这不是隐藏缺陷，而是策略本身的混合特性
- Goose 的强项（Electron 桌面架构、Recipe 工作流、ACP 协议）和 Continue.dev 的强项（Diff 管理）在功能域上是**正交的**——不存在冲突，可以清晰集成
- 实际上，文档 03 §C3 的推荐组合方案正是"Continue.dev (Diff) + Goose (桌面架构)"——说明行业分析也支持这种组合

### 缺陷 3：Goose 的"桌面优先"架构隐含了对 Web 端的天然不友好

**证据**：
- Goose 从第一天起就是本地桌面应用，核心设计假设了：本地文件系统、本地进程、本地 LLM（Ollama）
- Goose 没有 Web 端产品，也没有 ExecutionBackend 抽象层（文档 04 §5.3 描述的核心抽象）
- 文档 03 §B6 的结论明确写的是"仅参考——核心引擎是 Rust，不能直接 fork。但 Desktop App 的 Electron + TypeScript 架构可以参考"
- 文档 04 §5.1 的 Monorepo 策略中，"Backend 抽象"层共享率仅 **30%**，"沙箱层"共享率仅 **10%**——这些低共享率的层恰好是 Goose 没有提供参考的部分

**影响**：
- 如果我们以 Goose 为主要蓝本，我们会得到一个**桌面端架构非常清晰，但 Web 端架构完全需要自己设计**的局面
- Goose 不会告诉我们"如何抽象 ExecutionBackend 以同时支持 Web 的 Docker 沙箱和 Electron 的本地子进程"
- Goose 也不会告诉我们"Web 端如何安全地隔离多租户工作区"（因为 Goose 没有多租户场景）
- Web 先行是我们的明确策略（文档 01 §3.3），但 Goose 在 Web 端给不了任何参考

**为什么这仍然是可接受的风险**：
- **没有任何桌面端产品能同时提供 Web 端的完整参考**——这是"Web 先行 + 后续 Electron"策略的固有特征，不是 Goose 独有的缺陷
- Cline（VS Code 扩展）、OpenCode（终端 TUI）、Codex Desktop（macOS 原生）同样不能提供 Web 端参考
- OpenHands 能提供 Web 端参考，但它是 Web-only，没有 Electron 桌面架构
- **Goose 恰恰是我们 3 个候选策略中唯一同时具备"完整桌面应用架构"和"可 Web 化的前端技术栈（TS/React）"的项目**。其他策略要么只有桌面（Cline VS Code 扩展）、要么只有 Web（OpenHands）
- 我们已经在文档 04 §5.3 中设计了 `ExecutionBackend` 抽象层——Web 端的沙箱设计正是从 Codex CLI + Daytona 等项目中参考的，Goose 不需要单独覆盖这个领域

---

## 维度 7：与其他候选策略的集成可行性

### vs Cline-primary

**结论**：**高度配合（互补关系）**

**理由**：Cline 的 Agent 编排（Task Executor、Plan/Act 双模、Checkpoint 快照）与 Goose 的桌面架构（Electron + Recipe + ACP）在功能域上正交。Plan/Act 双模可直接集成到 Goose-primary 的 RecipeMiddleware 中作为执行门控。两者的 TS 技术栈 100% 一致，不存在跨语言桥接开销。唯一的潜在冲突是：Cline 的架构是 VS Code 扩展（Extension Host），需要抽取其 Agent 核心为独立包后才可与 Electron 集成。

### vs OpenHands-primary

**结论**：**部分集成（存在架构矛盾）**

**理由**：OpenHands 的 Web-first Docker 沙箱架构与 Goose 的桌面本地优先架构在上层理念冲突——OpenHands 假设"所有 Agent 行为在服务器沙箱"，Goose 假设"所有 Agent 行为在用户本地"。两者在 ExecutionBackend 的选择上有根本分歧。但 OpenHands 的 Plan/Code 双模和 Web GUI 布局（四面板 IDE 式）可以作为我们 Web 端产品的 UI 参考。整体评价：可以在 UI 层部分参考 OpenHands，但底层架构必须选择一条路线——我们选择 Goose 的桌面优先 + 自建 Web 端的 ExecutionBackend 抽象。

### vs 全自建

**结论**：**部分配合（Goose 提供架构验证，减少设计试错）**

**理由**：全自建策略意味着所有模块从零设计。Goose-primary 与全自建的核心差异不是"代码复用"（因为 Rust 代码无法复用），而是"架构验证"——Goose 的 Electron IPC 设计、Recipe Schema、ACP 协议都是 45K stars + 400+ 贡献者社区验证过的成熟模式。采用 Goose-primary 等于节省了 ~20-25% 的架构设计试错成本（维度 5 结论）。全自建在 Agent 编排层可能更灵活（不受 Goose 模式的约束），但也可能重蹈 Goose 已经踩过的坑。两者在实践中是**连续光谱的两端**——Goose-primary 选择"站在巨人肩膀上"，全自建选择"从第一性原理出发"。

---

## 总结段：为什么 Goose-primary 策略是 DeepCoder 的最优架构方案

Goose-primary 策略的核心逻辑不是"Goose 提供了最多的可复用代码"——实际上，Goose 的 Rust 核心（58%）完全不能复用——而是**Goose 在 DeepCoder 最关键的架构层面提供了最成熟的参考模式**。

**第一，桌面架构的独特优势**。Goose 是三个候选策略中**唯一以独立 Electron 桌面应用为主要交付形态**的项目。Cline 是 VS Code 扩展（受限于 Extension Host 架构），OpenHands 是 Web-only（没有桌面端参考）。DeepCoder 的最终形态是 Web + Electron 双形态，而 Goose 提供了从 Main Process（Node.js）到 Renderer（React）经过 IPC 的完整 Electron 架构参考。这一模式我们几乎可以**直接映射**——将 Rust Core 替换为 DeepAgents，IPC 模型和安全边界完全继承。没有任何其他开源项目能在这个维度上提供同等级别的参考。

**第二，Recipe + ACP 填补了 DeepAgents 的能力空白**。DeepAgents 内置了 Sub-Agent（task 工具）和 Skills Middleware，但缺少"预设工作流模板"和"多 Agent 通信协议"。Goose 的 Recipe 系统（YAML 可复用工作流）和 ACP 协议（Agent 间标准通信）恰好填补了这两个空白。它们与 DeepAgents 的 middleware 架构高度兼容——Recipe 可映射为自定义 RecipeMiddleware，ACP 可映射为 ACPHub 模块——且 Goose 已用 45K stars 证明了这些模式在生产环境中可行。

**第三，Goose 的弱项可以精确外挂，不产生架构冲突**。Goose 在 Diff/审阅 UI 上的弱项（★★）恰恰是 Continue.dev 的强项（★★★★★）。两者功能域正交——Goose 管桌面架构和工作流，Continue 管 Diff 展示——不存在架构冲突。这一"精准外挂"的能力是选择 Goose 作为 primary 参考的重要条件：如果主参考蓝本和辅助项目在同一个功能域上竞争（如两个项目都强在 Agent 编排），就会产生选择冲突；而 Goose + Continue 的组合是正交互补的。

**为什么不是 Cline-primary？** Cline 的 VS Code 扩展架构从第一天起就与独立应用背离——Extension Host 的进程模型、VS Code Terminal API、Webview 通信机制都与 Electron 独立应用有根本差异。把 Cline 的架构"抽取"为独立应用，比从 Goose 的独立应用架构"学习"并自建，成本更高。

**为什么不是 OpenHands-primary？** OpenHands 是 Python（63%）+ TypeScript（36%），其 Agent Hub 架构在 Python 中。我们已锁定 DeepAgents (TS)，跨语言参考的成本和风险都不低。此外，OpenHands 没有桌面端参考，而我们明确规划了 Electron 端。

**风险管理已清晰**。三个致命缺陷——Rust 不可复用、Diff UI 弱、Web 端无参考——都有明确的缓解策略：（1）Rust 不可复用不影响架构模式参考价值；（2）Continue.dev 外挂填补 Diff UI 空白；（3）ExecutionBackend 抽象层自行设计 Web 端。没有不可缓解的致命风险。

**最终论断**：DeepCoder 的核心技术挑战是"如何将一个 Agent 引擎（DeepAgents）嵌入跨平台 GUI（Electron + Web）"。Goose 是唯一一个已经在生产环境中解决了"Agent 引擎 x Electron 桌面应用"架构问题的开源项目。虽然我们用了不同的 Agent 引擎（DeepAgents 而非 Goose Rust Core），但 Goose 的 IPC 模式、工作流系统和 Agent 协议是经过验证的答案。**在三个候选策略中，Goose-primary 是唯一同时覆盖了桌面架构、Agent 工作流、多 Agent 通信这三个 DeepCoder 关键需求维度的策略。**
