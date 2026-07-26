import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
  vector,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name"),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const workflows = pgTable("workflows", {
  id: uuid("id").defaultRandom().primaryKey(),
  title: text("title").notNull(),
  nodes: jsonb("nodes").notNull().$type<unknown[]>().default([]),
  edges: jsonb("edges").notNull().$type<unknown[]>().default([]),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const credentials = pgTable("credentials", {
  id: uuid("id").defaultRandom().primaryKey(),
  type: text("type").notNull(),
  name: text("name"),
  encryptedData: text("encrypted_data").notNull(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const executions = pgTable("executions", {
  id: uuid("id").defaultRandom().primaryKey(),
  workflowId: uuid("workflow_id")
    .notNull()
    .references(() => workflows.id, { onDelete: "cascade" }),
  startedAt: timestamp("started_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
  trigger: text("trigger").notNull(),
  status: text("status").notNull().default("pending"),
});

export const executionSteps = pgTable("execution_steps", {
  id: uuid("id").defaultRandom().primaryKey(),
  executionId: uuid("execution_id")
    .notNull()
    .references(() => executions.id, { onDelete: "cascade" }),
  stepId: integer("step_id").notNull(),
  nodeId: text("node_id").notNull(),
  response: jsonb("response").$type<Record<string, unknown> | null>(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .defaultNow()
    .notNull(),
});

/** Cron schedules derived from schedule_trigger nodes */
export const workflowSchedules = pgTable(
  "workflow_schedules",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    workflowId: uuid("workflow_id")
      .notNull()
      .references(() => workflows.id, { onDelete: "cascade" })
      .unique(),
    cron: text("cron").notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    enabled: boolean("enabled").notNull().default(true),
    nextRunAt: timestamp("next_run_at", { withTimezone: true }),
    lastRunAt: timestamp("last_run_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("workflow_schedules_next_run_idx").on(table.nextRunAt)],
);

/** RAG / vector memory — Mistral mistral-embed = 1024 dims */
export const VECTOR_EMBEDDING_DIMS = 1024;

export const vectorMemories = pgTable(
  "vector_memories",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    collection: text("collection").notNull().default("default"),
    content: text("content").notNull(),
    embedding: vector("embedding", {
      dimensions: VECTOR_EMBEDDING_DIMS,
    }).notNull(),
    metadata: jsonb("metadata").$type<Record<string, unknown>>().default({}),
    userId: uuid("user_id"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [index("vector_memories_collection_idx").on(table.collection)],
);

export const usersRelations = relations(users, ({ many }) => ({
  workflows: many(workflows),
  credentials: many(credentials),
}));

export const workflowsRelations = relations(workflows, ({ one, many }) => ({
  user: one(users, {
    fields: [workflows.userId],
    references: [users.id],
  }),
  executions: many(executions),
  schedule: one(workflowSchedules),
}));

export const executionsRelations = relations(executions, ({ one, many }) => ({
  workflow: one(workflows, {
    fields: [executions.workflowId],
    references: [workflows.id],
  }),
  steps: many(executionSteps),
}));

export const executionStepsRelations = relations(executionSteps, ({ one }) => ({
  execution: one(executions, {
    fields: [executionSteps.executionId],
    references: [executions.id],
  }),
}));

export const workflowSchedulesRelations = relations(
  workflowSchedules,
  ({ one }) => ({
    workflow: one(workflows, {
      fields: [workflowSchedules.workflowId],
      references: [workflows.id],
    }),
  }),
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Workflow = typeof workflows.$inferSelect;
export type NewWorkflow = typeof workflows.$inferInsert;
export type Credential = typeof credentials.$inferSelect;
export type NewCredential = typeof credentials.$inferInsert;
export type Execution = typeof executions.$inferSelect;
export type NewExecution = typeof executions.$inferInsert;
export type ExecutionStep = typeof executionSteps.$inferSelect;
export type NewExecutionStep = typeof executionSteps.$inferInsert;
export type WorkflowSchedule = typeof workflowSchedules.$inferSelect;
export type VectorMemory = typeof vectorMemories.$inferSelect;
export type NewVectorMemory = typeof vectorMemories.$inferInsert;

export const EXECUTION_STATUSES = [
  "pending",
  "running",
  "success",
  "failed",
] as const;
export type ExecutionStatus = (typeof EXECUTION_STATUSES)[number];
