import { config } from "dotenv";
import { eq, asc } from "drizzle-orm";
import { createDb, executions, executionSteps } from "@repo/db";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

config({ path: resolve(dirname(fileURLToPath(import.meta.url)), "../../../.env") });

const executionId = process.argv[2];
if (!executionId) {
  console.error("Usage: tsx scripts/check-execution.ts <executionId>");
  process.exit(1);
}

const db = createDb(process.env.DATABASE_URL!);

const [ex] = await db
  .select()
  .from(executions)
  .where(eq(executions.id, executionId))
  .limit(1);

const steps = await db
  .select({
    stepId: executionSteps.stepId,
    nodeId: executionSteps.nodeId,
    status: executionSteps.status,
    response: executionSteps.response,
  })
  .from(executionSteps)
  .where(eq(executionSteps.executionId, executionId))
  .orderBy(asc(executionSteps.stepId));

console.log(JSON.stringify({ execution: ex, steps }, null, 2));
