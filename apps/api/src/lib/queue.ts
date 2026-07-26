import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { env } from "../env.js";

/** Shared queue name — worker must use the same string. */
export const EXECUTION_QUEUE_NAME = "workflow-executions";

export type ExecutionJobData = {
  executionId: string;
  /** Webhook (or other trigger) body forwarded to the first step */
  triggerPayload?: unknown;
};

let connection: Redis | undefined;
let executionQueue: Queue<ExecutionJobData> | undefined;

function getConnection(): Redis {
  if (!connection) {
    connection = new Redis(env.redisUrl, {
      maxRetriesPerRequest: null,
    });
  }
  return connection;
}

export function getExecutionQueue(): Queue<ExecutionJobData> {
  if (!executionQueue) {
    executionQueue = new Queue<ExecutionJobData>(EXECUTION_QUEUE_NAME, {
      connection: getConnection(),
    });
  }
  return executionQueue;
}

export async function enqueueExecution(
  executionId: string,
  triggerPayload?: unknown,
): Promise<void> {
  await getExecutionQueue().add(
    "execute",
    { executionId, triggerPayload },
    {
      removeOnComplete: 100,
      removeOnFail: 200,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    },
  );
}

export async function closeQueue(): Promise<void> {
  await executionQueue?.close();
  await connection?.quit();
  executionQueue = undefined;
  connection = undefined;
}
