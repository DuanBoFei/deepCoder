# 集成评估报告：多策略复合工程可行性

> 评估日期：2026-05-24
> 角色：集成评估师（立场中立）
> 评估范围：8 种方案（3 种单参考 + 全自建 + 4 种复合方案）

---

## 评估方法论

### 关键工程约束（影响所有评分）

以下事实贯穿全部评估，作为不可动摇的评分锚点：

1. **技术栈锁定 100% TypeScript**：DeepAgents TS (v1.8.5 稳定)、Node.js、React、Electron、Next.js。任何引入非 TS 运行时依赖的方案都会承受运维复杂度惩罚。
2. **DeepAgents 已是框架层**：Agent 编排引擎（Planning、Filesystem、Sub-agents、Context Mgmt）由 DeepAgents 提供，候选策略只是**架构模式参考源**，非框架替代品。
3. **所有参考均为"概念级参考"（非代码 fork）**：03-开源项目.md 明确了每个候选项目的复用方式——Cline "拆模块+参考"、Goose "仅参考"、OpenHands "仅参考"。不存在代码级集成，但存在**架构模式翻译成本**。
4. **语言不匹配惩罚**：Goose 核心 58% Rust、OpenHands 核心 63% Python、仅 Cline 100% TypeScript。语言差异影响：模式理解效率、原型验证能力、架构决策信心。这是**可验证的工程事实**，不是主观偏好。

### 评分尺度

| 分数 | 含义 |
|:---:|------|
| 9-10 | 近乎无额外成本，架构模式可直接映射 |
| 7-8 | 有额外成本但可控，在合理范围内 |
| 5-6 | 有显著额外成本，需要充分论证才值得 |
| 3-4 | 成本很高，仅特殊场景下可取 |
| 1-2 | 工程上不可行或有致命缺陷 |

### 6 维度说明

| # | 维度 | 评估内容 |
|---|------|---------|
| 1 | 集成边界 | 参考项目与我们的技术栈之间在哪里对接——概念级参考的边界清晰度、模式映射的直接性 |
| 2 | 数据/接口冲突 | 不同参考项目的接口模型、通信协议、状态管理范式之间的兼容性，及所需的统一抽象层厚度 |
| 3 | 版本/依赖冲突 | 理解/验证参考项目所需的多语言运行时、多工具链，以及可能与我们的 Node.js 生态发生的冲突 |
| 4 | 总改造成本 | 该方案的额外工作量（除各模块独立开发之外，因多参考源协调而产生的架构设计、模式翻译、集成验证成本） |
| 5 | 运维复杂度 | 方案是否增加 infra 负担（多语言运行时、额外服务编排、多构建管道） |
| 6 | 推荐分 | 1-10 分，综合以上 5 维工程可验证度的最终推荐度 |

---

## 各方案评估

### 方案 1：单 Cline-primary

**定义**：以 Cline 的架构模式（Task Executor、Plan/Act 双模、Checkpoint 快照、MCP 100+ 生态）为唯一主要参考蓝本，其他模块自行设计。

**核心优势**：Cline 是唯一 100% TypeScript 的候选参考项目（59K stars、5M+ VS Code 安装量），其 Agent 编排模式与我们的 DeepAgents TS 技术栈**语言完全同构**。Task Executor 架构（主循环 + 工具调用 + 状态广播）可直接用 TypeScript 阅读、理解、映射。

**核心缺陷**：
- Cline 是 VS Code 扩展，非独立应用。其 React Webview 基于 VS Code Extension API（`vscode.window.createWebviewPanel`），不能直接映射到独立 Electron/Web 应用。
- 缺少 Electron 桌面应用架构参考（主进程/渲染进程分离、IPC 通信模式、系统集成）。
- 缺少 Web 端服务器端架构参考（沙箱、多租户、会话管理）。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 模式参考，边界尚清 | Cline 的 Agent 编排模式（Plan/Act、Checkpoint、MCP）可直接作为 DeepAgents 中间件设计的参考。但 Desktop/Web 架构层面无参考，需自建。边界单一（一个参考源），清晰度高。 |
| **数据/接口冲突** | 中等 | Cline 使用 gRPC (VS Code Extension ↔ Webview)。我们需要 IPC (contextBridge) + HTTP SSE。协议层需自行设计，但冲突仅存在于"参考了不用的协议"——不影响实际实现。 |
| **版本/依赖冲突** | 低 | 纯 Node.js 生态。理解 Cline 源码仅需 VS Code + Node.js，无额外语言环境需求。**所有候选方案中最低**。 |
| **总改造成本** | +15-20 人日 | 主要额外工作量：从零设计 Electron 主进程/渲染进程架构（参考缺失）、从零设计 Web 端服务器架构（参考缺失）。Agent 编排侧因 Cline 参考充分，几乎无额外成本。 |
| **运维复杂度** | 低 | 单一 Node.js 进程（Web 端）+ 单一 Electron 进程（桌面端）。无需 Docker、无需多语言运行时、无需额外服务编排。**所有候选方案中最低**。 |
| **推荐分** | **7/10** | 如果目标仅做 Agent 编排层（不做 GUI），这是最优参考。但因缺少 Desktop/Web 架构参考，需要在这两个领域完全自建，额外工作量将落在这两个模块上。 |

---

### 方案 2：单 Goose-primary

**定义**：以 Goose 的架构模式（Electron Desktop App、Recipe 工作流、ACP 多 Agent 协议）为唯一主要参考蓝本，Agent 编排自行设计。

**核心优势**：Goose 是唯一具有**完整独立 Electron Desktop App** 的开源 Coding Agent（45K stars，Block/Square 出品）。其 Electron + TypeScript/React 架构（Main Process → Renderer IPC 模式）与我们目标一致，是桌面架构的最佳参考。

**核心缺陷**：
- Goose 核心 Agent 引擎 58% Rust。Agent 编排逻辑（工具调度、MCP/ACP 消息路由）的**参考代码无法直接阅读**（需 Rust 技能），模式翻译存在误读风险。
- Goose 缺少独立的 Diff 审阅 UI（其审阅能力弱，03 报告仅 ★★）。
- Goose 是"on-machine agent"，Web 端架构完全无参考。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 模式参考，边界清但需翻译 | Goose 的 Electron 架构模式（Rust Core → TS UI via IPC）可映射为 DeepAgents Core (Node.js) → TS UI via IPC。映射路径清晰但中间隔了一层语言翻译。Agent 编排无参考——这是最大的缺口。 |
| **数据/接口冲突** | 中等偏高 | Goose 的 MCP/ACP 协议设计偏 Go 生态思维（强类型、枚举驱动）。DeepAgents 的工具系统基于 LangChain Tool 抽象（Zod schema + 函数签名）。协议风格差异显著，需要适配。 |
| **版本/依赖冲突** | 中等 | 理解 Goose 源码需要 Rust 工具链（cargo、rustc）。虽然我们不会编译 Rust 代码，但阅读和验证理解需要 Rust 环境。**语言障碍增加了架构决策的验证成本**。 |
| **总改造成本** | +20-25 人日 | 主要额外工作量：从零设计 Agent 编排层（Goose 核心是 Rust，Agent 模式无法直接参考）、从零设计 Diff 审阅 UI（Goose 此领域弱）、从零设计 Web 端架构（Goose 无 Web 版）。Desktop 侧因 Goose 参考充分，节省工作量。 |
| **运维复杂度** | 中等 | Desktop 端 Node.js 单进程 + Electron（与方案 1 相同）。但团队需要具备 Rust 代码阅读能力（用于理解参考项目的架构决策），增加了人力要求而非运行时复杂度。 |
| **推荐分** | **6/10** | 如果目标仅做 Electron 桌面壳（不做 Agent 编排），这是最优参考。但 Agent 编排才是产品的核心——在核心领域无 TS 参考是重大缺陷。 |

---

### 方案 3：单 OpenHands-primary

**定义**：以 OpenHands 的架构模式（Docker 沙箱、Agent Hub、事件溯源状态管理、Web-first 设计）为唯一主要参考蓝本，Agent 编排和桌面架构自行设计。

**核心优势**：OpenHands（74K stars，MIT）是最成熟的 Web-first 自主 AI 软件工程师。其 Docker 沙箱集成模式、事件溯源（Event Sourcing）状态管理、CodeAct 工具设计哲学是 Web 端架构的优秀参考。

**核心缺陷**：
- Agent Hub 核心 63% Python。Agent 编排逻辑（工具注册、环境封装、事件总线）的代码无法直接复用，需从 Python 翻译为 TypeScript。
- 无桌面应用架构（OpenHands 是纯 Web 产品）。
- Docker 强依赖——OpenHands 的运行模型假定 Docker 存在。Web 端可以接受，但 Electron 端用户不应被要求安装 Docker。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 模式参考，跨语言翻译 | OpenHands 的 Agent Hub 架构（Python）→ DeepAgents middlewawre 架构（TS）。映射存在但代价高——Python 的动态类型、asyncio 并发模型与 TypeScript 的静态类型、LangGraph 状态图有本质差异。 |
| **数据/接口冲突** | 中等偏高 | OpenHands 使用 Python 事件总线（Event Stream）+ Agent-Computer Interface (ACI)。DeepAgents 使用 LangGraph StateGraph + streaming。状态管理范式根本不同（事件溯源 vs 状态图），统一抽象层较厚。 |
| **版本/依赖冲突** | 中高 | 理解 OpenHands 源码需要 Python 环境（pip, poetry）+ Docker（运行沙箱）。实际开发中团队需要维护 Python 环境仅用于"读懂参考项目"——纯开销。 |
| **总改造成本** | +20-25 人日 | 主要额外工作量：从零设计 Agent 编排层（Python 代码需翻译，存在误读风险）、从零设计 Electron 桌面架构（OpenHands 不涉及桌面）。沙箱层的 Docker 集成可直接参考，节省部分工作量。 |
| **运维复杂度** | 中高 | Web 端需 Docker（继承自 OpenHands 的沙箱模式）。虽然 04-实现方案已独立选择 Docker 方案，但遵循 OpenHands 模式会使 Docker 成为必需而非可选。Electron 端不受影响。 |
| **推荐分** | **5/10** | 如果目标仅做 Web 端（不做桌面版），这是有价值的参考。但 Agent 编排的 Python→TS 翻译成本加上桌面架构完全缺失，使其在单参考策略中最弱。 |

---

### 方案 4：全自建（红队方案）

**定义**：不依赖任何单一开源项目作为主要参考蓝本，所有模块从零设计构建，仅从各项目吸取概念级启发。

**核心优势**：完全架构自由——无历史包袱、无参考项目假设的限制、无"翻译失真"风险。所有接口和协议自行定义，表面上看零集成冲突。

**核心缺陷**：
- 失去 12 个成熟产品（Cline 59K stars、Goose 45K、OpenHands 74K 等）的工程验证。每个架构决策需要从第一性原理出发，没有"这个模式在 N 万用户规模下已验证"的保障。
- 架构风险最高——错误的设计决策在后期发现，修正成本极高。Cline 的 Plan/Act 双模、Goose 的 Electron IPC 模式、OpenHands 的 Docker 沙箱都是经过大规模用户验证的，放弃这些验证等于放弃免费的质量保证。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 无外部边界 | 所有模块内部定义，不存在参考源间的边界问题。但这是"零冲突"而非"零成本"——每个模块需要独立完成从需求到架构设计的全链路，没有经过验证的模式作为起点。 |
| **数据/接口冲突** | 低 | 自行定义，无外部冲突。但**接口设计的试错成本**不体现在此维度——错误的接口设计会导致后期大规模重构，这是隐形成本。 |
| **版本/依赖冲突** | 低 | 完全 Node.js 生态，无需额外语言环境。**所有方案中最低**（与方案 1 并列）。 |
| **总改造成本** | +40-60 人日 | **所有方案中最高**。与 Cline+Goose 复合方案相比，额外增加约 30-50 人日的架构设计、模式验证、试错修正工作量。主要包括：Agent 主循环架构设计（无参考）、Electron IPC 协议设计（无参考）、Diff 审阅交互模式设计（无参考）、沙箱集成架构设计（可能有独立参考但非体系化）。 |
| **运维复杂度** | 中等 | 与我们自行设计的架构选择相关，但不存在因参考项目而引入的额外依赖。Web 端需要服务器、Electron 端仅需打包。 |
| **推荐分** | **4/10** | 只有一种场景下此方案可取：所有开源参考项目存在**根本性架构缺陷**，以至于"参考它们"的负面影响超过"从零设计"的风险。但 03-开源项目.md 的调查显示 Cline、Goose 的架构在各自领域都是经过验证的优秀设计。放弃这些验证信号是不理性的工程选择。 |

---

### 方案 5：Cline + Goose 复合

**定义**：Agent 编排用 Cline 模式参考 + 桌面架构用 Goose 模式参考。Web 端架构独立设计或从通用 Web 模式构建。

**核心优势**：两个参考源各自覆盖了**用 TypeScript 可理解的最关键领域**——Cline 贡献 Agent 编排（TS 100%），Goose 贡献桌面架构（TS 34%，恰好是桌面部分）。避免了 Python/Rust 核心代码的翻译成本。边界清晰：Agent 层参考 Cline，UI/Shell 层参考 Goose。

**核心缺陷**：
- 两个参考源的架构需要统一到一个系统中：Cline 的 gRPC 通信模式 vs Goose 的 MCP IPC 模式。需要一个统一的跨层通信抽象。
- Web 端架构缺少专项参考（Goose 无 Web 版，Cline 无独立 Web 版）。但 Web 架构（Next.js + API routes）是通用技术，参考需求低于 Agent 编排和桌面架构。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 两层对接，边界清晰 | Agent 编排层参考 Cline（Task Executor、Plan/Act、Checkpoint）→ 映射到 DeepAgents middleware。UI/桌面层参考 Goose（Electron Main/Renderer IPC、系统集成）→ 映射到我们的 Electron 架构。两层之间的边界是 DeepAgents 实例——与 UI 通过 LangGraph stream events 通信。边界自然对齐。 |
| **数据/接口冲突** | 中等 | 需要设计统一的跨层通信抽象（Agent ↔ UI）。Cline 侧使用类似状态广播的 push 模式，Goose 侧使用 MCP 风格的 request/response。**需要一个 thin adapter 层统一两者**（约 3-5 人日）。这不是不可解决的冲突——两者都是 Node.js 生态，适配层可在 500 行 TS 内完成。 |
| **版本/依赖冲突** | 低 | Cline 和 Goose 的 TS 部分均基于 Node.js + React。理解两个参考源的代码只需要 Node.js + VS Code。**无需额外语言环境**。Goose 的 Rust 部分可以不阅读（我们只参考其 TS UI/Electron 代码）。 |
| **总改造成本** | +10-12 人日 | **所有多源方案中最低**。额外成本集中在两方面：(1) 统一 Agent-UI 通信抽象 ~3-5 人日；(2) 两个参考源的架构协调和边界定义 ~5-7 人日。Web 端架构自建成本已计入 04-实现方案的各模块独立工作量，不视为复合方案额外成本。 |
| **运维复杂度** | 低-中 | Desktop 端：单一 Electron 进程（与方案 1 相同）。Web 端：单一 Node.js 服务（与方案 1 相同）。不引入 Docker（除非 Web 端独立选择）、不引入非 JS 运行时。**仅比方案 1 多一个参考源的文档维护成本**。 |
| **推荐分** | **8/10** | **最佳性价比组合**。两个参考源各自覆盖了用 TS 可理解的最关键领域，边界自然对齐（Agent ↔ Desktop），额外集成成本最低，且 Agent 编排和桌面架构都获得了充分的模式参考。唯一缺口（Web 端架构）是通用 Web 技术，独立设计的风险远低于 Agent 编排和桌面架构。 |

---

### 方案 6：Cline + OpenHands 复合

**定义**：Agent 编排用 Cline 模式参考 + Web/沙箱用 OpenHands 模式参考。桌面架构自行设计。

**核心优势**：Cline 贡献 Agent 编排（TS 100%，最强 Agent 参考），OpenHands 贡献 Web 沙箱架构（最成熟 Web-first 产品）。

**核心缺陷**：
- 缺少桌面架构参考（Goose 的贡献在此方案中缺失）——桌面版是产品战略的核心差异化（05-决策汇总 Phase 2），从零设计桌面架构的隐性风险不可忽视。
- OpenHands 的核心（Agent Hub、沙箱编排）63% Python，理解成本高。而我们只需要其沙箱设计思路——这个子领域的信息密度是否值得引入 Python 语言翻译成本？
- Cline 的 Agent 模式假设 VS Code 扩展上下文（terminal、editor、workspace），OpenHands 的沙箱模式假设 Docker 容器上下文——两种执行环境假设不一致。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 两层对接，但一端跨语言 | Agent 编排层参考 Cline（TS，直接映射）——好。Web/沙箱层参考 OpenHands（Python→TS 翻译）——差。边界在 Agent 工具层与沙箱执行层之间，OpenHands 的 ACI（Agent-Computer Interface）协议需要从 Python 翻译为 DeepAgents 工具定义。 |
| **数据/接口冲突** | 中等偏高 | Cline 的工具调用模式（declare → execute → result）与 OpenHands 的 CodeAct（单 action 类型 + observation 反馈）有根本差异。Cline 是离散工具调用，OpenHands 是统一 action 抽象。需要决策采用哪种范式并统一——架构决策成本高。 |
| **版本/依赖冲突** | 中高 | 理解 Cline 仅需 Node.js；理解 OpenHands 需 Python + Docker。**团队需维护 Python 环境用于参考验证**。虽不影响运行时，但增加开发环境复杂度和人员技能要求。 |
| **总改造成本** | +15-18 人日 | 额外工作集中在：(1) OpenHands 沙箱/ACI 模式的 Python→TS 翻译 ~5-7 人日；(2) Cline 工具范式与 OpenHands CodeAct 范式的统一 ~3-5 人日；(3) 从零设计桌面架构（无 Goose 参考）~7-10 人日。 |
| **运维复杂度** | 中高 | Web 端因 OpenHands 模式参考，Docker 成为核心依赖（非可选）。Desktop 端无需 Docker（但与 Web 端共享的沙箱抽象需要适配两种后端）。**Docker 运维成本 + 桌面端额外适配 = 两端的运维复杂度都被抬高**。 |
| **推荐分** | **6/10** | Cline 的 Agent 参考价值高，但 OpenHands 的 Python 翻译成本 + 桌面架构缺失使得整体性价比不如方案 5。如果产品战略放弃桌面版（只做 Web），此方案得分可提升至 7。 |

---

### 方案 7：Goose + OpenHands 复合

**定义**：桌面用 Goose 模式参考 + Web/沙箱用 OpenHands 模式参考。Agent 编排自行设计。

**核心优势**：覆盖了桌面架构（Goose Electron）和 Web/沙箱架构（OpenHands Docker）两个差异化领域。

**核心缺陷**：
- **Agent 编排完全无 TypeScript 参考**——这是产品的核心引擎。Goose 的 Agent 逻辑是 Rust（不可直接参考），OpenHands 的 Agent 逻辑是 Python（需翻译）。产品最核心的模块从零设计，而外围的桌面和 Web 有参考——这是架构优先级倒置。
- 两个参考源都有非 TS 核心，团队需要同时理解 Rust（Goose 核心）和 Python（OpenHands 核心）才能完整理解两个参考架构。**人员技能要求最高**。
- Goose 的 Electron IPC (MCP/ACP) 与 OpenHands 的 Web API (REST/Event Stream) 是两种完全不同的 UI-后端通信模式，统一抽象层设计难度最高。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 三层全需自建，参考值最低 | Goose 提供桌面 UI 架构参考（TS 层可用），OpenHands 提供 Web 沙箱架构参考（Python 需翻译），Agent 编排层无 TS 参考。三层中唯一有直接 TS 参考的仅是 Goose 的 UI 层——约占总工作量的 15-20%。 |
| **数据/接口冲突** | 高 | MCP/ACP（Goose）vs Event Stream/ACI（OpenHands）vs LangGraph StateGraph（我们的 Agent 核心）——三种完全不同的状态管理和通信范式需要统一。**需要设计一个能同时适配三者的统一抽象层**，这本身就是一项重要的架构设计任务。 |
| **版本/依赖冲突** | 最高 | **所有方案中依赖最复杂**。理解 Goose 需 Rust 工具链，理解 OpenHands 需 Python + Docker。开发环境中 Node.js + Rust + Python 三语言并存。虽不影响最终产品运行时，但严重影响参考验证效率。 |
| **总改造成本** | +18-22 人日 | 额外工作浓缩在两大块：(1) Agent 编排从零设计（最大缺口）~10-12 人日；(2) 三种通信/状态范式的统一抽象层设计 ~8-10 人日。桌面和 Web 侧因有参考，各自节省的工作量不如方案 5 中 Cline 节省的 Agent 编排工作量（因为 Agent 编排是最大模块）。 |
| **运维复杂度** | 高 | **所有方案中最高**。开发阶段需三语言环境（Node + Rust + Python）。Web 部署需 Docker + Node.js。Desktop 部署需 Electron + Node.js。两端运行时栈不同，CI/CD 需分别配置。 |
| **推荐分** | **5/10** | **策略优先级倒置**的典型案例——外围（桌面 UI、Web 沙箱）有参考但核心（Agent 编排）完全自建。如果把产品比作汽车，这是"有车身和轮胎的参考设计，但发动机从零造"。任何注重 Agent 能力的产品都应避免此方案。 |

---

### 方案 8：Cline + Goose + OpenHands 复合（C3 组合方案）

**定义**：05-决策汇总推荐的 C3 组合——Agent 编排用 Cline 模式 + 桌面架构用 Goose 模式 + Web/沙箱用 OpenHands 模式。三个参考源各自覆盖一个架构层。

**核心优势**：**理论覆盖最完整**——每个架构层都有"该领域最佳"的参考源。Cline 给 Agent（TS）、Goose 给桌面（TS UI 层）、OpenHands 给 Web 沙箱（Python 核心）。没有任何架构模块需要完全从零设计。

**核心缺陷**：
- **三个参考源的架构哲学整合成本最高**。Cline 的 VS Code 扩展思维、Goose 的独立 Agent 平台思维、OpenHands 的 Web-first 容器化思维——三种不同的架构世界观需要在同一个系统中和谐共存。这不是代码集成（我们不做代码 fork），但**架构设计的协调成本是真实的**。
- OpenHands 的边际价值存疑——其 Python 核心的翻译成本 vs 从独立来源（Daytona、E2B、04-实现方案的沙箱分析）获取沙箱模式参考，后者的信息获取成本更低。
- 三个参考源 = 三份文档/代码需要跟踪。每个上游的架构变更可能影响我们的参考决策。长期维护负担最大。

| 维度 | 评估 | 详述 |
|------|------|------|
| **集成边界** | 三层对接，每层一个参考源 | Agent 层参考 Cline → DeepAgents。Desktop 层参考 Goose → Electron。Web 层参考 OpenHands → Docker + Next.js。三层之间通过两个接口对接：Agent↔Desktop（通过 LangGraph stream events）、Agent↔Web 沙箱（通过 ExecutionBackend 抽象）。边界数量少（2 个），但每层内部都需要理解不同参考源的"方言"。 |
| **数据/接口冲突** | 中高 | Cline gRPC-like 状态广播 + Goose MCP IPC + OpenHands 事件溯源。三种通信/状态范式需要在各层之间统一。04-实现方案已定义了 `ExecutionBackend` 接口作为沙箱抽象，但 Agent-UI 通信层（跨越 Cline 和 Goose 两种参考模式）仍需额外统一。**约需 500-800 行 TS 适配层代码**。 |
| **版本/依赖冲突** | 中高 | 理解 Cline 需 Node.js；理解 Goose 桌面层需 Node.js + Rust（仅阅读 Rust 代码，不编译）；理解 OpenHands 需 Python + Docker。开发环境需 Node + Python 双语言（Rust 可降至"仅代码阅读"级别）。 |
| **总改造成本** | +18-25 人日 | 额外工作集中在三方面：(1) 三个参考源的架构协调和模式统一 ~8-10 人日（理解差异、设计统一抽象、边界定义）；(2) OpenHands 的 Python 模式翻译 ~5-7 人日；(3) 跨三个参考源的集成测试向量设计 ~5-8 人日。**与方案 5（Cline+Goose）相比，额外增加约 8-13 人日主要是 OpenHands 引入的翻译和协调成本**。 |
| **运维复杂度** | 中高 | 与方案 6 相当。Web 端 Docker 依赖（继承自 OpenHands 模式）。三个参考源上游需要定期跟踪（社区更新、安全公告、架构变更）——**长期维护负担是所有方案中最大的**。 |
| **推荐分** | **6/10** | 覆盖最完整的方案，但"完整"的代价是显著的集成协调成本。OpenHands 引入的 Python 翻译成本占额外工作量的 40-50%，而沙箱领域的模式参考可从独立来源（04-实现方案 §3.2 的 Daytona/E2B/Sandcastle/QuickJS 对比）更高效地获取。**如果团队有 Python 能力且 Docker 是战略选择**，此方案得分可提升至 7。但对纯 TS 团队，方案 5 以更低成本覆盖了最关键的两个领域。 |

---

## 综合评分矩阵

| # | 方案 | 集成边界 | 数据冲突 | 依赖冲突 | 改造成本 | 运维复杂度 | **推荐分** |
|---|------|:---:|:---:|:---:|:---:|:---:|:---:|
| 1 | 单 Cline-primary | 6 | 6 | 9 | 6 | 9 | **7** |
| 2 | 单 Goose-primary | 6 | 5 | 6 | 5 | 7 | **6** |
| 3 | 单 OpenHands-primary | 5 | 5 | 5 | 5 | 5 | **5** |
| 4 | 全自建（红队） | 8 | 8 | 9 | 2 | 7 | **4** |
| 5 | **Cline + Goose 复合** | **8** | **7** | **8** | **8** | **8** | **8** |
| 6 | Cline + OpenHands 复合 | 7 | 6 | 5 | 6 | 5 | **6** |
| 7 | Goose + OpenHands 复合 | 5 | 4 | 4 | 5 | 4 | **5** |
| 8 | 三者复合（C3） | 8 | 5 | 5 | 5 | 5 | **6** |

> 注：集成边界、数据冲突、依赖冲突、改造成本、运维复杂度 列中的数字为 1-10 分制（10=最优），推荐分为综合加权后的 1-10 分制。

---

## 综合排序

| 排名 | 方案 | 得分 | 类型 |
|:---:|------|:---:|------|
| **1** | **Cline + Goose 复合** | **8/10** | 双源复合 |
| 2 | 单 Cline-primary | 7/10 | 单源参考 |
| 3 | Cline + OpenHands 复合 | 6/10 | 双源复合 |
| 3 | 三者复合（C3） | 6/10 | 三源复合 |
| 5 | 单 Goose-primary | 6/10 | 单源参考 |
| 6 | 单 OpenHands-primary | 5/10 | 单源参考 |
| 6 | Goose + OpenHands 复合 | 5/10 | 双源复合 |
| 8 | 全自建（红队） | 4/10 | 无参考 |

> 注：第 3 名出现并列（Cline+OpenHands 与 C3 均得 6 分）。

---

## Top 3 推荐

### 第 1 名：Cline + Goose 复合（8/10）

**一句话理由**：用最低的集成成本覆盖了两个最关键且用 TS 可直接参考的领域——Agent 编排（Cline，100% TS）和桌面架构（Goose，TS/Electron 层）。

**详述**：
- 这是唯一一个**两个参考源都有直接可读的 TypeScript 代码**的复合方案（Cline 100% TS + Goose 的前端/Electron 层 34% TS）。不存在 Python/Rust 核心代码的"翻译鸿沟"。
- 两个领域是产品最需要外部验证的：Agent 编排需要 Cline 5M+ 用户的验证信号，桌面架构需要 Goose 45K stars 的 Electron 模式参考。
- Web 端架构的参考缺口可通过通用 Web 知识（Next.js、API routes）和独立沙箱调研（04-实现方案 §3.2）填补，成本远低于从零设计 Agent 编排或桌面架构。
- 与 C3 方案相比：以 2/3 的复杂度获得了约 90% 的参考价值，OpenHands 的边际贡献不抵其引入的额外成本。

**对 05-决策汇总的反馈**：C3 方案（三者复合）的覆盖面"完整"但集成协调成本被低估。建议将决策调整为 **C2' 方案（Cline Agent + Goose Desktop + 独立沙箱选型）**，即：Agent 编排参考 Cline、桌面架构参考 Goose、Web/沙箱层参考独立来源（04-实现方案的沙箱对比分析）而非 OpenHands。这样保留了 Cline+Goose 的所有优势，同时避免了 OpenHands Python 翻译的不必要成本。

### 第 2 名：单 Cline-primary（7/10）

**一句话理由**：作为唯一的 100% TypeScript 候选项目，Cline 以零语言翻译成本提供了最成熟的 Agent 编排模式和最丰富的 MCP 生态参考。

**详述**：
- 如果产品策略调整为"Agent 能力优先、GUI 简化为轻量 Web 壳"，这是最优方案。Cline 的 Task Executor、Plan/Act、Checkpoint 模式直接解决最难的部分。
- 架构缺口（桌面架构、Diff 审阅 UI）需要通过其他来源（Continue.dev 的 Diff 参考、Goose 的桌面架构参考）弥补——但这些不是"全自建"，而是从独立模块获得参考，不引入 OpenHands 级的复杂度。
- 单一参考源 = 最低的架构协调成本。不存在"如何统一 A 项目的 X 模式和 B 项目的 Y 模式"这类复合方案特有的问题。

### 第 3 名（并列）：三者复合 C3（6/10）和 Cline + OpenHands 复合（6/10）

**C3 三者复合**：理论覆盖最完整，但三个参考源的协调成本最高。如果团队具备 Python 能力（可高效阅读 OpenHands 代码）且 Docker 已被选定为沙箱方案，此方案是可行的。对纯 TS 团队，方案 5 是更务实的选择。

**Cline + OpenHands 复合**：如果产品战略调整为"Web-only"（放弃或大幅延后桌面版），此方案得分可提升至 7/10——因为桌面架构缺口不再重要。在 Web 端场景下，Cline（Agent）+ OpenHands（沙箱）是合理的分工。但当前产品战略包含桌面版，缺少桌面架构参考是主要扣分项。

---

## 关键发现

1. **"参考项目语言不匹配"是影响排名的最大单一变量**。单 Cline-primary (100% TS) 和 Cline+Goose 复合（CLine 100% TS + Goose 前端层 TS）之所以位列前二，核心原因是避开了 Python/Rust 核心代码的翻译成本。这不是"TS 偏好"，而是可验证的工程事实：理解同语言代码的架构模式比跨语言翻译高效得多，且误读风险低得多。

2. **复合方案不是越多越好**。三者复合（C3）比双者复合（Cline+Goose）增加了 OpenHands 作为参考源，但额外获得了约 8-13 人日的协调成本和更高的长期维护负担。边际价值递减效应明显——第三个参考源（OpenHands）贡献的信息密度远低于前两个。

3. **Agent 编排参考的价值权重最高**。方案 7（Goose+OpenHands）覆盖了桌面和 Web，但因缺失 Agent 编排参考而排名末位（除全自建外）。反之，方案 1（Cline-only）只有 Agent 参考却在单参考方案中排名第一。这验证了"Agent 编排是产品核心引擎"的假设——核心引擎有参考 > 外围有参考。

4. **全自建方案没有足够的数据支持**。红队方案的"完全架构自由"被"失去 12 个成熟产品的工程验证信号"所抵消。在存在高质量 TS 参考源（Cline 59K stars 验证）的情况下，从零设计 Agent 编排是"为了控制而控制"——不符合工程理性。

---

## 数据来源与依据

- 03-开源项目.md §3B：各候选项目的架构、语言组成、可复用性评估
- 03-开源项目.md §3C：生态拼图、推荐组合（C3 组合方案）
- 04-实现方案.md §1-6：各模块技术方案与工作量估算
- 04-实现方案.md §3.2：沙箱方案独立对比（Daytona、E2B、Sandcastle、QuickJS）
- 05-决策汇总.md §3：开源复用决策与参考项目优先级
- 00-任务分配.md：3 种候选策略的定义与红队定位
