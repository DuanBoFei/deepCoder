/**
 * DeepSeek API Client
 *
 * OpenAI-compatible client for the DeepSeek API.
 * Supports both streaming (SSE) and non-streaming chat completions,
 * including tool calling.
 *
 * Endpoint: https://api.deepseek.com/v1/chat/completions
 * Auth: Bearer token via apiKey
 * Model: configurable, defaults to deepseek-chat
 */

import type { ToolDefinition } from '@/tools/types';

// ─── Configuration ────────────────────────────────────────────

export interface DeepSeekConfig {
  apiKey: string;
  model?: string;
  baseUrl?: string;
}

// ─── Message types ────────────────────────────────────────────

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string;
  tool_call_id?: string;
  tool_calls?: ChatMessageToolCall[];
}

export interface ChatMessageToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

// ─── Tool types ───────────────────────────────────────────────

export interface DeepSeekTool {
  type: 'function';
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
}

// ─── Request / Response types ─────────────────────────────────

export interface ChatCompletionRequest {
  messages: ChatMessage[];
  tools?: DeepSeekTool[];
  temperature?: number;
  max_tokens?: number;
}

export interface ChatCompletionChunk {
  choices: {
    index: number;
    delta: {
      content?: string;
      tool_calls?: ChunkToolCallDelta[];
    };
    finish_reason?: 'stop' | 'tool_calls' | 'length' | null;
  }[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface ChunkToolCallDelta {
  index: number;
  id?: string;
  type?: 'function';
  function?: {
    name?: string;
    arguments?: string;
  };
}

export interface LLMResponse {
  content: string;
  toolCalls: LLMToolCall[];
  finishReason: 'stop' | 'tool_calls' | 'length' | 'error';
  usage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
}

export interface LLMToolCall {
  id: string;
  name: string;
  arguments: string;
}

// ─── Raw API response shapes (OpenAI-compatible) ──────────────

interface RawApiChoice {
  index: number;
  message: {
    role: string;
    content: string | null;
    tool_calls?: RawApiToolCall[];
  };
  finish_reason: 'stop' | 'tool_calls' | 'length' | null;
}

interface RawApiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

interface RawApiResponse {
  choices: RawApiChoice[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

// ─── Client ───────────────────────────────────────────────────

export class DeepSeekClient {
  private readonly apiKey: string;
  private readonly model: string;
  private readonly baseUrl: string;

  constructor(config: DeepSeekConfig) {
    this.apiKey = config.apiKey;
    this.model = config.model ?? 'deepseek-chat';
    this.baseUrl = config.baseUrl ?? 'https://api.deepseek.com/v1';
  }

  /**
   * Non-streaming chat completion.
   * Sends a POST with stream=false, parses the full response.
   * Tool calls are accumulated from the response message.
   */
  async chat(request: ChatCompletionRequest): Promise<LLMResponse> {
    const url = `${this.baseUrl}/chat/completions`;

    const body = JSON.stringify({
      model: this.model,
      messages: request.messages,
      tools: request.tools,
      temperature: request.temperature,
      max_tokens: request.max_tokens,
      stream: false,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `DeepSeek API error ${response.status}: ${response.statusText}${errorBody ? ` — ${errorBody}` : ''}`,
      );
    }

    const data: RawApiResponse = await response.json();
    const choice = data.choices[0];

    if (!choice) {
      throw new Error('DeepSeek API returned empty choices array');
    }

    const content = choice.message.content ?? '';
    const toolCalls: LLMToolCall[] = (choice.message.tool_calls ?? []).map(
      (tc) => ({
        id: tc.id,
        name: tc.function.name,
        arguments: tc.function.arguments,
      }),
    );

    return {
      content,
      toolCalls,
      finishReason: choice.finish_reason ?? 'stop',
      usage: data.usage
        ? {
            promptTokens: data.usage.prompt_tokens,
            completionTokens: data.usage.completion_tokens,
            totalTokens: data.usage.total_tokens,
          }
        : undefined,
    };
  }

  /**
   * Streaming chat completion via SSE.
   * Sends a POST with stream=true and yields chunks as they arrive.
   * Delta tool calls are emitted as they arrive in each chunk.
   */
  async *chatStream(
    request: ChatCompletionRequest,
  ): AsyncGenerator<ChatCompletionChunk> {
    const url = `${this.baseUrl}/chat/completions`;

    const body = JSON.stringify({
      model: this.model,
      messages: request.messages,
      tools: request.tools,
      temperature: request.temperature,
      max_tokens: request.max_tokens,
      stream: true,
    });

    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${this.apiKey}`,
      },
      body,
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      throw new Error(
        `DeepSeek API error ${response.status}: ${response.statusText}${errorBody ? ` — ${errorBody}` : ''}`,
      );
    }

    if (!response.body) {
      throw new Error('DeepSeek API returned no response body for streaming');
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';

    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        // Keep the last partial line in buffer
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed || !trimmed.startsWith('data: ')) continue;

          const dataStr = trimmed.slice(6);
          if (dataStr === '[DONE]') return;

          try {
            const chunk: ChatCompletionChunk = JSON.parse(dataStr);
            yield chunk;
          } catch {
            // Skip unparseable chunks
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  }
}

// ─── Helpers ──────────────────────────────────────────────────

/**
 * Convert internal tool definitions to DeepSeek API tool format.
 * Filters to include only name, description, and parameters schema.
 */
export function toolsToDeepSeekFormat(tools: ToolDefinition[]): DeepSeekTool[] {
  return tools.map((t) => ({
    type: 'function' as const,
    function: {
      name: t.name,
      description: t.description,
      parameters: {
        type: 'object',
        properties: t.schema.parameters,
        required: t.schema.required,
      },
    },
  }));
}

/**
 * Build system prompt for the DeepCoder agent.
 */
export function buildSystemPrompt(): string {
  return `You are DeepCoder, an AI coding agent. You help users write, modify, and understand code.

## Your capabilities
- Read and search through the codebase using grep, glob, and read tools
- Write and edit files using write_file and edit_file tools
- Analyze code and provide explanations

## How you work
1. **Analyze** — Use read-only tools (grep, glob, read) to understand the codebase and the user's request
2. **Plan** — Formulate a clear implementation plan with concrete steps
3. **Act** — Execute the plan step by step, using write_file and edit_file as needed

## Important rules
- Always analyze before editing — don't make changes blindly
- Write clean, idiomatic TypeScript code
- Follow the project's existing conventions and patterns
- Explain your reasoning in your responses
- File write operations require user approval — always confirm before modifying files`;
}
