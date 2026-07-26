import {
  createExecutionQueue,
  createExecutionWorker,
  createRedisConnection,
} from "./queue.js";
import { runExecutionStep } from "./engine/run-execution.js";
import { startScheduleRunner } from "./scheduler.js";

const connection = createRedisConnection();
const queue = createExecutionQueue(connection);

const worker = createExecutionWorker(connection.duplicate(), async (job) => {
  const { executionId, triggerPayload } = job.data;
  console.log(`[worker] processing execution ${executionId} (job ${job.id})`);
  await runExecutionStep(executionId, queue, triggerPayload);
  console.log(`[worker] finished step for execution ${executionId}`);
});

const stopScheduler = startScheduleRunner(queue);

worker.on("ready", () => {
  console.log(`[worker] listening on queue "workflow-executions"`);
});

worker.on("failed", (job, err) => {
  console.error(
    `[worker] job ${job?.id} failed for execution ${job?.data.executionId}:`,
    err,
  );
});

const shutdown = async () => {
  console.log("[worker] shutting down...");
  stopScheduler();
  await worker.close();
  await queue.close();
  await connection.quit();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
