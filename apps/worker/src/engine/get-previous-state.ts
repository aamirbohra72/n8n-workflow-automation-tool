import { desc, eq } from "drizzle-orm";
import { executionSteps, type Database } from "@repo/db";
import type { PreviousState, StepResponse } from "./types.js";

/**
 * Return the most recently completed (or last written) step for an execution.
 */
export async function getPreviousStateResp(
  db: Database,
  executionId: string,
): Promise<PreviousState | null> {
  const [row] = await db
    .select()
    .from(executionSteps)
    .where(eq(executionSteps.executionId, executionId))
    .orderBy(desc(executionSteps.stepId))
    .limit(1);

  if (!row) {
    return null;
  }

  return {
    stepId: row.stepId,
    nodeId: row.nodeId,
    response: (row.response as StepResponse | null) ?? null,
    status: row.status,
  };
}
