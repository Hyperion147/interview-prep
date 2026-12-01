CREATE TYPE "public"."follow_up_category" AS ENUM('sales', 'operations', 'unclassified');--> statement-breakpoint
ALTER TABLE "follow_ups" ADD COLUMN "category" "follow_up_category" DEFAULT 'unclassified' NOT NULL;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD COLUMN "generation_key" text;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "proposal_revision" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "accepted_revision" integer;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "accepted_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "accepted_by_auth_user_id" uuid;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "created_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD COLUMN "updated_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
UPDATE "trip_workflow" SET "accepted_revision" = "proposal_revision" WHERE "stage" IN ('accepted', 'booked', 'paid');--> statement-breakpoint
CREATE INDEX "follow_ups_category_idx" ON "follow_ups" USING btree ("category");--> statement-breakpoint
CREATE UNIQUE INDEX "follow_ups_generation_key_unique" ON "follow_ups" USING btree ("generation_key");
