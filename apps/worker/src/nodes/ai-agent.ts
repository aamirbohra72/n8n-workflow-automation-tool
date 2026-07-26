import {
  mistralChatCompletions,
  type MistralMessage,
  type MistralTool,
  type MistralToolCall,
} from "../lib/mistral.js";
import { resolveTemplates } from "../lib/resolve.js";
import type {
  ExecuteContext,
  StepResponse,
  WorkflowEdge,
  WorkflowNode,
} from "../engine/types.js";
import { executeHttpRequest } from "./http-request.js";

const MAX_TOOL_ROUNDS = 5;

function toolNameFor(node: WorkflowNode): string {
  const raw =
    (node.data?.toolName as string | undefined) ??
    (node.data?.name as string | undefined) ??
    node.id;
  return raw.replace(/[^a-zA-Z0-9_-]/g, "_").slice(0, 64);
}

function isToolNode(node: WorkflowNode): boolean {
  return (
    node.data?.asTool === true ||
    node.type.startsWith("tool_") ||
    node.type === "tool_http_request"
  );
}

function isToolHandle(handle: string | null | undefined): boolean {
  return handle === "tools" || handle === "tool" || handle === "ai_tool";
}

/**
 * Collect tool nodes connected to an AI agent.
 * Prefer edges on a "tools"/"tool" handle; also include nodes marked asTool / tool_*.
 */
export function getConnectedToolNodes(
  agentId: string,
  nodes: WorkflowNode[],
  edges: WorkflowEdge[],
): WorkflowNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const connectedIds = new Set<string>();

  for (const edge of edges) {
    if (edge.target === agentId && isToolHandle(edge.targetHandle)) {
      connectedIds.add(edge.source);
    }
    if (edge.source === agentId && isToolHandle(edge.sourceHandle)) {
      connectedIds.add(edge.target);
    }
    // Marked tool nodes linked to the agent on any handle
    if (edge.target === agentId) {
      const src = byId.get(edge.source);
      if (src && isToolNode(src)) connectedIds.add(src.id);
    }
    if (edge.source === agentId) {
      const tgt = byId.get(edge.target);
      if (tgt && isToolNode(tgt)) connectedIds.add(tgt.id);
    }
  }

  return [...connectedIds]
    .map((id) => byId.get(id))
    .filter((n): n is WorkflowNode => n !== undefined && n.id !== agentId);
}

function toMistralTools(toolNodes: WorkflowNode[]): MistralTool[] {
  return toolNodes.map((node) => ({
    type: "function" as const,
    function: {
      name: toolNameFor(node),
      description:
        (node.data?.description as string | undefined) ??
        `Execute the ${node.type} node "${node.id}"`,
      parameters: (node.data?.parameters as Record<string, unknown> | undefined) ?? {
        type: "object",
        properties: {
          url: { type: "string", description: "Optional URL override" },
          method: { type: "string", description: "Optional HTTP method" },
          body: { type: "object", description: "Optional JSON body" },
        },
      },
    },
  }));
}

async function runToolCall(
  call: MistralToolCall,
  toolNodes: WorkflowNode[],
  ctx: ExecuteContext,
): Promise<string> {
  const name = call.function.name;
  const node =
    toolNodes.find((n) => toolNameFor(n) === name) ??
    toolNodes.find((n) => n.id === name);

  if (!node) {
    return JSON.stringify({ error: `Unknown tool: ${name}` });
  }

  let args: Record<string, unknown> = {};
  try {
    args = JSON.parse(call.function.arguments || "{}") as Record<string, unknown>;
  } catch {
    args = { raw: call.function.arguments };
  }

  if (node.type === "http_request" || node.type === "tool_http_request") {
    const result = await executeHttpRequest(node, ctx, { toolArgs: args });
    return JSON.stringify(result);
  }

  return JSON.stringify({
    error: `Tool node type "${node.type}" is not executable yet`,
    args,
  });
}

/**
 * AI Agent via Mistral chat completions + function/tool calling.
 */
export async function executeAiAgent(
  node: WorkflowNode,
  ctx: ExecuteContext,
): Promise<StepResponse> {
  const previous = ctx.previous?.response ?? {};
  const data = node.data ?? {};

  const promptTemplate =
    (data.prompt as string | undefined) ??
    (data.message as string | undefined) ??
    "Process the following input and respond with a useful answer:\n{{json}}";

  const systemPrompt =
    (data.systemPrompt as string | undefined) ??
    "You are a helpful workflow automation agent. Use tools when needed.";

  const userContent = String(
    resolveTemplates(promptTemplate, { ...previous, json: previous }) ?? "",
  );

  const toolNodes = getConnectedToolNodes(node.id, ctx.nodes, ctx.edges);
  const tools = toMistralTools(toolNodes);

  const messages: MistralMessage[] = [
    { role: "system", content: systemPrompt },
    { role: "user", content: userContent },
  ];

  const toolTrace: Array<{
    name: string;
    arguments: string;
    result: string;
  }> = [];

  let finalContent: string | null = null;
  let rounds = 0;

  while (rounds < MAX_TOOL_ROUNDS) {
    rounds += 1;
    const completion = await mistralChatCompletions({
      model: (data.model as string | undefined) ?? "mistral-small-latest",
      messages,
      tools: tools.length > 0 ? tools : undefined,
      temperature: typeof data.temperature === "number" ? data.temperature : 0.2,
    });

    const choice = completion.choices[0];
    if (!choice) {
      throw new Error("Mistral returned no choices");
    }

    const message = choice.message;
    messages.push({
      role: "assistant",
      content: message.content,
      tool_calls: message.tool_calls,
    });

    const toolCalls = message.tool_calls ?? [];
    if (toolCalls.length === 0) {
      finalContent = message.content;
      break;
    }

    for (const call of toolCalls) {
      const result = await runToolCall(call, toolNodes, ctx);
      toolTrace.push({
        name: call.function.name,
        arguments: call.function.arguments,
        result,
      });
      messages.push({
        role: "tool",
        tool_call_id: call.id,
        name: call.function.name,
        content: result,
      });
    }
  }

  if (finalContent === null) {
    const lastAssistant = [...messages]
      .reverse()
      .find((m) => m.role === "assistant");
    finalContent = lastAssistant?.content ?? null;
  }

  const parsed = tryParseJsonObject(finalContent);
  const ticket =
    parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;

  return {
    output: finalContent,
    text: finalContent,
    ...(ticket ?? {}),
    ticket,
    // Pass Slack context through for later HTTP nodes
    channel: previous.channel ?? null,
    user: previous.user ?? null,
    slackText: previous.text ?? null,
    toolCalls: toolTrace,
    toolsAvailable: tools.map((t) => t.function.name),
    model: (data.model as string | undefined) ?? "mistral-small-latest",
    input: previous,
    nodeId: node.id,
    nodeType: "ai_agent",
  };
}

function tryParseJsonObject(
  content: string | null,
): Record<string, unknown> | null {
  if (!content) return null;
  const trimmed = content.trim();
  const candidates = [
    trimmed,
    trimmed.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, ""),
  ];

  for (const candidate of candidates) {
    const start = candidate.indexOf("{");
    const end = candidate.lastIndexOf("}");
    if (start === -1 || end <= start) continue;
    try {
      const value = JSON.parse(candidate.slice(start, end + 1)) as unknown;
      if (value && typeof value === "object" && !Array.isArray(value)) {
        return value as Record<string, unknown>;
      }
    } catch {
      // try next
    }
  }
  return null;
}
