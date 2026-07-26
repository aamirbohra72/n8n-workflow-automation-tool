import { and, eq, lte } from "drizzle-orm";
import { CronExpressionParser } from "cron-parser";
import {
  createDb,
  executions,
  workflowSchedules,
} from "@repo/db";
import type { Queue } from "bullmq";
import { env } from "./env.js";
import type { ExecutionJobData } from "./queue.js";

const db = createDb(env.databaseUrl);

const TICK_MS = 30_000;

function nextRun(cron: string, timezone: string): Date | null {
  try {
    return CronExpressionParser.parse(cron, {
      tz: timezone || "UTC",
      currentDate: new Date(),
    })
      .next()
      .toDate();
  } catch (err) {
    console.error("[scheduler] invalid cron", cron, err);
    return null;
  }
}

/**
 * Poll due workflow_schedules and enqueue executions.
 */
export function startScheduleRunner(queue: Queue<ExecutionJobData>): () => void {
  let running = false;

  const tick = async () => {
    if (running) return;
    running = true;
    try {
      const now = new Date();
      const due = await db
        .select()
        .from(workflowSchedules)
        .where(
          and(
            eq(workflowSchedules.enabled, true),
            lte(workflowSchedules.nextRunAt, now),
          ),
        );

      for (const schedule of due) {
        const [execution] = await db
          .insert(executions)
          .values({
            workflowId: schedule.workflowId,
            trigger: "schedule",
            status: "pending",
          })
          .returning();

        if (!execution) continue;

        const triggerPayload = {
          source: "schedule",
          cron: schedule.cron,
          timezone: schedule.timezone,
          firedAt: now.toISOString(),
        };

        await queue.add(
          "execute",
          { executionId: execution.id, triggerPayload },
          {
            removeOnComplete: 100,
            removeOnFail: 200,
            attempts: 3,
            backoff: { type: "exponential", delay: 1000 },
          },
        );

        const next = nextRun(schedule.cron, schedule.timezone);
        await db
          .update(workflowSchedules)
          .set({
            lastRunAt: now,
            nextRunAt: next,
          })
          .where(eq(workflowSchedules.id, schedule.id));

        console.log(
          `[scheduler] queued execution ${execution.id} for workflow ${schedule.workflowId}`,
        );
      }
    } catch (err) {
      console.error("[scheduler] tick failed:", err);
    } finally {
      running = false;
    }
  };

  void tick();
  const handle = setInterval(() => {
    void tick();
  }, TICK_MS);

  console.log(`[scheduler] polling every ${TICK_MS / 1000}s`);

  return () => clearInterval(handle);
}
