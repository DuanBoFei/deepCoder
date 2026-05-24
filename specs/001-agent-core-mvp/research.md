# Research & Technical Decisions: DeepCoder Agent Core MVP

**Phase 0 Output** | **Date**: 2026-05-24

## 决策 1: DeepAgents TS HITL 集成方案

**Decision**: 使用 `interruptOn` API + 自建 `SafeInterruptMiddleware` 双保险

**Rationale**: DeepAgents TS v1.8.5+ 提供 `interruptOn` 钩子用于在工具调用前暂停 Agent 执行等待审批。已知存在 bug #131（特定条件下 `interruptOn` 不触发）。双保险策略：优先使用 `interruptOn`，同时通过自建 `approval-middleware` 在 `before_model` 钩子中做二次拦截，确保文件写入 100% 经过审批。

**Alternatives considered**:
- 纯 `interruptOn`：风险高，已知 bug 可能导致审批被跳过
- 纯自建 `before_model` 拦截：可行但失去 DeepAgents 内置的 resume/checkpoint 能力
- LangGraph.js 原生 `interrupt()`：需绕过 DeepAgents 直接操作底层，失去 Middleware 链便利性

## 决策 2: ripgrep 集成方式

**Decision**: Node.js `child_process.spawn('rg', [...])` 直接调用系统 ripgrep

**Rationale**: 
- ripgrep 提供 `--json` 输出格式，便于 TypeScript 解析
- 使用 `--path-separator /` 确保跨平台路径一致
- 预检 `rg --version` 确保 ripgrep 已安装，否则引导用户安装
- 不引入 JS 封装库（如 `ripgrep-js`），减少依赖层数

**Alternatives considered**:
- 纯 JS grep 实现：性能 25-33x 慢于 ripgrep，不满足 SC-003（0.5s 内搜索 95 万行）
- `@anthropic/ripgrep` 等封装：增加依赖，rinp 本身已是成熟 CLI，直接 spawn 更可控
- tree-sitter 语义搜索：推迟 v1.1，MVP 仅用 ripgrep 文本搜索

## 决策 3: SSR 策略 — 流式 Agent 响应在 Next.js 中的实现

**Decision**: Next.js API Route + SSE (Server-Sent Events)，前端使用 `EventSource` 或 `fetch` + ReadableStream

**Rationale**:
- Next.js API Route 在 Node.js runtime 中执行，可直接访问文件系统和子进程
- SSE 是单向流（Server → Client），适合 Agent 文本输出场景
- `fetch` + ReadableStream 比原生 `EventSource` 更灵活（支持 POST 请求体、自定义 headers）

**Alternatives considered**:
- WebSocket：增加运维复杂度，Agent 文本流不需要双向通信
- Next.js Server Actions：不适合长时间运行的 Agent 循环（可能超时）
- Edge Runtime：不支持 `child_process`，无法调用 ripgrep

## 决策 4: Monaco Editor Diff 集成

**Decision**: `@monaco-editor/react` + Monaco DiffEditor 组件，左右对比视图

**Rationale**:
- Monaco Editor 是 VSCode 同款引擎，Diff 渲染成熟稳定
- `@monaco-editor/react` 提供 React 集成，懒加载减小首屏体积
- 配合 `jsdiff` 生成 unified diff 数据，Monaco 负责渲染

**Alternatives considered**:
- CodeMirror 6 Merge：Diff 功能相对 Monaco 不够成熟
- 纯 HTML/CSS 实现：无法处理 10 万行的大文件虚拟滚动（SC-004 不满足）
- `react-diff-viewer`：功能有限，不支持大文件优化

**潜在问题**:
- Monaco Editor 首次加载 ~5MB（gzipped ~1.5MB），需配置 chunk 分割和 lazy loading
- Windows 下路径可能需额外处理（Monaco 默认使用 `/` 分隔符）

## 决策 5: 前端状态管理

**Decision**: React Context + useReducer（不引入外部状态库）

**Rationale**:
- MVP 状态结构简单（单一 Agent 会话 + Diff 列表 + 文件树）
- useReducer 足以管理状态机（idle → planning → plan-review → acting → diff-review）
- Agent 流式状态通过 SSE + `useStream` hook 管理

**Alternatives considered**:
- Zustand：更轻量，但 MVP 状态复杂度不需要外部库
- Redux Toolkit：过度设计
- Jotai/Recoil：原子化状态管理，对简单状态机不必要

## 决策 6: 测试策略

**Decision**: Vitest（单元+集成）+ Playwright（E2E），TDD 优先

**Rationale**:
- Vitest 与 TypeScript/ESM 零配置兼容，速度比 Jest 快
- Playwright 支持 Chromium/Firefox/WebKit，覆盖 MVP 目标浏览器
- TDD 顺序：先写测试 → 再写实现（严格遵循 speckit 规范）

**测试边界**:
- Agent 核心循环：Mock DeepSeek API 响应，验证状态机转换和 Middleware 行为
- HITL 审批门控：验证 Plan 模式拦截写入、路径边界检查、审批状态流转
- Diff 计算：验证 jsdiff 输出格式正确性
- E2E：完整任务流程（模拟 API 响应）

## 决策 7: API Key 管理

**Decision**: `.env` 文件存储 `DEEPSEEK_API_KEY`，`server/env-loader.ts` 在服务端启动时加载并校验

**Rationale**:
- `.env` 由 `.gitignore` 自动排除
- 仅服务端代码可访问 `process.env.DEEPSEEK_API_KEY`
- API 路由 `/api/config` 提供 Key 验证状态（仅返回 `{ configured: true/false }`，不返回 Key 内容）
- 前端无法直接读取 `.env`（Next.js 约定：`NEXT_PUBLIC_` 前缀才暴露客户端）

## Decision 8: Agent 步数上限与上下文摘要策略

**Decision**: 步数上限 = 25 步（FR-007），Token 消耗达到 90%（180K/200K）时触发自动摘要

**Rationale**: 来自架构基线中的 Known Risks 和 FR-007。`context-middleware.ts` 在 `before_model` 钩子中检查步数 ± Token 计数，触发时调用 DeepAgents 内置的摘要能力压缩历史上下文。

**Implementation**: 步数通过 `guard-middleware` 在每次工具调用后计数 +1；Token 通过 DeepAgents `getTokenCount()` 或 LLM 返回的 `usage` 字段累计。
