CREATE TYPE "public"."customer_contact_status" AS ENUM('active', 'retired');--> statement-breakpoint
CREATE TYPE "public"."customer_contact_type" AS ENUM('email', 'phone');--> statement-breakpoint
CREATE TYPE "public"."contact_verification_source" AS ENUM('observed', 'user_supplied', 'provider', 'staff', 'auth_claim');--> statement-breakpoint
CREATE TYPE "public"."contact_verification_status" AS ENUM('unverified', 'verified');--> statement-breakpoint
CREATE TYPE "public"."customer_creation_source" AS ENUM('staff', 'enquiry', 'registration', 'migration');--> statement-breakpoint
CREATE TYPE "public"."customer_identity_link_status" AS ENUM('active', 'revoked');--> statement-breakpoint
CREATE TYPE "public"."customer_identity_provider" AS ENUM('supabase');--> statement-breakpoint
CREATE TYPE "public"."customer_status" AS ENUM('active', 'archived');--> statement-breakpoint
CREATE TABLE "customer_auth_identities" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"provider" "customer_identity_provider" DEFAULT 'supabase' NOT NULL,
	"provider_subject" varchar(160) NOT NULL,
	"status" "customer_identity_link_status" DEFAULT 'active' NOT NULL,
	"verification_source" "contact_verification_source" NOT NULL,
	"linked_by_auth_user_id" uuid,
	"linked_at" timestamp with time zone DEFAULT now() NOT NULL,
	"revoked_at" timestamp with time zone,
	"revocation_reason" text
);
--> statement-breakpoint
ALTER TABLE "customer_auth_identities" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customer_contact_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"customer_id" uuid NOT NULL,
	"type" "customer_contact_type" NOT NULL,
	"normalized_value" varchar(320) NOT NULL,
	"display_value" varchar(320) NOT NULL,
	"status" "customer_contact_status" DEFAULT 'active' NOT NULL,
	"verification_status" "contact_verification_status" DEFAULT 'unverified' NOT NULL,
	"verification_source" "contact_verification_source" NOT NULL,
	"verified_at" timestamp with time zone,
	"is_primary" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customer_contact_points" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "customers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"display_name" varchar(160) NOT NULL,
	"status" "customer_status" DEFAULT 'active' NOT NULL,
	"creation_source" "customer_creation_source" NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"archived_at" timestamp with time zone,
	"archive_reason" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "customers" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "leads" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "traveler_groups" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "visa_applications" ADD COLUMN "customer_id" uuid;--> statement-breakpoint
ALTER TABLE "customer_auth_identities" ADD CONSTRAINT "customer_auth_identities_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "customer_contact_points" ADD CONSTRAINT "customer_contact_points_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "customer_auth_customer_idx" ON "customer_auth_identities" USING btree ("customer_id","status");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_auth_active_subject_uq" ON "customer_auth_identities" USING btree ("provider","provider_subject") WHERE "customer_auth_identities"."status" = 'active';--> statement-breakpoint
CREATE INDEX "customer_contacts_customer_idx" ON "customer_contact_points" USING btree ("customer_id","status");--> statement-breakpoint
CREATE INDEX "customer_contacts_lookup_idx" ON "customer_contact_points" USING btree ("type","normalized_value","status");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_contacts_value_per_customer_uq" ON "customer_contact_points" USING btree ("customer_id","type","normalized_value");--> statement-breakpoint
CREATE UNIQUE INDEX "customer_contacts_one_primary_uq" ON "customer_contact_points" USING btree ("customer_id","type") WHERE "customer_contact_points"."status" = 'active' and "customer_contact_points"."is_primary" = true;--> statement-breakpoint
CREATE INDEX "customers_status_idx" ON "customers" USING btree ("status");--> statement-breakpoint
CREATE INDEX "customers_created_at_idx" ON "customers" USING btree ("created_at");--> statement-breakpoint
ALTER TABLE "leads" ADD CONSTRAINT "leads_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "traveler_groups" ADD CONSTRAINT "traveler_groups_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visa_applications" ADD CONSTRAINT "visa_applications_customer_id_customers_id_fk" FOREIGN KEY ("customer_id") REFERENCES "public"."customers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "leads_customer_idx" ON "leads" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "traveler_groups_customer_idx" ON "traveler_groups" USING btree ("customer_id");--> statement-breakpoint
CREATE INDEX "visa_customer_idx" ON "visa_applications" USING btree ("customer_id");