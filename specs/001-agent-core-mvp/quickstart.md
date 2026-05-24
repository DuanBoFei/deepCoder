# Quickstart: DeepCoder Agent Core MVP

**For developers cloning and running this project for the first time.**

## Prerequisites

- Node.js ≥ 20（`node --version`）
- Windows 11（主要开发平台）或 macOS/Linux
- ripgrep（`winget install BurntSushi.ripgrep.MSVC` 或 `brew install ripgrep`）
- DeepSeek API Key（从 [platform.deepseek.com](https://platform.deepseek.com) 获取）

## Setup

```bash
# 1. Clone the repository
git clone <repo-url> deepCoder
cd deepCoder

# 2. Configure API Key
echo "DEEPSEEK_API_KEY=sk-your-key-here" > .env

# 3. Install dependencies
npm install

# 4. Run type check
npm run typecheck

# 5. Run all tests (TDD baseline)
npm run test

# 6. Start development server
npm run dev
# → Open http://localhost:3000
```

## Verify Installation

```bash
# Verify ripgrep is available
rg --version          # Should print ripgrep 14.x+

# Verify DeepSeek API Key works (via health check)
curl http://localhost:3000/api/config
# → { "configured": true, "model": "deepseek-v4-pro" }

# Run the hello-world E2E test
npm run test:e2e -- task-flow
```

## First Task

1. Open `http://localhost:3000` in Chrome/Firefox/Edge
2. Ensure "就绪" status dot is green
3. In the chat input, type a simple task:
   ```
   在 src 目录下创建一个 hello.ts 文件，导出一个 hello() 函数返回 "Hello, DeepCoder!"
   ```
4. Agent enters Plan mode → searches codebase → generates a structured plan
5. Review the plan → click "批准计划"
6. Agent enters Act mode → generates the file → presents Diff view
7. Review the diff → click "Accept" to write to disk

## Project Structure for New Contributors

```
src/
├── agent/     # Agent core loop + Middleware chain (most critical)
├── tools/     # Tool definitions (grep/glob/read/write/edit)
├── context/   # ripgrep integration + .gitignore parsing
├── hitl/      # HITL approval engine (security-critical)
├── diff/      # Diff computation (jsdiff wrapper)
├── gui/       # Frontend UI (Next.js + React + shadcn/ui)
├── api/       # API routes (SSE streaming + approval endpoints)
├── lib/       # Shared types, constants, error classes
└── server/    # Server-only code (env loading, ripgrep process)
```

## Key Commands

```bash
npm run dev          # Start dev server (Next.js + Agent)
npm run build        # Production build
npm run typecheck    # TypeScript strict mode check
npm run lint         # ESLint
npm run test         # All tests (vitest)
npm run test:watch   # Watch mode
npm run test:e2e     # Playwright E2E tests
npm run storybook    # UI component development
```

## Debugging

- Agent logs: check terminal running `npm run dev` — SSE events + tool call results logged
- ripgrep not found: `winget install BurntSushi.ripgrep.MSVC`
- "API Key not configured": verify `.env` file exists in project root with `DEEPSEEK_API_KEY=sk-...`
- "认证失败 (401)": check API Key is valid and not expired on DeepSeek platform
- Agent stuck in "planning": check network connectivity to `api.deepseek.com`

## Testing Strategy

- **Unit tests**: `tests/unit/` — individual tools, middleware, state machine
- **Integration tests**: `tests/integration/` — full Agent loop with mocked API responses
- **E2E tests**: `tests/e2e/` — Playwright browser tests with full task flow

MVP requires ≥ 80% code coverage on `src/agent/` and `src/hitl/`.
