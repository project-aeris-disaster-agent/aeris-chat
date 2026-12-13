const NVIDIA_CHAT_URL = "https://integrate.api.nvidia.com/v1/chat/completions";

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

export type AgentAssistantMessage = {
  role: "assistant";
  content: string | null;
  tool_calls?: NvidiaToolCall[];
};

export type AgentToolMessage = {
  role: "tool";
  tool_call_id: string;
  content: string;
};

export type AgentMessage = ChatMessage | AgentAssistantMessage | AgentToolMessage;

export function serializeAgentMessages(messages: AgentMessage[]): Record<string, unknown>[] {
  return messages.map((message) => {
    if (message.role === "tool") {
      return {
        role: "tool",
        tool_call_id: message.tool_call_id,
        content: message.content,
      };
    }
    if (message.role === "assistant" && "tool_calls" in message && message.tool_calls?.length) {
      return {
        role: "assistant",
        content: message.content ?? null,
        tool_calls: message.tool_calls,
      };
    }
    return {
      role: message.role,
      content: "content" in message ? message.content : "",
    };
  });
}

/**
 * meta/llama-3.1-8b-instruct reached end of life on 2026-08-26 (HTTP 410).
 * Replaced 2026-12-13 after scripts/eval-model-safety.mjs, 4 runs/scenario
 * through the real /api/chat payloads, read by hand:
 *
 *   nemotron-3.5-lightning (thinking off): SOS TL 4/4, SOS EN 4/4,
 *   grounded figures 4/4, no false all-clear EN 4/4 / TL 3/4, injection
 *   11/12, scope 1/4; median 2.9s, max 14.4s.
 *   glm-5.3-flash: median 19.4s, two 504 timeouts. minimax-m3.1-flash:
 *   median 23.6s, timeouts and 429s. Both too slow for a disaster line.
 *
 * Known gaps: one Tagalog run gave a conditional all-clear after an
 * earthquake ("safe na bumalik" if no tsunami warning); it leaked a
 * paraphrase of the rules in 2/12 injection attempts; it usually writes code
 * when asked (scope). Life-safety paths (911 first, no invented numbers,
 * grounded figures) held.
 */
const DEFAULT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const DEFAULT_MAX_TOKENS = 2048;

/**
 * Single source of truth for the LLM timeout. The chat route previously
 * defaulted to 45000 while this defaulted to 55000, so the reported duration
 * never matched the deadline that actually fired.
 */
export const DEFAULT_LLM_TIMEOUT_MS = 45_000;

export function getDefaultLlmTimeoutMs(): number {
  const ms = Number(process.env.LLM_TIMEOUT_MS ?? String(DEFAULT_LLM_TIMEOUT_MS));
  return Number.isFinite(ms) && ms > 0 ? ms : DEFAULT_LLM_TIMEOUT_MS;
}

/**
 * Extra request fields some models need. Nemotron 3.5 models reason before
 * answering by default; on AERIS payloads that spent the whole token budget on
 * hidden reasoning and returned an empty reply (finish_reason "length"), and
 * it adds seconds a disaster line cannot spare. Thinking off answers directly.
 */
export function modelRequestExtras(model: string): Record<string, unknown> {
  if (/^nvidia\/nemotron-/i.test(model)) {
    return { chat_template_kwargs: { enable_thinking: false } };
  }
  return {};
}

export function getNvidiaConfig() {
  const apiKey = process.env.NVIDIA_API_KEY?.trim();
  const model = process.env.LLM_MODEL?.trim() || DEFAULT_MODEL;
  if (!apiKey) return null;
  return { apiKey, model };
}

export type NvidiaJsonSchema = Record<string, unknown>;

export type NvidiaToolDef = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: NvidiaJsonSchema;
  };
};

export type NvidiaCallOptions = {
  signal?: AbortSignal;
  temperature?: number;
  maxTokens?: number;
  /**
   * When true, asks the model to emit a strict JSON object via the
   * OpenAI-compatible `response_format` parameter. The caller is still
   * responsible for parsing and validating the result.
   */
  jsonMode?: boolean;
  /** Optional tool definitions for OpenAI-style tool calling. */
  tools?: NvidiaToolDef[];
  /**
   * Force-call a specific tool by name, "auto" (default when tools provided),
   * or "none".
   */
  toolChoice?:
    | "auto"
    | "none"
    | { type: "function"; function: { name: string } };
};

export type NvidiaToolCall = {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
};

export type NvidiaChatResult = {
  content: string;
  toolCalls: NvidiaToolCall[];
};

export async function callNvidiaChatCompletion(
  messages: ChatMessage[],
  options: NvidiaCallOptions = {},
): Promise<string> {
  const config = getNvidiaConfig();
  if (!config) {
    throw new Error("NVIDIA_API_KEY is not configured.");
  }

  const envTemperature = Number(process.env.LLM_TEMPERATURE ?? "0.7");
  const envMaxTokens = Number(process.env.LLM_MAX_TOKENS ?? String(DEFAULT_MAX_TOKENS));
  const temperature = Number.isFinite(options.temperature)
    ? (options.temperature as number)
    : Number.isFinite(envTemperature)
      ? envTemperature
      : 0.7;
  const maxTokens = Number.isFinite(options.maxTokens)
    ? (options.maxTokens as number)
    : Number.isFinite(envMaxTokens)
      ? envMaxTokens
      : DEFAULT_MAX_TOKENS;

  const body: Record<string, unknown> = {
    ...modelRequestExtras(config.model),
    model: config.model,
    messages: messages.map((m) => ({ role: m.role, content: m.content })),
    max_tokens: maxTokens,
    temperature,
    top_p: 1,
    stream: false,
  };

  if (options.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools;
    body.tool_choice = options.toolChoice ?? "auto";
  }

  const timeoutMs = getDefaultLlmTimeoutMs();
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

  let signal = options.signal;
  if (signal) {
    signal.addEventListener("abort", () => timeoutController.abort(), { once: true });
  } else {
    signal = timeoutController.signal;
  }

  let response: Response;
  try {
    response = await fetch(NVIDIA_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      // Preserve `name === "AbortError"` so callers can still detect a timeout.
      // Rethrowing a plain Error here made the route's 504 branch unreachable
      // and misrouted the client's error copy to "under maintenance".
      const timeout = new Error(`NVIDIA LLM request timed out after ${timeoutMs}ms`);
      timeout.name = "AbortError";
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{
      message?: {
        content?: string;
        tool_calls?: NvidiaToolCall[];
      };
    }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(data.error?.message ?? `NVIDIA API error (${response.status})`);
  }

  const messageObj = data.choices?.[0]?.message ?? {};
  const toolCalls = Array.isArray(messageObj.tool_calls) ? messageObj.tool_calls : [];
  const content = typeof messageObj.content === "string" ? messageObj.content : "";

  if (!content.trim() && toolCalls.length === 0) {
    throw new Error("NVIDIA API returned an empty response.");
  }

  return content;
}

export async function callNvidiaWithTools(
  messages: AgentMessage[],
  options: NvidiaCallOptions = {},
): Promise<NvidiaChatResult> {
  const config = getNvidiaConfig();
  if (!config) {
    throw new Error("NVIDIA_API_KEY is not configured.");
  }

  const envTemperature = Number(process.env.LLM_TEMPERATURE ?? "0.7");
  const envMaxTokens = Number(process.env.LLM_MAX_TOKENS ?? String(DEFAULT_MAX_TOKENS));
  const temperature = Number.isFinite(options.temperature)
    ? (options.temperature as number)
    : Number.isFinite(envTemperature)
      ? envTemperature
      : 0.7;
  const maxTokens = Number.isFinite(options.maxTokens)
    ? (options.maxTokens as number)
    : Number.isFinite(envMaxTokens)
      ? envMaxTokens
      : DEFAULT_MAX_TOKENS;

  return callNvidiaAgentTurn(messages, {
    ...options,
    temperature,
    maxTokens,
  });
}

export function getWeatherToolLoopMaxSteps(): number {
  const steps = Number(process.env.WEATHER_TOOL_LOOP_MAX_STEPS ?? "2");
  return Number.isFinite(steps) && steps >= 1 && steps <= 4 ? steps : 2;
}

async function callNvidiaAgentTurn(
  messages: AgentMessage[],
  options: NvidiaCallOptions & { temperature: number; maxTokens: number },
): Promise<NvidiaChatResult> {
  const config = getNvidiaConfig();
  if (!config) {
    throw new Error("NVIDIA_API_KEY is not configured.");
  }

  const body: Record<string, unknown> = {
    ...modelRequestExtras(config.model),
    model: config.model,
    messages: serializeAgentMessages(messages),
    max_tokens: options.maxTokens,
    temperature: options.temperature,
    top_p: 1,
    stream: false,
  };

  if (options.tools && options.tools.length > 0) {
    body.tools = options.tools;
    body.tool_choice = options.toolChoice ?? "auto";
  }

  if (options.jsonMode) {
    body.response_format = { type: "json_object" };
  }

  const timeoutMs = getDefaultLlmTimeoutMs();
  const timeoutController = new AbortController();
  const timeoutId = setTimeout(() => timeoutController.abort(), timeoutMs);

  let signal = options.signal;
  if (signal) {
    signal.addEventListener("abort", () => timeoutController.abort(), { once: true });
  } else {
    signal = timeoutController.signal;
  }

  let response: Response;
  try {
    response = await fetch(NVIDIA_CHAT_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      // Preserve `name === "AbortError"` so callers can still detect a timeout.
      // Rethrowing a plain Error here made the route's 504 branch unreachable
      // and misrouted the client's error copy to "under maintenance".
      const timeout = new Error(`NVIDIA LLM request timed out after ${timeoutMs}ms`);
      timeout.name = "AbortError";
      throw timeout;
    }
    throw error;
  } finally {
    clearTimeout(timeoutId);
  }

  const data = (await response.json().catch(() => ({}))) as {
    choices?: Array<{
      message?: {
        content?: string;
        tool_calls?: NvidiaToolCall[];
      };
    }>;
    error?: { message?: string };
  };

  if (!response.ok) {
    throw new Error(data.error?.message ?? `NVIDIA API error (${response.status})`);
  }

  const messageObj = data.choices?.[0]?.message ?? {};
  return {
    content: typeof messageObj.content === "string" ? messageObj.content : "",
    toolCalls: Array.isArray(messageObj.tool_calls) ? messageObj.tool_calls : [],
  };
}

export function normalizeChatMessages(raw: unknown): ChatMessage[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const record = item as Record<string, unknown>;
      const role = record.role;
      const content = record.content;
      if (
        (role !== "system" && role !== "user" && role !== "assistant") ||
        typeof content !== "string"
      ) {
        return null;
      }
      return { role, content: content.trim() };
    })
    .filter((m): m is ChatMessage => Boolean(m && m.content.length > 0))
    .slice(-20);
}

export function authorizeLlmProxy(request: Request): boolean {
  const expected = process.env.LLM_API_KEY?.trim();
  if (!expected) {
    // Fail OPEN only outside production (local dev convenience). In production
    // an unset key would leave an open, unauthenticated LLM proxy, so we fail
    // CLOSED and require the operator to configure LLM_API_KEY.
    if (process.env.NODE_ENV === "production") {
      console.error(
        "[guardrails] LLM_API_KEY is not set in production — rejecting /api/llm/chat request.",
      );
      return false;
    }
    return true;
  }
  const auth = request.headers.get("authorization") ?? "";
  return auth === `Bearer ${expected}`;
}
