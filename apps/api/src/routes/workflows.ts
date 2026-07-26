import type { FastifyInstance } from "fastify";
import { and, desc, eq } from "drizzle-orm";
import { createDb, executions, workflows } from "@repo/db";
import { env } from "../env.js";
import { syncWorkflowSchedule } from "../lib/schedule-sync.js";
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

export async function workflowRoutes(app: FastifyInstance) {
  app.post(
    "/workflows",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = request.body as {
        title?: string;
        nodes?: unknown[];
        edges?: unknown[];
      };

      if (!body.title || typeof body.title !== "string") {
        return reply.status(400).send({ error: "title is required" });
      }

      const nodes = Array.isArray(body.nodes) ? body.nodes : [];
      const edges = Array.isArray(body.edges) ? body.edges : [];

      const [workflow] = await db
        .insert(workflows)
        .values({
          title: body.title,
          nodes,
          edges,
          userId: request.user!.id,
        })
        .returning();

      if (!workflow) {
        return reply.status(500).send({ error: "failed to create workflow" });
      }

      await syncWorkflowSchedule(workflow.id, nodes);

      return reply.status(201).send(workflow);
    },
  );

  app.get(
    "/workflows",
    { preHandler: requireAuth },
    async (request, reply) => {
      const rows = await db
        .select({
          id: workflows.id,
          title: workflows.title,
          userId: workflows.userId,
          createdAt: workflows.createdAt,
          updatedAt: workflows.updatedAt,
          nodeCount: workflows.nodes,
        })
        .from(workflows)
        .where(eq(workflows.userId, request.user!.id))
        .orderBy(desc(workflows.updatedAt));

      return reply.send(
        rows.map((row) => ({
          id: row.id,
          title: row.title,
          userId: row.userId,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          nodeCount: Array.isArray(row.nodeCount) ? row.nodeCount.length : 0,
        })),
      );
    },
  );

  app.get(
    "/workflows/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [workflow] = await db
        .select()
        .from(workflows)
        .where(
          and(eq(workflows.id, id), eq(workflows.userId, request.user!.id)),
        )
        .limit(1);

      if (!workflow) {
        return reply.status(404).send({ error: "workflow not found" });
      }

      return reply.send(workflow);
    },
  );

  app.patch(
    "/workflows/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const body = request.body as {
        title?: string;
        nodes?: unknown[];
        edges?: unknown[];
      };

      const patch: Partial<{
        title: string;
        nodes: unknown[];
        edges: unknown[];
        updatedAt: Date;
      }> = { updatedAt: new Date() };

      if (body.title !== undefined) {
        if (typeof body.title !== "string" || !body.title.trim()) {
          return reply
            .status(400)
            .send({ error: "title must be a non-empty string" });
        }
        patch.title = body.title;
      }
      if (body.nodes !== undefined) {
        if (!Array.isArray(body.nodes)) {
          return reply.status(400).send({ error: "nodes must be an array" });
        }
        patch.nodes = body.nodes;
      }
      if (body.edges !== undefined) {
        if (!Array.isArray(body.edges)) {
          return reply.status(400).send({ error: "edges must be an array" });
        }
        patch.edges = body.edges;
      }

      const [existing] = await db
        .select({ id: workflows.id })
        .from(workflows)
        .where(
          and(eq(workflows.id, id), eq(workflows.userId, request.user!.id)),
        )
        .limit(1);

      if (!existing) {
        return reply.status(404).send({ error: "workflow not found" });
      }

      const [workflow] = await db
        .update(workflows)
        .set(patch)
        .where(eq(workflows.id, id))
        .returning();

      if (!workflow) {
        return reply.status(404).send({ error: "workflow not found" });
      }

      if (body.nodes !== undefined) {
        await syncWorkflowSchedule(workflow.id, body.nodes);
      }

      return reply.send(workflow);
    },
  );

  app.delete(
    "/workflows/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [row] = await db
        .delete(workflows)
        .where(
          and(eq(workflows.id, id), eq(workflows.userId, request.user!.id)),
        )
        .returning({ id: workflows.id });

      if (!row) {
        return reply.status(404).send({ error: "workflow not found" });
      }

      return reply.status(204).send();
    },
  );

  /** Recent executions for a workflow (owner only) */
  app.get(
    "/workflows/:id/executions",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [workflow] = await db
        .select({ id: workflows.id })
        .from(workflows)
        .where(
          and(eq(workflows.id, id), eq(workflows.userId, request.user!.id)),
        )
        .limit(1);

      if (!workflow) {
        return reply.status(404).send({ error: "workflow not found" });
      }

      const rows = await db
        .select()
        .from(executions)
        .where(eq(executions.workflowId, id))
        .orderBy(desc(executions.startedAt))
        .limit(20);

      return reply.send(rows);
    },
  );
}
