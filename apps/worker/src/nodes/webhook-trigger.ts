import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";

/**
 * No-op passthrough — forwards trigger payload / previous step data.
 */
export async function executeWebhookTrigger(
  node: WorkflowNode,
  ctx: ExecuteContext,
): Promise<StepResponse> {
  const input = ctx.triggerPayload ?? ctx.previous?.response ?? {};

  return {
    ...(typeof input === "object" && input !== null && !Array.isArray(input)
      ? (input as Record<string, unknown>)
      : { body: input }),
    triggered: true,
    nodeId: node.id,
    nodeType: "webhook_trigger",
  };
}
