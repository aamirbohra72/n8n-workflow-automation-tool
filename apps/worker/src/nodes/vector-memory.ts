import {
  createDb,
  queryVectorMemories,
  storeVectorMemory,
} from "@repo/db";
import { env } from "../env.js";
import { mistralEmbedText } from "../lib/mistral.js";
import { getByPath, resolveTemplates } from "../lib/resolve.js";
import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";

type VectorMemoryConfig = {
  /** store | query | store_and_query */
  operation?: string;
  collection?: string;
  /** Explicit text, supports {{templates}} */
  text?: string;
  /** Dot-path into previous response when `text` is omitted */
  textField?: string;
  topK?: number;
  metadata?: Record<string, unknown>;
  model?: string;
  userId?: string;
};

function asText(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return null;
    }
  }
  return null;
}

function resolveText(
  config: VectorMemoryConfig,
  previous: Record<string, unknown>,
): string {
  const nestedInput =
    previous.input &&
    typeof previous.input === "object" &&
    !Array.isArray(previous.input)
      ? (previous.input as Record<string, unknown>)
      : {};

  const context: Record<string, unknown> = {
    ...nestedInput,
    ...previous,
    json: previous,
  };

  // 1) Explicit template / literal on the node
  if (typeof config.text === "string" && config.text.trim()) {
    const resolved = resolveTemplates(config.text, context);
    const fromTemplate = asText(resolved);
    // Ignore empty template results like unresolved {{text}}
    if (fromTemplate && !/^\{\{.*\}\}$/.test(fromTemplate)) {
      return fromTemplate;
    }
  }

  // 2) Configured field path
  if (config.textField) {
    const fromField = asText(getByPath(context, config.textField));
    if (fromField) return fromField;
  }

  // 3) Common upstream shapes (webhook / http / ai / condition)
  const candidates: unknown[] = [
    context.question,
    context.query,
    context.output,
    context.text,
    context.content,
    context.message,
    context.prompt,
    context.body,
    getByPath(context, "body.title"),
    getByPath(context, "body.name"),
    getByPath(context, "body.content"),
    getByPath(context, "body.text"),
    previous.body,
    previous.output,
    previous.text,
  ];

  for (const candidate of candidates) {
    const text = asText(candidate);
    if (text) return text;
  }

  // 4) Last resort: stringify previous payload (minus noisy keys)
  const { headers: _h, input: _i, ...rest } = previous;
  const fallback = asText(rest);
  if (fallback && fallback !== "{}" && fallback !== "[]") {
    return fallback;
  }

  throw new Error(
    'vector_memory needs text to embed. In the right panel set "Text / template" to a literal string or a template like {{question}}, {{body.title}}, or {{output}}. Or send JSON with a "text" / "question" field in the webhook body.',
  );
}

/**
 * Embed + store / query against Neon pgvector for simple RAG retrieval.
 */
export async function executeVectorMemory(
  node: WorkflowNode,
  ctx: ExecuteContext,
): Promise<StepResponse> {
  const previous = ctx.previous?.response ?? {};
  const config = (node.data ?? {}) as VectorMemoryConfig;
  const operation = (config.operation ?? "store_and_query").toLowerCase();
  const collection = config.collection ?? "default";
  const topK = typeof config.topK === "number" ? config.topK : 5;
  const text = resolveText(config, previous);
  const embedding = await mistralEmbedText(text, config.model);
  const db = createDb(env.databaseUrl);

  let stored: Awaited<ReturnType<typeof storeVectorMemory>> | null = null;
  let matches: Awaited<ReturnType<typeof queryVectorMemories>> = [];

  if (operation === "store" || operation === "store_and_query") {
    stored = await storeVectorMemory(db, {
      collection,
      content: text,
      embedding,
      metadata: {
        ...(config.metadata ?? {}),
        executionId: ctx.executionId,
        workflowId: ctx.workflowId,
        nodeId: node.id,
      },
      userId: config.userId,
    });
  }

  if (operation === "query" || operation === "store_and_query") {
    matches = await queryVectorMemories(db, {
      collection,
      embedding,
      topK,
    });
  }

  const ragContext = matches.map((m) => m.content).join("\n\n");

  return {
    operation,
    collection,
    text,
    embeddingDims: embedding.length,
    stored: stored
      ? {
          id: stored.id,
          content: stored.content,
          collection: stored.collection,
          createdAt: stored.createdAt,
        }
      : null,
    matches: matches.map((m) => ({
      id: m.id,
      content: m.content,
      score: m.score,
      metadata: m.metadata,
    })),
    /** Concatenated retrieved chunks — handy to feed an ai_agent prompt */
    context: ragContext,
    input: previous,
    nodeId: node.id,
    nodeType: "vector_memory",
  };
}
