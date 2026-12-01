ALTER TYPE "public"."package_status" ADD VALUE 'retired';--> statement-breakpoint
ALTER TABLE "crm_automation_settings" ALTER COLUMN "whatsapp_auto_reply_enabled" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "lead_automation" ALTER COLUMN "auto_reply_enabled" SET DEFAULT false;--> statement-breakpoint
ALTER TABLE "travel_packages" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "travel_packages" ADD COLUMN "retired_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "travel_packages" ADD COLUMN "retirement_reason" text;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD COLUMN "created_by_auth_user_id" uuid;