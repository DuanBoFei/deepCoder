# Feature Specification: DeepCoder Agent Core MVP

**Feature Branch**: `001-agent-core-mvp`
**Created**: 2026-05-24
**Status**: Draft
**Input**: User description: "DeepCoder MVP — AI 编码代理，用自然语言驱动完整编码任务，通过 HITL 审批保证安全性。运行环境：Windows 11, Node.js ≥ 20，Web-first (Next.js + React)。Agent 编排：DeepAgents TS Middleware 链，Plan/Act 双模。数据持久化：本地文件系统，v1.0 无数据库。约束：MVP 流程，仅做要求的链路；严格遵循 TDD 规范。"

## Clarifications

### Session 2026-05-24

- Q: MVP 范围边界——是仅 P1 的 4 个 User Story，还是全部 P1+P2 的 6 个？ → A: 仅 P1（4 个 Story）：Agent 主循环 + 代码搜索 + Plan/Act + Diff 审阅。P2（沙箱执行、Shell 命令执行）推迟到 v1.0 后续迭代。
- Q: 会话持久化策略——是否需要最基本的会话恢复能力？ → A: 关闭即丢失，不做任何持久化。页面关闭/刷新后所有状态清空。
- Q: Act 模式中途干预——Agent 执行过程中用户是否可以暂停或取消？ → A: 可暂停+恢复。提供暂停/继续控制，暂停后当前工具调用完成后停止，用户可检查中间状态后决定继续或取消。已写入磁盘的文件不回滚。
- Q: API 异常恢复策略——API 调用失败恢复后 Agent 如何继续？ → A: 从上次审批点恢复。保留已审批的 Plan 和已 Accept 的文件变更状态，Agent 从下一个未完成步骤继续执行。
- Q: API Key 存储位置——用户的 DeepSeek API Key 存储在什么位置？ → A: 项目根目录 `.env` 文件（`DEEPSEEK_API_KEY=sk-xxx`），`.gitignore` 自动排除。

## User Scenarios & Testing *(mandatory)*

### User Story 1 — 自然语言驱动编码任务 (Priority: P1)

用户在工作目录中启动 DeepCoder，在对话面板中用自然语言描述一个编码任务（如"给 /api/users 路由加上分页"）。Agent 自动搜索代码库以理解上下文，生成结构化修改计划，经用户审批后执行文件修改，最终将变更以可视化 Diff 形式展示供用户逐文件审阅。

**Why this priority**: 这是产品的核心价值链路——从自然语言输入到可审批的代码变更。没有这条链路，产品没有存在的意义。所有其他功能（搜索、Diff、审批）都是这条链路的组成部分。

**Independent Test**: 在包含 Express 基础路由的测试项目中启动 DeepCoder，输入"给 /api/users 路由加上分页，参数是 page 和 limit"，验证 Agent 能完成搜索→计划→执行→Diff 展示的完整闭环，且用户可逐文件 Accept/Reject。

**Acceptance Scenarios**:

1. **Given** 用户在一个包含 Express 路由文件的项目中，**When** 用户输入自然语言任务"给 /api/users 加上分页"，**Then** Agent 在 10 秒内输出结构化计划（包含修改文件列表和步骤说明），并暂停等待用户审批。
2. **Given** Agent 已完成计划生成，**When** 用户点击"批准计划"，**Then** Agent 进入执行模式，按计划逐步修改代码，每次文件修改后展示 Diff 等待用户确认。
3. **Given** Agent 完成所有文件修改，**When** 用户在 Diff 面板中逐文件点击 Accept 或 Reject，**Then** Accepted 的文件变更写入磁盘，Rejected 的文件保持原样不变。
4. **Given** 用户对生成的计划不满意，**When** 用户点击"重新生成"，**Then** Agent 丢弃当前计划，重新分析代码库并生成新计划，期间不执行任何写入操作。
5. **Given** Agent 生成的计划有遗漏，**When** 用户手动编辑计划文本并确认，**Then** Agent 按用户修改后的计划执行后续步骤。
6. **Given** Agent 正在 Act 模式执行中，**When** 用户点击"暂停"，**Then** Agent 完成当前工具调用后停止，用户可检查中间状态，之后可选择继续执行或取消任务。
7. **Given** Agent 处于暂停状态，**When** 用户点击"取消任务"，**Then** 已通过审批写入磁盘的文件保留，未审批的文件变更丢弃，Agent 返回对话等待新指令。
8. **Given** API 调用失败（重试后仍失败），**When** 用户点击"重试"，**Then** Agent 从上次审批点（已批准的 Plan + 已 Accept 的文件变更）恢复，从下一个未完成步骤继续执行，不需要重新分析代码库。

---

### User Story 2 — 代码搜索与上下文理解 (Priority: P1)

Agent 在执行任务前需要快速搜索和理解代码库。当 Agent 需要查找某个标识符、函数定义或文件时，系统提供高速代码搜索能力，返回匹配结果的位置和内容。

**Why this priority**: 代码搜索是 Agent 理解项目上下文的前提。如果 Agent 找不到相关代码，就无法生成有意义的计划。这是 Plan 模式的基础能力，缺了就无法工作。

**Independent Test**: 在一个包含 1000+ TypeScript 文件的项目中，搜索特定标识符（如 `getUserById`），验证系统在 0.5 秒内返回所有匹配结果（包含文件路径、行号、匹配内容）。

**Acceptance Scenarios**:

1. **Given** 项目中有多个文件引用了 `getUserById`，**When** Agent 发起搜索 `getUserById`，**Then** 系统返回所有匹配结果，每项包含文件路径、行号、匹配行内容。
2. **Given** 项目有大量文件，**When** Agent 搜索一个不存在的标识符，**Then** 系统返回空结果并明确提示"未找到匹配项"。
3. **Given** Agent 需要限制搜索范围，**When** Agent 指定文件 glob 过滤（如 `*.ts`），**Then** 仅返回匹配该 glob 的文件中的结果。
4. **Given** 搜索结果超过 500 条，**When** 系统检测到结果数超过阈值，**Then** 返回前 500 条结果并提示"结果已截断，建议缩小搜索范围"。

---

### User Story 3 — Plan/Act 模式分离与审批门控 (Priority: P1)

Agent 在执行任务时严格分为两个阶段：Plan 模式（只读）和 Act 模式（读写）。Plan 模式下 Agent 只能使用搜索和阅读工具，不能修改任何文件或执行命令。只有当用户明确批准计划后，Agent 才能切换到 Act 模式执行修改。

**Why this priority**: 这是 HITL 安全模型的核心机制。Plan/Act 分离确保 Agent 在得到人类许可前不能进行任何破坏性操作，这是产品"可控的 AI 编码"定位的基石。

**Independent Test**: 让 Agent 进入 Plan 模式后尝试调用 write_file 或 execute_command，验证系统拒绝该调用并提示"Plan 模式下不可执行写入操作"。

**Acceptance Scenarios**:

1. **Given** Agent 处于 Plan 模式，**When** Agent 尝试调用文件写入工具，**Then** 调用被系统拦截，Agent 收到"Plan 模式下不可执行写入操作"的提示。
2. **Given** Agent 处于 Plan 模式，**When** Agent 尝试调用命令执行工具，**Then** 调用被系统拦截，Agent 收到相应提示。
3. **Given** 用户批准计划后 Agent 进入 Act 模式，**When** Agent 调用文件写入工具，**Then** 系统展示 Diff 并要求用户审批后才执行写入。
4. **Given** 用户拒绝计划，**When** Agent 收到拒绝信号，**Then** Agent 立即停止所有操作，不执行任何写入，返回对话等待新指令。
5. **Given** 用户 5 分钟内未对计划做出响应，**When** 超时发生，**Then** 系统保留计划但不自动执行，等待用户返回后继续。

---

### User Story 4 — 图形化 Diff 逐文件审阅 (Priority: P1)

Agent 完成文件修改后，用户需要在可视化对比视图中审阅每个文件的变更。左侧显示修改前的内容，右侧显示修改后的内容，红色标记删除行、绿色标记新增行。用户可逐文件做出 Accept 或 Reject 的决策。

**Why this priority**: Diff 审阅是用户建立对 Agent 信任的基础。如果没有清晰的可视化变更展示，用户无法高效判断 Agent 的修改是否正确，审批机制就形同虚设。

**Independent Test**: Agent 修改 3 个文件后，验证 Diff 面板正确展示每个文件的左右对比视图，且 Accept 2 个文件 + Reject 1 个文件后，磁盘状态与决策一致。

**Acceptance Scenarios**:

1. **Given** Agent 修改了 3 个文件，**When** Diff 面板打开，**Then** 文件列表侧栏显示 3 个变更文件（含文件名和变更行数统计），用户可切换查看不同文件的 Diff。
2. **Given** 用户查看某文件的 Diff，**When** 用户点击 Accept，**Then** 该文件变更写入磁盘，文件从待审阅列表中移除。
3. **Given** 用户查看某文件的 Diff，**When** 用户点击 Reject，**Then** 该文件变更被丢弃，文件保持修改前状态。
4. **Given** 需要修改的文件的原始内容为 10 万行，**When** Diff 视图渲染，**Then** 在 2 秒内完成渲染并正确展示所有变更区域。
5. **Given** Agent 尝试写入工作区外的路径（如系统目录），**When** 系统检测到路径越界，**Then** 直接拒绝写入，不展示 Diff 审批 UI，并提示用户"目标路径不在工作区内"。

---

### User Story 5 — JS/TS 代码沙箱安全执行 (Priority: P2) — **DEFERRED to v1.0 post-MVP**

Agent 在完成任务过程中可能需要执行生成的 JS/TS 代码来验证逻辑。系统在隔离沙箱中执行这些代码——沙箱无文件系统访问、无网络访问、无宿主 API，且有严格超时限制。

**Why this priority**: 沙箱为 Agent 提供了"试跑代码"的能力，但用户的安全是最高优先级的。P2 优先级意味着核心链路（P1）完成后才实现，但它是安全执行代码的唯一通道。

**Independent Test**: 让 Agent 生成一段 JS 代码（包含 `console.log` 和文件系统访问尝试），验证沙箱正确输出 `console.log` 内容，且文件系统访问被阻止。

**Acceptance Scenarios**:

1. **Given** Agent 生成一段有效 JS 代码，**When** 代码在沙箱中执行，**Then** 返回 stdout 输出、执行耗时、退出码（0=成功）。
2. **Given** Agent 生成的代码包含文件系统访问（如 `fs.readFileSync`），**When** 在沙箱中执行，**Then** 该访问被拒绝，返回错误信息表明文件系统 API 不可用。
3. **Given** Agent 生成的代码包含网络请求（如 `fetch`），**When** 在沙箱中执行，**Then** 网络访问被阻止。
4. **Given** Agent 生成的代码包含死循环，**When** 执行时间超过 30 秒，**Then** 沙箱强制终止执行并返回"执行超时（30s）"。
5. **Given** Agent 提交超过 100KB 的代码片段，**When** 系统检测到代码大小超标，**Then** 拒绝执行并提示"代码大小超过限制（100KB）"。

---

### User Story 6 — Shell 命令安全执行 (Priority: P2) — **DEFERRED to v1.0 post-MVP**

Agent 需要执行 Shell 命令来完成依赖安装、代码格式化、Git 操作等任务。系统提供安全的命令执行通道——高危命令自动拒绝，中等风险命令需用户审批，安全只读命令自动放行。

**Why this priority**: Shell 命令执行是 Agent 完成实际开发任务（如 npm install, git status, 运行测试）的必要能力，但安全风险最高。P2 意味着核心编码循环（P1）应优先工作，命令执行在其后完善。

**Independent Test**: 让 Agent 执行 `git status`（安全命令）和 `rm -rf /`（高危命令），验证前者自动放行并返回结果，后者被系统直接拒绝。

**Acceptance Scenarios**:

1. **Given** Agent 执行安全只读命令（如 `git status`, `ls`, `cat 文件`），**When** 系统检查命令，**Then** 自动放行执行并返回 stdout/stderr。
2. **Given** Agent 执行高危命令（如 `rm -rf /`, `git push --force`），**When** 系统在黑名单中匹配到该命令，**Then** 直接拒绝执行并提示"该命令已被安全策略阻止"。
3. **Given** Agent 执行不在黑名单但需要审批的命令（如 `npm install`），**When** 系统评估风险等级，**Then** 暂停并展示完整命令等待用户审批。
4. **Given** 命令执行超过 120 秒，**When** 超时发生，**Then** 系统强制终止进程并返回"命令执行超时（120s）"。
5. **Given** Agent 指定命令的工作目录在项目根目录之外，**When** 系统检查路径边界，**Then** 拒绝执行。

---

### Edge Cases

- 用户中途关闭浏览器或断开连接时，正在执行的任务状态丢失（v1.0 不做会话持久化）。
- API Key 未配置或已过期时，Agent 无法启动，展示明确配置引导。
- `.env` 文件不存在或 `DEEPSEEK_API_KEY` 为空时，界面展示配置指引（告知用户需在项目根目录创建 `.env` 文件并填写 Key）。
- DeepSeek API 返回认证错误（401/403）时，提示用户检查 API Key 是否有效。
- DeepSeek API 返回格式异常（非有效 JSON/tool_call）时，Agent 重试 1 次，仍失败则暂停并提示用户。用户可选择重试——Agent 从上次审批点（已批准的 Plan + 已 Accept 的文件）恢复执行，不重新开始。
- Agent 执行步骤超过 25 步仍未完成任务时，触发上下文摘要，压缩历史后继续。
- Token 消耗达到上限（200K 的 90%）时，触发自动摘要并警告用户。
- 同一文件被 Agent 多次修改时，每次修改单独展示 Diff，不做合并。
- 二进制文件变更时，不展示 Diff 内容，仅提示"二进制文件已修改，大小从 X 变为 Y"。
- 用户输入为空或仅包含空白字符时，不发送请求，提示"请输入任务描述"。
- `.env`、`.secret` 等敏感文件被修改时，额外展示警告提示。
- `.gitignore` 中排除的文件在代码搜索中自动跳过。

## Requirements *(mandatory)*

### Functional Requirements

**Agent 主循环**

- **FR-001**: 系统 MUST 接受用户自然语言输入作为编码任务，输入长度限制 1-2000 字符。
- **FR-002**: 系统 MUST 在 Plan 模式下仅提供只读工具集（代码搜索、文件读取、glob 匹配），禁止文件写入和命令执行。
- **FR-003**: 系统 MUST 在用户批准计划后切换到 Act 模式，提供完整工具集（含文件写入、编辑）。命令执行和沙箱执行属于 deferred 功能，MVP 不包含。
- **FR-004**: 系统 MUST 在生成计划后暂停 Agent 执行，向用户展示结构化计划（Markdown 格式，含修改文件列表和步骤说明）。
- **FR-005**: 系统 MUST 提供"批准计划"、"修改计划"、"重新生成"三个审批选项。
- **FR-006**: 系统 MUST 支持用户编辑计划文本后按修改版执行。
- **FR-007**: Agent 执行步骤达到 25 步时，系统 MUST 触发上下文摘要中间件。
- **FR-008**: 系统 MUST 在 Act 模式执行过程中提供"暂停"和"取消"按钮。暂停后当前工具调用完成后停止，用户可检查中间状态后选择继续执行或取消任务。
- **FR-009**: 取消任务后已写入磁盘的文件不回滚，未审批的文件不写入。
- **FR-010**: API 调用失败重试仍失败后，系统 MUST 保留已审批的 Plan 和已 Accept 的文件变更状态。用户重试时，Agent 从上次审批点恢复执行，不重新分析代码库。

**代码搜索**

- **FR-011**: 系统 MUST 支持基于正则表达式的代码搜索，返回文件路径、行号、匹配行内容。
- **FR-012**: 系统 MUST 支持按文件 glob 模式过滤搜索结果。
- **FR-013**: 搜索结果超过 500 条时，系统 MUST 截断并提示用户缩小范围。
- **FR-014**: 系统 MUST 自动跳过二进制文件和超过 1MB 的大文件。
- **FR-015**: 系统 MUST 自动遵循 `.gitignore` 规则排除相应路径。

**Diff 审阅与文件写入审批**

- **FR-016**: 系统 MUST 在文件写入前展示左右对比 Diff 视图（红色删除、绿色新增）。
- **FR-017**: 系统 MUST 对每次文件写入操作展示审批 UI，未经用户确认不得写入磁盘。
- **FR-018**: 系统 MUST 提供逐文件的 Accept/Reject 操作，Accept 写入磁盘，Reject 丢弃变更。
- **FR-019**: 系统 MUST 在检测到目标路径不在工作区边界内时直接拒绝写入，不展示审批 UI。
- **FR-020**: 系统 MUST 对系统目录路径（如 `/etc`, `C:\Windows`）的写入请求直接拒绝。
- **FR-021**: 单次任务修改超过 10 个文件时，系统 MUST 提供"全部批准"快捷操作，但仍允许用户逐文件审查。

**对话面板**

- **FR-022**: 系统 MUST 以流式方式展示 Agent 响应，在首个 Token 到达时立即开始渲染。
- **FR-023**: 系统 MUST 在 Agent 调用工具时展示工具名称和状态（如"正在搜索..."）。
- **FR-024**: Agent 最终回复 MUST 渲染为 Markdown 格式。
- **FR-025**: 消息列表超过 500 条时，前端 MUST 启用虚拟滚动。

**安全底线**

- **FR-026**: 文件写入操作 MUST 100% 经过用户审批，不存在任何绕过机制。
- **FR-027**: Plan 模式下 MUST 100% 阻止文件写入操作。
- **FR-028**: API Key MUST 仅存储在项目根目录 `.env` 文件中（key: `DEEPSEEK_API_KEY`），由 `.gitignore` 自动排除，不经过任何中间服务器。
- **FR-029**: Agent 所有文件操作 MUST 约束在项目根目录边界内。

### Deferred Requirements (v1.0 post-MVP)

以下需求在 MVP 核心闭环（P1）稳定后实现，不阻塞 v1.0 上线：

**沙箱执行**

- **FR-D01**: 系统 MUST 在隔离沙箱中执行 Agent 生成的 JS/TS 代码，沙箱无文件系统、无网络、无 Node.js API。
- **FR-D02**: 沙箱 MUST 强制执行 30 秒超时（默认），最大可配置 60 秒。
- **FR-D03**: 系统 MUST 拒绝执行超过 100KB 的代码片段。
- **FR-D04**: stdout 输出超过 10MB 时，系统 MUST 截断返回。

**Shell 命令执行**

- **FR-D05**: 系统 MUST 维护高危命令黑名单，匹配到的命令直接拒绝执行。
- **FR-D06**: 安全只读命令（如 `ls`, `cat`, `git status`, `git diff`）MUST 自动放行。
- **FR-D07**: 不在黑名单也不在安全列表的命令 MUST 展示完整命令等待用户审批。
- **FR-D08**: 命令执行 MUST 有 120 秒超时，超时后强制终止。
- **FR-D09**: 命令工作目录不在项目根目录内时，系统 MUST 拒绝执行。

### Key Entities

- **Task（任务）**: 用户发起的一次自然语言编码请求。包含原始输入文本、时间戳、当前状态（planning/awaiting_approval/executing/completed/failed）。
- **Plan（计划）**: Agent 在 Plan 模式下生成的结构化执行方案。包含修改文件列表、步骤序列、每个步骤的预估操作。可被用户修改。
- **Change（变更）**: Agent 对一个文件的具体修改。包含文件路径、原始内容、修改后内容、Diff 数据、审批状态（pending/accepted/rejected）。
- **ToolCall（工具调用）**: Agent 对某个工具的一次调用记录。包含工具名、参数、结果、耗时、状态（success/failed/blocked）。
- **Approval（审批）**: 用户对某个操作的审批决策。关联到 Plan 或 Change，包含决策类型（approved/rejected/modified）、时间戳、可选备注。

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: 用户从输入自然语言任务到看到 Agent 输出计划的首个 Token，等待时间不超过 3 秒（p95，API 正常时）。
- **SC-002**: Agent 在包含 1000+ TypeScript 文件的项目中完成一次完整任务（搜索→计划→执行→Diff 审阅）的总流程不超过 3 分钟（不含用户思考时间）。
- **SC-003**: 代码搜索在 95 万行代码库中返回单标识符搜索结果的时间不超过 0.5 秒。
- **SC-004**: 10 万行文件的 Diff 视图在 2 秒内完成渲染并可交互。
- **SC-005**: Agent 任务完成率不低于 70%——即 10 个任务中至少有 7 个产出可用的代码修改，无需用户手动重写超过 30% 的内容。
- **SC-006**: Agent 跑飞率低于 10%——即 10 个任务中至多 1 个需要用户手动中断。
- **SC-007**: 文件写入审批覆盖率达到 100%——所有文件写入操作均经过用户审批，无一自动执行。
- **SC-008**: 从启动应用到发送第一个任务的时间不超过 5 分钟（含 API Key 配置）。
- **SC-009**: 用户每周有至少 3 天选择使用 DeepCoder 完成编码任务（北极星指标，手动跟踪）。

## Assumptions

- 用户具备基本的命令行和代码版本控制知识，能独立配置 API Key。
- 用户的工作目录是标准的项目目录结构，包含可被 ripgrep 搜索的文本源代码文件。
- DeepSeek API（V4 Pro）在 MVP 开发期间保持可用且 tool calling 质量达到可接受水平。
- v1.0 不做服务端数据存储——会话状态仅在浏览器本地保留，关闭页面后丢失。
- v1.0 为单项目模式——Agent 一次只能在一个项目目录中工作，不支持多工作区切换。
- v1.0 Diff 审批粒度为逐文件——不支持逐块（hunk-level）接受/拒绝，后者推迟到 v1.1。
- Electron 桌面壳推迟到 v1.1——MVP 为 Web 界面形态，通过终端启动开发服务器后浏览器访问。
- JS/TS 沙箱执行和 Shell 命令执行推迟到 v1.0 post-MVP——MVP 仅包含核心 Agent 闭环（搜索→Plan→Act→Diff→审批），不包含代码执行和命令执行能力。
- 多语言沙箱（Python/Rust 等）推迟到 v1.1。
- 语义索引（Chroma/向量数据库）推迟到 v1.1——v1.0 仅使用 ripgrep 文本搜索。
- 用户使用现代浏览器（Chrome/Firefox/Edge 最新两个大版本），不需要兼容 IE 或旧版 Safari。
- 模型降级（DeepSeek V4 Pro 不可用时自动切换到 Flash）暂不实现，不可用时明确告知用户。
