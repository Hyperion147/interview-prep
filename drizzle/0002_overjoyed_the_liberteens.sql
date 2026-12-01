ALTER TYPE "public"."visa_status" ADD VALUE 'document_collection';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'internal_review';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'ready_for_submission';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'submitted';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'awaiting_decision';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'approved';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'rejected';--> statement-breakpoint
ALTER TYPE "public"."visa_status" ADD VALUE 'completed';--> statement-breakpoint
ALTER TABLE "traveler_documents" ADD COLUMN "reviewed_by_auth_user_id" uuid;--> statement-breakpoint
ALTER TABLE "traveler_documents" ADD COLUMN "reviewed_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "traveler_documents" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_checklist_items" ADD COLUMN "reviewed_by_auth_user_id" uuid;--> statement-breakpoint
ALTER TABLE "visa_checklist_items" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "visa_applications" ADD COLUMN "customer_visible" boolean DEFAULT false NOT NULL;--> statement-breakpoint
UPDATE "visa_applications" SET "customer_visible" = true WHERE "status" = 'published';--> statement-breakpoint
ALTER TABLE "visa_applications" ADD COLUMN "version" integer DEFAULT 1 NOT NULL;
