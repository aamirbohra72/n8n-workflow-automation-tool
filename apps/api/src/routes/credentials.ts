import type { FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { createDb, credentials } from "@repo/db";
import { env } from "../env.js";
import { decryptJson, encryptJson } from "../lib/crypto.js";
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

function toPublic(
  row: typeof credentials.$inferSelect,
  includeData: boolean,
) {
  const base = {
    id: row.id,
    type: row.type,
    name: row.name,
    userId: row.userId,
    createdAt: row.createdAt,
  };

  if (!includeData) {
    return base;
  }

  return {
    ...base,
    data: decryptJson(row.encryptedData, env.credentialsEncryptionKey),
  };
}

export async function credentialRoutes(app: FastifyInstance) {
  app.post(
    "/credentials",
    { preHandler: requireAuth },
    async (request, reply) => {
      const body = request.body as {
        type?: string;
        name?: string;
        data?: unknown;
      };

      if (!body.type || typeof body.type !== "string") {
        return reply.status(400).send({ error: "type is required" });
      }
      if (body.data === undefined || body.data === null) {
        return reply.status(400).send({ error: "data is required" });
      }

      const encryptedData = encryptJson(
        body.data,
        env.credentialsEncryptionKey,
      );

      const [row] = await db
        .insert(credentials)
        .values({
          type: body.type,
          name: typeof body.name === "string" ? body.name : null,
          userId: request.user!.id,
          encryptedData,
        })
        .returning();

      if (!row) {
        return reply.status(500).send({ error: "failed to create credential" });
      }

      return reply.status(201).send(toPublic(row, false));
    },
  );

  app.get(
    "/credentials",
    { preHandler: requireAuth },
    async (request, reply) => {
      const query = request.query as { type?: string };

      const rows =
        query.type != null
          ? await db
              .select()
              .from(credentials)
              .where(
                and(
                  eq(credentials.userId, request.user!.id),
                  eq(credentials.type, query.type),
                ),
              )
          : await db
              .select()
              .from(credentials)
              .where(eq(credentials.userId, request.user!.id));

      return reply.send(rows.map((row) => toPublic(row, false)));
    },
  );

  app.get(
    "/credentials/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [row] = await db
        .select()
        .from(credentials)
        .where(
          and(
            eq(credentials.id, id),
            eq(credentials.userId, request.user!.id),
          ),
        )
        .limit(1);

      if (!row) {
        return reply.status(404).send({ error: "credential not found" });
      }

      return reply.send(toPublic(row, true));
    },
  );

  app.patch(
    "/credentials/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const body = request.body as {
        type?: string;
        name?: string;
        data?: unknown;
      };
      const patch: Partial<{
        type: string;
        name: string | null;
        encryptedData: string;
      }> = {};

      if (body.type !== undefined) {
        if (typeof body.type !== "string" || !body.type.trim()) {
          return reply
            .status(400)
            .send({ error: "type must be a non-empty string" });
        }
        patch.type = body.type;
      }
      if (body.name !== undefined) {
        patch.name = typeof body.name === "string" ? body.name : null;
      }
      if (body.data !== undefined) {
        patch.encryptedData = encryptJson(
          body.data,
          env.credentialsEncryptionKey,
        );
      }

      if (Object.keys(patch).length === 0) {
        return reply.status(400).send({ error: "no fields to update" });
      }

      const [row] = await db
        .update(credentials)
        .set(patch)
        .where(
          and(
            eq(credentials.id, id),
            eq(credentials.userId, request.user!.id),
          ),
        )
        .returning();

      if (!row) {
        return reply.status(404).send({ error: "credential not found" });
      }

      return reply.send(toPublic(row, false));
    },
  );

  app.delete(
    "/credentials/:id",
    { preHandler: requireAuth },
    async (request, reply) => {
      const { id } = request.params as { id: string };
      if (!isUuid(id)) {
        return reply.status(400).send({ error: "id must be a valid uuid" });
      }

      const [row] = await db
        .delete(credentials)
        .where(
          and(
            eq(credentials.id, id),
            eq(credentials.userId, request.user!.id),
          ),
        )
        .returning();

      if (!row) {
        return reply.status(404).send({ error: "credential not found" });
      }

      return reply.status(204).send();
    },
  );
}
