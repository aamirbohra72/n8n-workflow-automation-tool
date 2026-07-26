import { Queue, Worker, type Job } from "bullmq";
import { Redis } from "ioredis";
import { env } from "./env.js";

/** Must match apps/api queue name. */
export const EXECUTION_QUEUE_NAME = "workflow-executions";

export type ExecutionJobData = {
  executionId: string;
  triggerPayload?: unknown;
};

export function createRedisConnection(): Redis {
  return new Redis(env.redisUrl, {
    maxRetriesPerRequest: null,
  });
}

export function createExecutionQueue(connection: Redis): Queue<ExecutionJobData> {
  return new Queue<ExecutionJobData>(EXECUTION_QUEUE_NAME, { connection });
}

export type ExecutionQueue = Queue<ExecutionJobData>;

export type ExecutionWorkerHandler = (
  job: Job<ExecutionJobData>,
) => Promise<void>;

export function createExecutionWorker(
  connection: Redis,
  handler: ExecutionWorkerHandler,
): Worker<ExecutionJobData> {
  return new Worker<ExecutionJobData>(EXECUTION_QUEUE_NAME, handler, {
    connection,
    concurrency: 1,
  });
}

export async function enqueueExecution(
  queue: ExecutionQueue,
  executionId: string,
  triggerPayload?: unknown,
): Promise<void> {
  await queue.add(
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
