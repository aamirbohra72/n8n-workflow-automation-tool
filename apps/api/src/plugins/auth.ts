import type { FastifyReply, FastifyRequest } from "fastify";
import { verifyToken, type AuthUser } from "../lib/auth.js";

declare module "fastify" {
  interface FastifyRequest {
    user: AuthUser | null;
  }
}

export async function requireAuth(
  request: FastifyRequest,
  reply: FastifyReply,
) {
  if (!request.user) {
    return reply.status(401).send({ error: "unauthorized" });
  }
}

export async function attachUser(request: FastifyRequest) {
  request.user = null;
  const header = request.headers.authorization;
  if (!header?.startsWith("Bearer ")) return;
  try {
    const payload = await verifyToken(header.slice(7));
    request.user = {
      id: payload.sub,
      email: payload.email,
      name: null,
    };
  } catch {
    request.user = null;
  }
}
