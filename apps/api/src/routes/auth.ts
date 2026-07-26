import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { createDb, users } from "@repo/db";
import { env } from "../env.js";
import {
  hashPassword,
  signToken,
  toPublicUser,
  verifyPassword,
} from "../lib/auth.js";
import { requireAuth } from "../plugins/auth.js";

const db = createDb(env.databaseUrl);

function isEmail(value: unknown): value is string {
  return typeof value === "string" && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export async function authRoutes(app: FastifyInstance) {
  app.post("/auth/register", async (request, reply) => {
    const body = request.body as {
      email?: string;
      password?: string;
      name?: string;
    };

    if (!isEmail(body.email)) {
      return reply.status(400).send({ error: "valid email is required" });
    }
    if (typeof body.password !== "string" || body.password.length < 6) {
      return reply
        .status(400)
        .send({ error: "password must be at least 6 characters" });
    }

    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, body.email.toLowerCase()))
      .limit(1);

    if (existing[0]) {
      return reply.status(409).send({ error: "email already registered" });
    }

    const passwordHash = await hashPassword(body.password);
    const [user] = await db
      .insert(users)
      .values({
        email: body.email.toLowerCase(),
        passwordHash,
        name: typeof body.name === "string" ? body.name : null,
      })
      .returning();

    if (!user) {
      return reply.status(500).send({ error: "failed to create user" });
    }

    const publicUser = toPublicUser(user);
    const token = await signToken(publicUser);
    return reply.status(201).send({ token, user: publicUser });
  });

  app.post("/auth/login", async (request, reply) => {
    const body = request.body as { email?: string; password?: string };

    if (!isEmail(body.email) || typeof body.password !== "string") {
      return reply.status(400).send({ error: "email and password required" });
    }

    const [user] = await db
      .select()
      .from(users)
      .where(eq(users.email, body.email.toLowerCase()))
      .limit(1);

    if (!user) {
      return reply.status(401).send({ error: "invalid credentials" });
    }

    const ok = await verifyPassword(body.password, user.passwordHash);
    if (!ok) {
      return reply.status(401).send({ error: "invalid credentials" });
    }

    const publicUser = toPublicUser(user);
    const token = await signToken(publicUser);
    return reply.send({ token, user: publicUser });
  });

  app.get("/auth/me", { preHandler: requireAuth }, async (request, reply) => {
    const [user] = await db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
      })
      .from(users)
      .where(eq(users.id, request.user!.id))
      .limit(1);

    if (!user) {
      return reply.status(401).send({ error: "unauthorized" });
    }

    return reply.send({ user: toPublicUser(user) });
  });
}
