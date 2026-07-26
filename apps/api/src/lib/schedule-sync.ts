import { eq } from "drizzle-orm";
import { CronExpressionParser } from "cron-parser";
import {
  createDb,
  workflowSchedules,
  type Database,
} from "@repo/db";
import { env } from "../env.js";

const db = createDb(env.databaseUrl);

type ApiNode = {
  id?: string;
  type?: string;
  data?: Record<string, unknown>;
};

function computeNextRun(cron: string, timezone: string): Date | null {
  try {
    const interval = CronExpressionParser.parse(cron, {
      tz: timezone || "UTC",
      currentDate: new Date(),
    });
    return interval.next().toDate();
  } catch {
    return null;
  }
}

/**
 * Keep `workflow_schedules` in sync with a schedule_trigger node on the canvas.
 */
export async function syncWorkflowSchedule(
  workflowId: string,
  nodes: unknown[],
  database: Database = db,
): Promise<void> {
  const list = Array.isArray(nodes) ? (nodes as ApiNode[]) : [];
  const scheduleNode = list.find((n) => n.type === "schedule_trigger");

  if (!scheduleNode) {
    await database
      .delete(workflowSchedules)
      .where(eq(workflowSchedules.workflowId, workflowId));
    return;
  }

  const data = scheduleNode.data ?? {};
  const cron =
    typeof data.cron === "string" && data.cron.trim()
      ? data.cron.trim()
      : "*/5 * * * *";
  const timezone =
    typeof data.timezone === "string" && data.timezone.trim()
      ? data.timezone.trim()
      : "UTC";
  const enabled = data.enabled !== false;
  const nextRunAt = enabled ? computeNextRun(cron, timezone) : null;

  await database
    .insert(workflowSchedules)
    .values({
      workflowId,
      cron,
      timezone,
      enabled,
      nextRunAt,
    })
    .onConflictDoUpdate({
      target: workflowSchedules.workflowId,
      set: {
        cron,
        timezone,
        enabled,
        nextRunAt,
      },
    });
}
