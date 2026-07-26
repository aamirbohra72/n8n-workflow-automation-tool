import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";
import { executeWebhookTrigger } from "./webhook-trigger.js";
import { executeScheduleTrigger } from "./schedule-trigger.js";
import { executeHttpRequest } from "./http-request.js";
import { executeAiAgent } from "./ai-agent.js";
import { executeCondition } from "./condition.js";
import { executeVectorMemory } from "./vector-memory.js";

/**
 * Dispatch to the executor for `node.type`.
 */
export async function executeStep(
  node: WorkflowNode,
  ctx: ExecuteContext,
): Promise<StepResponse> {
  switch (node.type) {
    case "webhook_trigger":
      return executeWebhookTrigger(node, ctx);

    case "schedule_trigger":
      return executeScheduleTrigger(node, ctx);

    case "http_request":
    case "tool_http_request":
      return executeHttpRequest(node, ctx);

    case "ai_agent":
      return executeAiAgent(node, ctx);

    case "condition":
      return executeCondition(node, ctx);

    case "vector_memory":
      return executeVectorMemory(node, ctx);

    default:
      throw new Error(`Unknown node type: ${node.type}`);
  }
}
