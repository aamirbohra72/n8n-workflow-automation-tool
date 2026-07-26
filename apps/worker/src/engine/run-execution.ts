import { eq } from "drizzle-orm";
import {
  createDb,
  executionSteps,
  executions,
  workflows,
  type Database,
} from "@repo/db";
import { env } from "../env.js";
import { enqueueExecution, type ExecutionQueue } from "../queue.js";
import { getPreviousStateResp } from "./get-previous-state.js";
import { getStep } from "./get-step.js";
import { executeStep } from "../nodes/execute-step.js";
import { storeResponse } from "./store-response.js";
import type { WorkflowEdge, WorkflowNode } from "./types.js";

function asNodes(value: unknown): WorkflowNode[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (n): n is WorkflowNode =>
      typeof n === "object" &&
      n !== null &&
      typeof (n as WorkflowNode).id === "string" &&
      typeof (n as WorkflowNode).type === "string",
  );
}

function asEdges(value: unknown): WorkflowEdge[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (e): e is WorkflowEdge =>
      typeof e === "object" &&
      e !== null &&
      typeof (e as WorkflowEdge).source === "string" &&
      typeof (e as WorkflowEdge).target === "string",
  );
}

async function getCompletedNodeIds(
  db: Database,
  executionId: string,
): Promise<Set<string>> {
  const rows = await db
    .select({ nodeId: executionSteps.nodeId, status: executionSteps.status })
    .from(executionSteps)
    .where(eq(executionSteps.executionId, executionId));

  return new Set(
    rows.filter((r) => r.status === "success").map((r) => r.nodeId),
  );
}

/**
 * Process a single step of an execution, then re-queue or mark complete.
 */
export async function runExecutionStep(
  executionId: string,
  queue: ExecutionQueue,
  triggerPayload?: unknown,
): Promise<void> {
  const db = createDb(env.databaseUrl);

  const [execution] = await db
    .select()
    .from(executions)
    .where(eq(executions.id, executionId))
    .limit(1);

  if (!execution) {
    throw new Error(`Execution not found: ${executionId}`);
  }

  if (execution.status === "success" || execution.status === "failed") {
    return;
  }

  const [workflow] = await db
    .select()
    .from(workflows)
    .where(eq(workflows.id, execution.workflowId))
    .limit(1);

  if (!workflow) {
    await db
      .update(executions)
      .set({ status: "failed" })
      .where(eq(executions.id, executionId));
    throw new Error(`Workflow not found: ${execution.workflowId}`);
  }

  const nodes = asNodes(workflow.nodes);
  const edges = asEdges(workflow.edges);

  if (execution.status === "pending") {
    await db
      .update(executions)
      .set({ status: "running" })
      .where(eq(executions.id, executionId));
  }

  const previous = await getPreviousStateResp(db, executionId);
  const completedNodeIds = await getCompletedNodeIds(db, executionId);
  const nextNode = getStep(nodes, edges, previous, completedNodeIds);

  if (!nextNode) {
    await db
      .update(executions)
      .set({ status: "success" })
      .where(eq(executions.id, executionId));
    return;
  }

  const stepId = (previous?.stepId ?? 0) + 1;
  const ctx = {
    executionId,
    workflowId: workflow.id,
    previous,
    nodes,
    edges,
    triggerPayload,
  };

  try {
    const response = await executeStep(nextNode, ctx);
    await storeResponse(db, {
      executionId,
      stepId,
      nodeId: nextNode.id,
      response,
      status: "success",
    });

    completedNodeIds.add(nextNode.id);
    const following = getStep(nodes, edges, {
      stepId,
      nodeId: nextNode.id,
      response,
      status: "success",
    }, completedNodeIds);

    if (following) {
      // Subsequent steps don't need the original trigger payload —
      // it's already stored in the webhook_trigger step response.
      await enqueueExecution(queue, executionId);
    } else {
      await db
        .update(executions)
        .set({ status: "success" })
        .where(eq(executions.id, executionId));
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    await storeResponse(db, {
      executionId,
      stepId,
      nodeId: nextNode.id,
      response: { error: message },
      status: "failed",
    });
    await db
      .update(executions)
      .set({ status: "failed" })
      .where(eq(executions.id, executionId));
    throw err;
  }
}
