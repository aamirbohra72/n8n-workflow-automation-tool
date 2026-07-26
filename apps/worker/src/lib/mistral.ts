import { env } from "../env.js";

const MISTRAL_BASE = "https://api.mistral.ai/v1";

export type MistralTool = {
  type: "function";
  function: {
    name: string;
    description: string;
    parameters: Record<string, unknown>;
  };
};

export type MistralMessage = {
  role: "system" | "user" | "assistant" | "tool";
  content?: string | null;
  tool_calls?: MistralToolCall[];
  tool_call_id?: string;
  name?: string;
};

export type MistralToolCall = {
  id: string;
  type: "function";
  function: {
    name: string;
    arguments: string;
  };
};

export type ChatCompletionResponse = {
  id: string;
  choices: Array<{
    index: number;
    message: {
      role: "assistant";
      content: string | null;
      tool_calls?: MistralToolCall[];
    };
    finish_reason: string;
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
};

export async function mistralChatCompletions(args: {
  model?: string;
  messages: MistralMessage[];
  tools?: MistralTool[];
  temperature?: number;
}): Promise<ChatCompletionResponse> {
  if (!env.mistralApiKey) {
    throw new Error("MISTRAL_API_KEY is not set");
  }

  const body: Record<string, unknown> = {
    model: args.model ?? "mistral-small-latest",
    messages: args.messages,
    temperature: args.temperature ?? 0.2,
  };

  if (args.tools && args.tools.length > 0) {
    body.tools = args.tools;
    body.tool_choice = "auto";
  }

  const res = await fetch(`${MISTRAL_BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.mistralApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Mistral API error ${res.status}: ${text}`);
  }

  return (await res.json()) as ChatCompletionResponse;
}

export type EmbeddingResponse = {
  id: string;
  object: string;
  model: string;
  data: Array<{
    object: string;
    embedding: number[];
    index: number;
  }>;
  usage?: {
    prompt_tokens: number;
    total_tokens: number;
  };
};

/**
 * Embed one or more texts via Mistral (`mistral-embed` → 1024 dims).
 */
export async function mistralEmbeddings(args: {
  input: string | string[];
  model?: string;
}): Promise<number[][]> {
  if (!env.mistralApiKey) {
    throw new Error("MISTRAL_API_KEY is not set");
  }

  const inputs = Array.isArray(args.input) ? args.input : [args.input];

  const res = await fetch(`${MISTRAL_BASE}/embeddings`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.mistralApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: args.model ?? "mistral-embed",
      input: inputs,
    }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Mistral embeddings error ${res.status}: ${text}`);
  }

  const json = (await res.json()) as EmbeddingResponse;
  const sorted = [...json.data].sort((a, b) => a.index - b.index);
  return sorted.map((d) => d.embedding);
}

export async function mistralEmbedText(
  text: string,
  model?: string,
): Promise<number[]> {
  const [embedding] = await mistralEmbeddings({ input: text, model });
  if (!embedding) {
    throw new Error("Mistral returned no embedding");
  }
  return embedding;
}
