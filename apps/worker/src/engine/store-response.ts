import type { Database } from "@repo/db";
import { executionSteps } from "@repo/db";
import type { StepResponse } from "./types.js";

export async function storeResponse(
  db: Database,
  args: {
    executionId: string;
    stepId: number;
    nodeId: string;
    response: StepResponse;
    status: "success" | "failed";
  },
): Promise<void> {
  await db.insert(executionSteps).values({
    executionId: args.executionId,
    stepId: args.stepId,
    nodeId: args.nodeId,
    response: args.response,
    status: args.status,
  });
}
