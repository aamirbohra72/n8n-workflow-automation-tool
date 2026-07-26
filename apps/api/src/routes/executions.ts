import type { FastifyInstance } from "fastify";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import {
  createDb,
  executionSteps,
  executions,
  workflows,
} from "@repo/db";
import { env } from "../env.js";
import { enqueueExecution } from "../lib/queue.js";
import { requireAuth } from "../plugins/auth.js";

const db = createDb(env.databaseUrl);

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      value,
    )
  );
}

async function ownedWorkflowIds(userId: string): Promise<string[]> {
  const rows = await db
    .select({ id: workflows.id })
    .from(workflows)
    .where(eq(workflows.userId, userId));
  return rows.map((r) => r.id);
}

export async function executionRoutes(app: FastifyInstance) {
  app.get(
    "/executions",
    { preHandler: requireAuth },
    async (request, reply) => {
      const query = request.query as {
        workflowId?: string;
        limit?: string;
      };

      const limit = Math.min(Number(query.limit ?? 50) || 50, 100);
      const owned = await ownedWorkflowIds(request.user!.id);

      if (owned.length === 0) {
        return reply.send([]);
      }

      if (query.workflowId) {
        if (!isUuid(query.workflowId)) {
          return reply
            .status(400)
            .send({ error: "workflowId must be a valid uuid" });
        }
        if (!owned.includes(query.workflowId)) {
          return reply.status(404).send({ error: "workflow not found" });
        }

        const rows = await db
          .select()
          .from(executions)
          .where(eq(executions.workflowId, query.workflowId))
          .orderBy(desc(executions.startedAt))
          .limit(limit);

        return reply.send(rows);
      }

      const rows = await db
        .select()
        .from(executions)
        .where(inArray(executions.workflowId, owned))
        .orderBy(desc(executions.startedAt))
        .limit(limit);

      return reply.send(rows);
    },
  );

  app.get(
    "/executions/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [execution] = await db
        .select()
        .from(executions)
        .where(eq(executions.id, id))
        .limit(1);

      if (!execution) {
        return reply.status(404).send({ error: "execution not found" });
      }

      const [workflow] = await db
        .select({
          id: workflows.id,
          title: workflows.title,
          userId: workflows.userId,
        })
        .from(workflows)
        .where(eq(workflows.id, execution.workflowId))
        .limit(1);

      if (!workflow || workflow.userId !== request.user!.id) {
        return reply.status(404).send({ error: "execution not found" });
      }

      return reply.send({
        ...execution,
        workflow: { id: workflow.id, title: workflow.title },
      });
    },
  );

  app.get(
    "/executions/:id/steps",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [execution] = await db
        .select()
        .from(executions)
        .where(eq(executions.id, id))
        .limit(1);

      if (!execution) {
        return reply.status(404).send({ error: "execution not found" });
      }

      const [workflow] = await db
        .select({ userId: workflows.userId })
        .from(workflows)
        .where(eq(workflows.id, execution.workflowId))
        .limit(1);

      if (!workflow || workflow.userId !== request.user!.id) {
        return reply.status(404).send({ error: "execution not found" });
      }

      const steps = await db
        .select()
        .from(executionSteps)
        .where(eq(executionSteps.executionId, id))
        .orderBy(asc(executionSteps.stepId));

      return reply.send(steps);
    },
  );

  /** Re-queue a failed/success run with the original trigger payload (step 0). */
  app.post(
    "/executions/:id/rerun",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [execution] = await db
        .select()
        .from(executions)
        .where(eq(executions.id, id))
        .limit(1);

      if (!execution) {
        return reply.status(404).send({ error: "execution not found" });
      }

      const [workflow] = await db
        .select({
          id: workflows.id,
          userId: workflows.userId,
        })
        .from(workflows)
        .where(eq(workflows.id, execution.workflowId))
        .limit(1);

      if (!workflow || workflow.userId !== request.user!.id) {
        return reply.status(404).send({ error: "execution not found" });
      }

      const [firstStep] = await db
        .select()
        .from(executionSteps)
        .where(
          and(
            eq(executionSteps.executionId, id),
            eq(executionSteps.stepId, 0),
          ),
        )
        .limit(1);

      const triggerPayload = firstStep?.response ?? {};

      const [rerun] = await db
        .insert(executions)
        .values({
          workflowId: execution.workflowId,
          trigger: "rerun",
          status: "pending",
        })
        .returning();

      if (!rerun) {
        return reply.status(500).send({ error: "failed to create execution" });
      }

      await enqueueExecution(rerun.id, triggerPayload);

      return reply.status(202).send({
        executionId: rerun.id,
        status: rerun.status,
        workflowId: rerun.workflowId,
        sourceExecutionId: id,
      });
    },
  );
}
