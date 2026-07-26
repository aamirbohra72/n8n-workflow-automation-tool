import type { ExecuteContext, StepResponse, WorkflowNode } from "../engine/types.js";

/**
 * Schedule trigger — forwards cron tick payload (or empty object).
 */
export async function executeScheduleTrigger(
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
    nodeType: "schedule_trigger",
  };
}
