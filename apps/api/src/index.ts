import Fastify from "fastify";
import cors from "@fastify/cors";
import { env } from "./env.js";
import { closeQueue } from "./lib/queue.js";
import { attachUser } from "./plugins/auth.js";
import { authRoutes } from "./routes/auth.js";
import { workflowRoutes } from "./routes/workflows.js";
import { credentialRoutes } from "./routes/credentials.js";
import { webhookRoutes } from "./routes/webhook.js";
import { executionRoutes } from "./routes/executions.js";

const app = Fastify({ logger: true });

await app.register(cors, {
  origin: true,
  methods: ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  allowedHeaders: ["Content-Type", "Authorization"],
});

app.decorateRequest("user", null);
app.addHook("onRequest", attachUser);

app.get("/health", async () => ({
  status: "ok",
  service: "api",
}));

await app.register(authRoutes);
await app.register(workflowRoutes);
await app.register(credentialRoutes);
await app.register(webhookRoutes);
await app.register(executionRoutes);

async function main() {
  await app.listen({ port: env.port, host: "0.0.0.0" });
}

const shutdown = async () => {
  await app.close();
  await closeQueue();
  process.exit(0);
};

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
