import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { createDb, executions, workflows } from "@repo/db";
import { env } from "../env.js";
import { enqueueExecution } from "../lib/queue.js";
import { eventBus } from "../lib/event-bus.js";
import {
  isSlackUrlVerification,
  normalizeSlackWebhook,
  shouldIgnoreSlackEvent,
} from "../lib/slack.js";

const db = createDb(env.databaseUrl);

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

export async function webhookRoutes(app: FastifyInstance) {
  app.post("/webhook/:workflowId", async (request, reply) => {
    const { workflowId } = request.params as { workflowId: string };

    if (!isUuid(workflowId)) {
      return reply.status(400).send({ error: "workflowId must be a valid uuid" });
    }

    const body = request.body;

    // Slack Events API — URL verification handshake
    if (isSlackUrlVerification(body)) {
      return reply.status(200).send({ challenge: body.challenge });
    }

    // Ignore bot messages / non-message events (prevents reply loops)
    if (shouldIgnoreSlackEvent(body)) {
      return reply.status(200).send({ ok: true, ignored: true });
    }

    const [workflow] = await db
      .select()
      .from(workflows)
      .where(eq(workflows.id, workflowId))
      .limit(1);

    if (!workflow) {
      return reply.status(404).send({ error: "workflow not found" });
    }

    const triggerPayload = normalizeSlackWebhook(body);

    const [execution] = await db
      .insert(executions)
      .values({
        workflowId,
        trigger:
          triggerPayload.source === "slack" ? "slack" : "webhook",
        status: "pending",
      })
      .returning();

    if (!execution) {
      return reply.status(500).send({ error: "failed to create execution" });
    }

    await enqueueExecution(execution.id, triggerPayload);

    await eventBus.publish("execution.queued", {
      executionId: execution.id,
      workflowId,
      trigger: execution.trigger,
    });

    return reply.status(202).send({
      executionId: execution.id,
      status: execution.status,
      workflowId,
    });
  });
}
