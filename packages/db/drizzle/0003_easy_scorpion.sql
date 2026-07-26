CREATE TABLE IF NOT EXISTS "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"name" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
INSERT INTO "users" ("id", "email", "password_hash", "name")
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'demo@n8n.local',
  '$2b$10$Wu4XBYO.fksb3hvV0tOHwu9gkFF8CmdAMOuN0D3lQ8JZs.3k/kHua',
  'Demo User'
)
ON CONFLICT ("id") DO NOTHING;
--> statement-breakpoint
UPDATE "users" SET
  "email" = 'demo@n8n.local',
  "password_hash" = '$2b$10$Wu4XBYO.fksb3hvV0tOHwu9gkFF8CmdAMOuN0D3lQ8JZs.3k/kHua',
  "name" = 'Demo User'
WHERE "id" = '11111111-1111-4111-8111-111111111111';
--> statement-breakpoint
UPDATE "workflows" SET "user_id" = '11111111-1111-4111-8111-111111111111'
WHERE "user_id" NOT IN (SELECT "id" FROM "users");
--> statement-breakpoint
UPDATE "credentials" SET "user_id" = '11111111-1111-4111-8111-111111111111'
WHERE "user_id" NOT IN (SELECT "id" FROM "users");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "workflow_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"workflow_id" uuid NOT NULL,
	"cron" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"next_run_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "workflow_schedules_workflow_id_unique" UNIQUE("workflow_id")
);
--> statement-breakpoint
ALTER TABLE "credentials" ADD COLUMN IF NOT EXISTS "name" text;
--> statement-breakpoint
ALTER TABLE "workflows" ADD COLUMN IF NOT EXISTS "updated_at" timestamp with time zone DEFAULT now() NOT NULL;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "workflow_schedules" ADD CONSTRAINT "workflow_schedules_workflow_id_workflows_id_fk" FOREIGN KEY ("workflow_id") REFERENCES "public"."workflows"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "workflow_schedules_next_run_idx" ON "workflow_schedules" USING btree ("next_run_at");
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "credentials" ADD CONSTRAINT "credentials_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
--> statement-breakpoint
DO $$ BEGIN
 ALTER TABLE "workflows" ADD CONSTRAINT "workflows_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION
 WHEN duplicate_object THEN null;
END $$;
