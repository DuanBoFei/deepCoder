<!--
SYNC IMPACT REPORT
Version Change: 0.0.0 → 1.0.0
Modified Principles: N/A (initial creation from template)
Added Sections:
  - I. Technology Stack Mandate
  - II. Code Standards
  - III. Project Positioning
  - IV. Development Discipline
  - Governance (amendment procedure, versioning policy, compliance review)
Removed Sections: N/A
Templates Requiring Updates:
  - .specify/templates/plan-template.md: ✅ no changes needed (Constitution Check is dynamically generated)
  - .specify/templates/spec-template.md: ✅ no changes needed
  - .specify/templates/tasks-template.md: ✅ updated — tests are now mandatory per Principle IV
Follow-up TODOs:
  - TODO(RATIFICATION_DATE): 原始通过日期未知，需项目创始人确认
-->

# Claude Code Web Constitution

## Core Principles

### I. Technology Stack Mandate

TypeScript 全栈，前后端同构。前端栈锁定 React 18 + Vite + Zustand + Tailwind；后端栈锁定 Fastify + Claude Agent SDK + better-sqlite3；编辑器组件锁定 CodeMirror 6；构建系统锁定 pnpm workspace monorepo。

**Rationale**: 技术栈统一消除选择疲劳，降低认知负担。锁定版本和工具链确保可重现构建和一致的开发体验。任何引入新框架或替换核心依赖的提议都必须通过宪法修订程序。

### II. Code Standards

前后端共享类型定义必须放置在 `packages/shared`，确保单一事实来源。API Key 绝不暴露给前端代码，后端必须通过环境变量或安全存储管理密钥。所有文件系统操作必须限制在项目根目录内，禁止越界访问。Bash 命令执行必须走 hooks 权限检查机制。

**Rationale**: 共享类型保证前后端契约一致性，消除序列化/反序列化错误。API Key 隔离是安全底线，防止密钥泄露。文件系统沙箱和命令权限检查防止本地环境被意外破坏或恶意利用。

### III. Project Positioning

本地工具，不做云端部署。分发方式限定为 npx + 单个 npm 包。License 必须为 MIT。

**Rationale**: 本地优先保护用户数据隐私，无需后端基础设施，降低运维复杂度。npx 分发提供零安装体验，降低用户准入门槛。MIT License 最大化开源社区参与度和代码复用自由度。

### IV. Development Discipline

每个功能必须先写 spec 再实现，spec 作为开发的必要前置条件，禁止无 spec 编码。新组件必须先在 Storybook 中验证视觉表现后才能合入主干。所有 PR 必须有测试覆盖，测试失败禁止合并。

**Rationale**: Spec 先行确保需求清晰，减少返工和范围蔓延。Storybook 验证防止视觉回归，保证 UI 一致性。测试覆盖是代码质量的强制门槛，没有测试的代码不可维护。

## Governance

本宪法 supersede 所有其他项目实践和规范。任何修订必须：

1. 提供完整的修订文档，说明变更内容、理由和影响范围
2. 获得项目维护者审批
3. 包含迁移计划（如影响现有代码或开发流程）

版本策略遵循 Semantic Versioning：
- **MAJOR**: 向后不兼容的原则移除或重新定义
- **MINOR**: 新增原则或章节，或实质性扩展现有指导
- **PATCH**: 澄清说明、措辞优化、非语义性修正

合规审查：所有 PR 和代码审查必须验证是否符合本宪法原则。复杂度增加必须有明确理由，禁止为假设性未来需求引入抽象。

**Version**: 1.0.0 | **Ratified**: TODO(RATIFICATION_DATE) | **Last Amended**: 2026-04-18
