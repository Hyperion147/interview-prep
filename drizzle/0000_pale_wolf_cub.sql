CREATE TYPE "public"."account_status" AS ENUM('invited', 'active', 'suspended');--> statement-breakpoint
CREATE TYPE "public"."app_role" AS ENUM('user', 'admin', 'agent');--> statement-breakpoint
CREATE TYPE "public"."follow_up_channel" AS ENUM('call', 'email', 'whatsapp', 'meeting');--> statement-breakpoint
CREATE TYPE "public"."follow_up_priority" AS ENUM('low', 'medium', 'high');--> statement-breakpoint
CREATE TYPE "public"."follow_up_status" AS ENUM('scheduled', 'completed', 'cancelled', 'missed');--> statement-breakpoint
CREATE TYPE "public"."lead_source" AS ENUM('website', 'referral', 'social_media', 'walk_in', 'phone', 'other');--> statement-breakpoint
CREATE TYPE "public"."lead_status" AS ENUM('new', 'contacted', 'qualified', 'proposal_sent', 'won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."package_category" AS ENUM('domestic', 'international');--> statement-breakpoint
CREATE TYPE "public"."package_status" AS ENUM('draft', 'active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."traveler_document_status" AS ENUM('requested', 'uploaded', 'approved', 'rejected', 'expired');--> statement-breakpoint
CREATE TYPE "public"."traveler_group_status" AS ENUM('prospect', 'active', 'completed', 'cancelled');--> statement-breakpoint
CREATE TYPE "public"."visa_checklist_status" AS ENUM('missing', 'uploaded', 'under_review', 'approved', 'rejected', 'not_required');--> statement-breakpoint
CREATE TYPE "public"."document_status" AS ENUM('pending', 'partial', 'submitted', 'verified');--> statement-breakpoint
CREATE TYPE "public"."visa_status" AS ENUM('draft', 'processed', 'published');--> statement-breakpoint
CREATE TYPE "public"."inbox_status" AS ENUM('open', 'done');--> statement-breakpoint
CREATE TYPE "public"."lead_activity_kind" AS ENUM('note', 'ai_summary', 'stage_change', 'assignment');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_direction" AS ENUM('inbound', 'outbound');--> statement-breakpoint
CREATE TYPE "public"."whatsapp_message_status" AS ENUM('received', 'queued', 'sent', 'delivered', 'read', 'failed');--> statement-breakpoint
CREATE TABLE "admins" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" uuid,
	"email" varchar(254) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"role" "app_role" DEFAULT 'admin' NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "admins_auth_user_id_unique" UNIQUE("auth_user_id")
);
--> statement-breakpoint
ALTER TABLE "admins" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "agents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" uuid,
	"created_by_admin_id" uuid,
	"email" varchar(254) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"phone" varchar(30),
	"role" "app_role" DEFAULT 'agent' NOT NULL,
	"status" "account_status" DEFAULT 'invited' NOT NULL,
	"permissions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "agents_auth_user_id_unique" UNIQUE("auth_user_id")
);
--> statement-breakpoint
ALTER TABLE "agents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" varchar(254) NOT NULL,
	"full_name" varchar(160),
	"avatar_url" varchar(500),
	"role" "app_role" DEFAULT 'user' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "chatbot_daily_usage" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identity_key" varchar(180) NOT NULL,
	"device_id" uuid NOT NULL,
	"auth_user_id" uuid,
	"usage_date" date NOT NULL,
	"request_count" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "follow_ups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid,
	"title" text NOT NULL,
	"scheduled_at" timestamp with time zone NOT NULL,
	"status" "follow_up_status" DEFAULT 'scheduled' NOT NULL,
	"channel" "follow_up_channel" DEFAULT 'call' NOT NULL,
	"priority" "follow_up_priority" DEFAULT 'medium' NOT NULL,
	"notes" text,
	"outcome" text,
	"completed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "leads" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"email" varchar(254) NOT NULL,
	"phone" varchar(30) NOT NULL,
	"destination" varchar(120) NOT NULL,
	"status" "lead_status" DEFAULT 'new' NOT NULL,
	"source" "lead_source" DEFAULT 'website' NOT NULL,
	"travelers" integer DEFAULT 1 NOT NULL,
	"estimated_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"next_follow_up_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "travel_packages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(180) NOT NULL,
	"category" "package_category" NOT NULL,
	"country" varchar(120) NOT NULL,
	"state" varchar(120) NOT NULL,
	"city" varchar(120) NOT NULL,
	"description" text NOT NULL,
	"region" varchar(120) DEFAULT 'India' NOT NULL,
	"location_label" varchar(180) DEFAULT '' NOT NULL,
	"image_url" varchar(600) DEFAULT 'https://images.unsplash.com/photo-1506461883276-594a12b11cf3?q=80&w=1200' NOT NULL,
	"hotel" varchar(180) DEFAULT 'Premium accommodation' NOT NULL,
	"rating" numeric(2, 1) DEFAULT '4.5' NOT NULL,
	"features" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"duration_days" integer NOT NULL,
	"duration_nights" integer NOT NULL,
	"price" numeric(12, 2) NOT NULL,
	"status" "package_status" DEFAULT 'draft' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "traveler_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"traveler_id" uuid NOT NULL,
	"type" varchar(100) NOT NULL,
	"label" varchar(180) NOT NULL,
	"status" "traveler_document_status" DEFAULT 'requested' NOT NULL,
	"storage_path" text,
	"expires_at" date,
	"rejection_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "traveler_documents" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "traveler_groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid,
	"name" varchar(180) NOT NULL,
	"customer_email" varchar(254) NOT NULL,
	"status" "traveler_group_status" DEFAULT 'prospect' NOT NULL,
	"assigned_agent_id" uuid,
	"emergency_contact" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "traveler_groups" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "travelers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"email" varchar(254),
	"phone" varchar(30),
	"relationship" varchar(60) DEFAULT 'traveler' NOT NULL,
	"date_of_birth" date,
	"nationality" varchar(100),
	"passport_last4" varchar(4),
	"passport_country" varchar(100),
	"passport_expiry" date,
	"preferences" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "travelers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "visa_checklist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"visa_application_id" uuid NOT NULL,
	"traveler_id" uuid,
	"label" varchar(180) NOT NULL,
	"required" boolean DEFAULT true NOT NULL,
	"status" "visa_checklist_status" DEFAULT 'missing' NOT NULL,
	"storage_path" text,
	"rejection_reason" text,
	"due_at" timestamp with time zone,
	"reviewed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "visa_checklist_items" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "trip_workflow" (
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"customer_email" text NOT NULL,
	"itinerary" text NOT NULL,
	"total" integer NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"stage" text NOT NULL,
	"reminder_id" uuid
);
--> statement-breakpoint
ALTER TABLE "trip_workflow" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "visa_applications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"applicant_name" varchar(160) NOT NULL,
	"email" varchar(254) NOT NULL,
	"phone" varchar(30) NOT NULL,
	"passport_number" varchar(40) NOT NULL,
	"destination_country" varchar(120) NOT NULL,
	"visa_type" varchar(100) NOT NULL,
	"status" "visa_status" DEFAULT 'draft' NOT NULL,
	"document_status" "document_status" DEFAULT 'pending' NOT NULL,
	"progress" integer DEFAULT 0 NOT NULL,
	"application_value" numeric(12, 2) DEFAULT '0' NOT NULL,
	"notes" text,
	"submitted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "crm_automation_settings" (
	"id" text PRIMARY KEY DEFAULT 'default' NOT NULL,
	"whatsapp_auto_reply_enabled" boolean DEFAULT true NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "crm_automation_settings" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lead_activities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"kind" "lead_activity_kind" NOT NULL,
	"body" text NOT NULL,
	"metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_activities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lead_ai_insight_history" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"lead_id" uuid NOT NULL,
	"summary" text NOT NULL,
	"intent" text NOT NULL,
	"sentiment" text NOT NULL,
	"priority" text NOT NULL,
	"missing_details" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"suggested_reply" text NOT NULL,
	"edited_reply" text,
	"extracted_details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"lead_score" integer DEFAULT 0 NOT NULL,
	"score_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"model" text NOT NULL,
	"prompt_version" text NOT NULL,
	"accepted_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_ai_insight_history" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "lead_automation" (
	"lead_id" uuid PRIMARY KEY NOT NULL,
	"auto_reply_enabled" boolean DEFAULT true NOT NULL,
	"handoff_required" boolean DEFAULT false NOT NULL,
	"summary" text,
	"intent" text,
	"sentiment" text,
	"priority" text,
	"missing_details" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"suggested_reply" text,
	"extracted_details" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"inbox_status" "inbox_status" DEFAULT 'open' NOT NULL,
	"important" boolean DEFAULT false NOT NULL,
	"assigned_agent_id" uuid,
	"lead_score" integer DEFAULT 0 NOT NULL,
	"score_reasons" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"prompt_version" text,
	"model" text,
	"last_inbound_at" timestamp with time zone,
	"last_outbound_at" timestamp with time zone,
	"summarized_at" timestamp with time zone,
	"last_viewed_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "lead_automation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "whatsapp_events" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" uuid,
	"status" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "whatsapp_events" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "whatsapp_messages" (
	"id" text PRIMARY KEY NOT NULL,
	"lead_id" uuid NOT NULL,
	"direction" "whatsapp_direction" NOT NULL,
	"status" "whatsapp_message_status" NOT NULL,
	"body" text NOT NULL,
	"error" text,
	"provider_timestamp" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "agents" ADD CONSTRAINT "agents_created_by_admin_id_admins_id_fk" FOREIGN KEY ("created_by_admin_id") REFERENCES "public"."admins"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "follow_ups" ADD CONSTRAINT "follow_ups_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traveler_documents" ADD CONSTRAINT "traveler_documents_traveler_id_travelers_id_fk" FOREIGN KEY ("traveler_id") REFERENCES "public"."travelers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traveler_groups" ADD CONSTRAINT "traveler_groups_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traveler_groups" ADD CONSTRAINT "traveler_groups_assigned_agent_id_agents_id_fk" FOREIGN KEY ("assigned_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "travelers" ADD CONSTRAINT "travelers_group_id_traveler_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."traveler_groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_checklist_items" ADD CONSTRAINT "visa_checklist_items_visa_application_id_visa_applications_id_fk" FOREIGN KEY ("visa_application_id") REFERENCES "public"."visa_applications"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_checklist_items" ADD CONSTRAINT "visa_checklist_items_traveler_id_travelers_id_fk" FOREIGN KEY ("traveler_id") REFERENCES "public"."travelers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "trip_workflow" ADD CONSTRAINT "trip_workflow_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_activities" ADD CONSTRAINT "lead_activities_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_ai_insight_history" ADD CONSTRAINT "lead_ai_insight_history_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_automation" ADD CONSTRAINT "lead_automation_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "lead_automation" ADD CONSTRAINT "lead_automation_assigned_agent_id_agents_id_fk" FOREIGN KEY ("assigned_agent_id") REFERENCES "public"."agents"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_events" ADD CONSTRAINT "whatsapp_events_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "whatsapp_messages" ADD CONSTRAINT "whatsapp_messages_lead_id_leads_id_fk" FOREIGN KEY ("lead_id") REFERENCES "public"."leads"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "admins_email_idx" ON "admins" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "agents_email_idx" ON "agents" USING btree ("email");--> statement-breakpoint
CREATE INDEX "agents_status_idx" ON "agents" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "users_email_idx" ON "users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "chatbot_usage_identity_date_idx" ON "chatbot_daily_usage" USING btree ("identity_key","usage_date");--> statement-breakpoint
CREATE INDEX "chatbot_usage_device_idx" ON "chatbot_daily_usage" USING btree ("device_id");--> statement-breakpoint
CREATE INDEX "chatbot_usage_user_idx" ON "chatbot_daily_usage" USING btree ("auth_user_id");--> statement-breakpoint
CREATE INDEX "follow_ups_lead_idx" ON "follow_ups" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "follow_ups_scheduled_idx" ON "follow_ups" USING btree ("scheduled_at");--> statement-breakpoint
CREATE INDEX "follow_ups_status_idx" ON "follow_ups" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leads_status_idx" ON "leads" USING btree ("status");--> statement-breakpoint
CREATE INDEX "leads_email_idx" ON "leads" USING btree ("email");--> statement-breakpoint
CREATE INDEX "leads_created_at_idx" ON "leads" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "leads_follow_up_idx" ON "leads" USING btree ("next_follow_up_at");--> statement-breakpoint
CREATE INDEX "packages_category_idx" ON "travel_packages" USING btree ("category");--> statement-breakpoint
CREATE INDEX "packages_location_idx" ON "travel_packages" USING btree ("country","state","city");--> statement-breakpoint
CREATE INDEX "packages_status_idx" ON "travel_packages" USING btree ("status");--> statement-breakpoint
CREATE INDEX "traveler_documents_traveler_idx" ON "traveler_documents" USING btree ("traveler_id");--> statement-breakpoint
CREATE INDEX "traveler_groups_email_idx" ON "traveler_groups" USING btree ("customer_email");--> statement-breakpoint
CREATE INDEX "traveler_groups_lead_idx" ON "traveler_groups" USING btree ("lead_id");--> statement-breakpoint
CREATE INDEX "travelers_group_idx" ON "travelers" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "visa_checklist_application_idx" ON "visa_checklist_items" USING btree ("visa_application_id");--> statement-breakpoint
CREATE INDEX "visa_status_idx" ON "visa_applications" USING btree ("status");--> statement-breakpoint
CREATE INDEX "visa_document_status_idx" ON "visa_applications" USING btree ("document_status");--> statement-breakpoint
CREATE INDEX "visa_passport_idx" ON "visa_applications" USING btree ("passport_number");--> statement-breakpoint
CREATE INDEX "visa_created_at_idx" ON "visa_applications" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "lead_activities_lead_idx" ON "lead_activities" USING btree ("lead_id","created_at");--> statement-breakpoint
CREATE INDEX "lead_ai_history_lead_idx" ON "lead_ai_insight_history" USING btree ("lead_id","created_at");--> statement-breakpoint
CREATE INDEX "whatsapp_messages_lead_idx" ON "whatsapp_messages" USING btree ("lead_id","created_at");--> statement-breakpoint
CREATE INDEX "whatsapp_messages_status_idx" ON "whatsapp_messages" USING btree ("status");