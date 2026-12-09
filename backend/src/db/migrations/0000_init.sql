CREATE SCHEMA "app";
--> statement-breakpoint
CREATE TYPE "app"."alert_type" AS ENUM('reading_threshold', 'problem_flagged', 'unusual_flow', 'overloaded_mode', 'operator_unavailable', 'device_not_synced', 'placard_override', 'outside_geofence', 'sync_conflict', 'reporting_gap', 'lead_reminder');--> statement-breakpoint
CREATE TYPE "app"."notification_channel" AS ENUM('in_app', 'whatsapp');--> statement-breakpoint
CREATE TYPE "app"."jurisdiction_level" AS ENUM('state', 'district', 'block', 'village');--> statement-breakpoint
CREATE TYPE "app"."language" AS ENUM('en', 'kn');--> statement-breakpoint
CREATE TYPE "app"."load_capture_method" AS ENUM('flow_meter', 'pump_run_hours', 'operator_estimate');--> statement-breakpoint
CREATE TYPE "app"."media_kind" AS ENUM('reference_howto', 'reference_healthy', 'reference_guide', 'step_audio', 'completion_photo', 'voice_note', 'site_photo', 'lab_report', 'commissioning_certificate', 'service_report');--> statement-breakpoint
CREATE TYPE "app"."occurrence_status" AS ENUM('scheduled', 'due', 'completed', 'synced', 'reviewed', 'returned', 'overdue', 'closed_with_reason');--> statement-breakpoint
CREATE TYPE "app"."onboarding_path" AS ENUM('new', 'existing', 'commissioned');--> statement-breakpoint
CREATE TYPE "app"."operating_mode" AS ENUM('underloaded', 'normal', 'overloaded');--> statement-breakpoint
CREATE TYPE "app"."photo_slot" AS ENUM('single', 'before', 'after');--> statement-breakpoint
CREATE TYPE "app"."proposal_status" AS ENUM('pending', 'approved', 'rejected');--> statement-breakpoint
CREATE TYPE "app"."record_source" AS ENUM('manual', 'imported', 'seed', 'system');--> statement-breakpoint
CREATE TYPE "app"."role" AS ENUM('cdd_admin', 'cdd_engineer', 'operator', 'supervisor', 'block_ulb', 'district_admin', 'state_admin');--> statement-breakpoint
CREATE TYPE "app"."symptom" AS ENUM('overflow', 'no_inflow', 'bad_odour', 'storm_damage', 'other');--> statement-breakpoint
CREATE TYPE "app"."system_source" AS ENUM('institution', 'community', 'cbs', 'housing');--> statement-breakpoint
CREATE TYPE "app"."system_status" AS ENUM('draft', 'registered', 'walkthrough', 'monitoring_active', 'inactive');--> statement-breakpoint
CREATE TYPE "app"."system_type" AS ENUM('dewats', 'greywater');--> statement-breakpoint
CREATE TYPE "app"."task_origin" AS ENUM('schedule', 'trigger', 'emergency', 'follow_up');--> statement-breakpoint
CREATE TYPE "app"."transcript_status" AS ENUM('pending', 'done', 'failed');--> statement-breakpoint
CREATE TYPE "app"."treatment_stage" AS ENUM('conveyance', 'preliminary', 'primary', 'secondary', 'primary_secondary', 'tertiary', 'collection', 'collection_reuse', 'advanced', 'disinfection', 'ancillary', 'general');--> statement-breakpoint
CREATE TABLE "app"."alert" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"system_id" uuid NOT NULL,
	"occurrence_id" uuid,
	"module_instance_id" uuid,
	"type" "app"."alert_type" NOT NULL,
	"message" text NOT NULL,
	"data" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	"resolved_by" uuid,
	"resolution" text
);
--> statement-breakpoint
CREATE TABLE "app"."app_user" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" uuid,
	"name" text NOT NULL,
	"phone" text NOT NULL,
	"role" "app"."role" NOT NULL,
	"language" "app"."language" DEFAULT 'en' NOT NULL,
	"whatsapp_consent" boolean DEFAULT false NOT NULL,
	"whatsapp_consent_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"jurisdiction_id" uuid,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_user_auth_user_id_unique" UNIQUE("auth_user_id"),
	CONSTRAINT "app_user_phone_unique" UNIQUE("phone")
);
--> statement-breakpoint
CREATE TABLE "app"."audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"at" timestamp with time zone DEFAULT now() NOT NULL,
	"actor_id" uuid,
	"entity" text NOT NULL,
	"entity_id" text NOT NULL,
	"system_id" uuid,
	"action" text NOT NULL,
	"before" jsonb,
	"after" jsonb,
	"reason" text,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."availability" (
	"id" uuid PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"date" date NOT NULL,
	"available" boolean NOT NULL,
	"reason" text,
	"device_time" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."catalogue_version" (
	"version" integer PRIMARY KEY NOT NULL,
	"note" text,
	"published_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."completion" (
	"id" uuid PRIMARY KEY NOT NULL,
	"occurrence_id" uuid NOT NULL,
	"operator_id" uuid NOT NULL,
	"device_id" text,
	"device_time" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"qr_module_instance_id" uuid,
	"qr_scanned_at" timestamp with time zone,
	"qr_raw" text,
	"placard_override_id" uuid,
	"gps_lat" double precision,
	"gps_lng" double precision,
	"gps_accuracy_m" double precision,
	"ppe_confirmed" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"preconditions_confirmed" boolean NOT NULL,
	"readings" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"voice_note_media_id" uuid,
	"marked_problem" boolean DEFAULT false NOT NULL,
	"time_skew_flag" boolean DEFAULT false NOT NULL,
	"outside_geofence" boolean DEFAULT false NOT NULL,
	"media_pending" boolean DEFAULT false NOT NULL,
	"superseded_by" uuid
);
--> statement-breakpoint
CREATE TABLE "app"."completion_photo" (
	"completion_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"slot" "app"."photo_slot" NOT NULL,
	CONSTRAINT "completion_photo_completion_id_media_id_pk" PRIMARY KEY("completion_id","media_id")
);
--> statement-breakpoint
CREATE TABLE "app"."config_default" (
	"key" text PRIMARY KEY NOT NULL,
	"value" jsonb NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."device" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" uuid NOT NULL,
	"user_agent" text,
	"last_pull_at" timestamp with time zone,
	"last_push_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."disposal_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"after_completion_id" uuid NOT NULL,
	"facility" text NOT NULL,
	"operator_id" uuid NOT NULL,
	"device_time" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."emergency_playbook" (
	"symptom" "app"."symptom" PRIMARY KEY NOT NULL,
	"definition" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."escalation_event" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"occurrence_id" uuid NOT NULL,
	"tier" integer NOT NULL,
	"fired_at" timestamp with time zone DEFAULT now() NOT NULL,
	"recipient_ids" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."external_reference" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"entity" text NOT NULL,
	"entity_id" uuid NOT NULL,
	"source_app" text NOT NULL,
	"record_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."hand_over_record" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"system_id" uuid NOT NULL,
	"record" jsonb NOT NULL,
	"support_period_months" integer NOT NULL,
	"created_by" uuid,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "hand_over_record_system_id_unique" UNIQUE("system_id")
);
--> statement-breakpoint
CREATE TABLE "app"."jurisdiction" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"level" "app"."jurisdiction_level" NOT NULL,
	"lgd_code" text NOT NULL,
	"name" text NOT NULL,
	"parent_id" uuid,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."load_log" (
	"id" uuid PRIMARY KEY NOT NULL,
	"system_id" uuid NOT NULL,
	"date" date NOT NULL,
	"device_time" timestamp with time zone NOT NULL,
	"flow_meter_kl" numeric(10, 2),
	"pump_run_hours" numeric(6, 2),
	"estimate" text,
	"derived_kld" numeric(10, 2),
	"derived_mode" "app"."operating_mode",
	"recorded_by" uuid NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."media" (
	"id" uuid PRIMARY KEY NOT NULL,
	"kind" "app"."media_kind" NOT NULL,
	"key" text,
	"language" "app"."language",
	"state_lgd_code" text,
	"storage_path" text NOT NULL,
	"content_type" text NOT NULL,
	"bytes" integer NOT NULL,
	"sha256" text,
	"caption" jsonb,
	"uploaded" boolean DEFAULT false NOT NULL,
	"uploaded_by" uuid,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."module_code_mapping" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"external_app" text NOT NULL,
	"external_code" text NOT NULL,
	"module_code" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."module_instance" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"system_id" uuid NOT NULL,
	"module_code" text NOT NULL,
	"label" text NOT NULL,
	"sequence" integer NOT NULL,
	"chambers" integer,
	"sub_assets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"params" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"placard_revision" integer DEFAULT 1 NOT NULL,
	"placard_bound_at" timestamp with time zone,
	"site_media_id" uuid,
	"active" boolean DEFAULT true NOT NULL,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."module_link" (
	"upstream_id" uuid NOT NULL,
	"downstream_id" uuid NOT NULL,
	CONSTRAINT "module_link_upstream_id_downstream_id_pk" PRIMARY KEY("upstream_id","downstream_id")
);
--> statement-breakpoint
CREATE TABLE "app"."module_type" (
	"code" text PRIMARY KEY NOT NULL,
	"name" jsonb NOT NULL,
	"stage" "app"."treatment_stage" NOT NULL,
	"sub_assets" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"guide_media_key" text,
	"healthy_media_key" text,
	"anaerobic" boolean DEFAULT false NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."notification" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"channel" "app"."notification_channel" NOT NULL,
	"title" text NOT NULL,
	"body" text NOT NULL,
	"link" text,
	"alert_id" uuid,
	"escalation_event_id" uuid,
	"delivery_status" text DEFAULT 'queued' NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"read_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "app"."performance_report" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"system_id" uuid NOT NULL,
	"media_id" uuid NOT NULL,
	"source_lab" text NOT NULL,
	"sample_date" date NOT NULL,
	"period_from" date NOT NULL,
	"period_to" date NOT NULL,
	"sampling_points" jsonb NOT NULL,
	"parameters" jsonb,
	"uploaded_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."placard_override" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"module_instance_id" uuid NOT NULL,
	"requested_by" uuid NOT NULL,
	"photo_media_id" uuid,
	"requested_at" timestamp with time zone NOT NULL,
	"valid_on" date NOT NULL,
	"approved_by" uuid,
	"approved_at" timestamp with time zone,
	"reason" text
);
--> statement-breakpoint
CREATE TABLE "app"."problem_flag" (
	"id" uuid PRIMARY KEY NOT NULL,
	"system_id" uuid NOT NULL,
	"module_instance_id" uuid NOT NULL,
	"symptom" "app"."symptom" NOT NULL,
	"operator_id" uuid NOT NULL,
	"device_time" timestamp with time zone NOT NULL,
	"received_at" timestamp with time zone DEFAULT now() NOT NULL,
	"photo_media_id" uuid,
	"voice_note_media_id" uuid,
	"gps_lat" double precision,
	"gps_lng" double precision
);
--> statement-breakpoint
CREATE TABLE "app"."push_subscription" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"endpoint" text NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "push_subscription_endpoint_unique" UNIQUE("endpoint")
);
--> statement-breakpoint
CREATE TABLE "app"."site_code_sequence" (
	"prefix" text PRIMARY KEY NOT NULL,
	"last" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."system" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"site_code" text NOT NULL,
	"name" text NOT NULL,
	"type" "app"."system_type" NOT NULL,
	"system_source" "app"."system_source" NOT NULL,
	"path" "app"."onboarding_path" NOT NULL,
	"status" "app"."system_status" DEFAULT 'draft' NOT NULL,
	"design_capacity_kld" numeric(10, 2) NOT NULL,
	"load_capture_method" "app"."load_capture_method" NOT NULL,
	"jurisdiction_id" uuid NOT NULL,
	"operating_mode" "app"."operating_mode",
	"geofence_enabled" boolean DEFAULT false NOT NULL,
	"geofence_lat" double precision,
	"geofence_lng" double precision,
	"geofence_radius_m" integer,
	"commissioned_on" date,
	"hand_over_date" date,
	"cdd_support_ends_on" date,
	"activated_at" timestamp with time zone,
	"last_sync_at" timestamp with time zone,
	"config_overrides" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "system_site_code_unique" UNIQUE("site_code")
);
--> statement-breakpoint
CREATE TABLE "app"."system_task_binding" (
	"system_id" uuid NOT NULL,
	"task_code" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"frequency_override" jsonb,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "system_task_binding_system_id_task_code_pk" PRIMARY KEY("system_id","task_code")
);
--> statement-breakpoint
CREATE TABLE "app"."task_definition" (
	"code" text PRIMARY KEY NOT NULL,
	"definition" jsonb NOT NULL,
	"catalogue_version" integer NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"source" "app"."record_source" DEFAULT 'manual' NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."task_definition_module" (
	"task_code" text NOT NULL,
	"module_code" text NOT NULL,
	CONSTRAINT "task_definition_module_task_code_module_code_pk" PRIMARY KEY("task_code","module_code")
);
--> statement-breakpoint
CREATE TABLE "app"."task_occurrence" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"system_id" uuid NOT NULL,
	"module_instance_id" uuid NOT NULL,
	"task_code" text NOT NULL,
	"origin" "app"."task_origin" NOT NULL,
	"origin_ref" text,
	"status" "app"."occurrence_status" DEFAULT 'scheduled' NOT NULL,
	"due_date" date NOT NULL,
	"due_at" timestamp with time zone NOT NULL,
	"window_start" timestamp with time zone,
	"window_end" timestamp with time zone,
	"remind_on" date,
	"parent_occurrence_id" uuid,
	"return_comment" text,
	"closed_reason" text,
	"reviewed_by" uuid,
	"reviewed_at" timestamp with time zone,
	"escalation_tier" integer DEFAULT -1 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."task_proposal" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"task_code" text NOT NULL,
	"definition" jsonb NOT NULL,
	"status" "app"."proposal_status" DEFAULT 'pending' NOT NULL,
	"proposed_by" uuid NOT NULL,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."transcript" (
	"media_id" uuid PRIMARY KEY NOT NULL,
	"status" "app"."transcript_status" DEFAULT 'pending' NOT NULL,
	"provider" text,
	"language" "app"."language",
	"text" text,
	"english_text" text,
	"confidence" double precision,
	"low_confidence" boolean DEFAULT false NOT NULL,
	"corrected_text" text,
	"corrected_by" uuid,
	"corrected_at" timestamp with time zone,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."user_system" (
	"user_id" uuid NOT NULL,
	"system_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "user_system_user_id_system_id_pk" PRIMARY KEY("user_id","system_id")
);
--> statement-breakpoint
ALTER TABLE "app"."alert" ADD CONSTRAINT "alert_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."alert" ADD CONSTRAINT "alert_occurrence_id_task_occurrence_id_fk" FOREIGN KEY ("occurrence_id") REFERENCES "app"."task_occurrence"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."alert" ADD CONSTRAINT "alert_module_instance_id_module_instance_id_fk" FOREIGN KEY ("module_instance_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."alert" ADD CONSTRAINT "alert_resolved_by_app_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."app_user" ADD CONSTRAINT "app_user_jurisdiction_id_jurisdiction_id_fk" FOREIGN KEY ("jurisdiction_id") REFERENCES "app"."jurisdiction"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."availability" ADD CONSTRAINT "availability_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."catalogue_version" ADD CONSTRAINT "catalogue_version_published_by_app_user_id_fk" FOREIGN KEY ("published_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."completion" ADD CONSTRAINT "completion_occurrence_id_task_occurrence_id_fk" FOREIGN KEY ("occurrence_id") REFERENCES "app"."task_occurrence"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."completion" ADD CONSTRAINT "completion_operator_id_app_user_id_fk" FOREIGN KEY ("operator_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."completion" ADD CONSTRAINT "completion_placard_override_id_placard_override_id_fk" FOREIGN KEY ("placard_override_id") REFERENCES "app"."placard_override"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."completion_photo" ADD CONSTRAINT "completion_photo_completion_id_completion_id_fk" FOREIGN KEY ("completion_id") REFERENCES "app"."completion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."completion_photo" ADD CONSTRAINT "completion_photo_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "app"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."config_default" ADD CONSTRAINT "config_default_updated_by_app_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."device" ADD CONSTRAINT "device_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."disposal_log" ADD CONSTRAINT "disposal_log_after_completion_id_completion_id_fk" FOREIGN KEY ("after_completion_id") REFERENCES "app"."completion"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."disposal_log" ADD CONSTRAINT "disposal_log_operator_id_app_user_id_fk" FOREIGN KEY ("operator_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."escalation_event" ADD CONSTRAINT "escalation_event_occurrence_id_task_occurrence_id_fk" FOREIGN KEY ("occurrence_id") REFERENCES "app"."task_occurrence"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."hand_over_record" ADD CONSTRAINT "hand_over_record_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."hand_over_record" ADD CONSTRAINT "hand_over_record_created_by_app_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."load_log" ADD CONSTRAINT "load_log_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."load_log" ADD CONSTRAINT "load_log_recorded_by_app_user_id_fk" FOREIGN KEY ("recorded_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."media" ADD CONSTRAINT "media_uploaded_by_app_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."module_code_mapping" ADD CONSTRAINT "module_code_mapping_module_code_module_type_code_fk" FOREIGN KEY ("module_code") REFERENCES "app"."module_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."module_instance" ADD CONSTRAINT "module_instance_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."module_instance" ADD CONSTRAINT "module_instance_module_code_module_type_code_fk" FOREIGN KEY ("module_code") REFERENCES "app"."module_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."module_link" ADD CONSTRAINT "module_link_upstream_id_module_instance_id_fk" FOREIGN KEY ("upstream_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."module_link" ADD CONSTRAINT "module_link_downstream_id_module_instance_id_fk" FOREIGN KEY ("downstream_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notification" ADD CONSTRAINT "notification_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notification" ADD CONSTRAINT "notification_alert_id_alert_id_fk" FOREIGN KEY ("alert_id") REFERENCES "app"."alert"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."notification" ADD CONSTRAINT "notification_escalation_event_id_escalation_event_id_fk" FOREIGN KEY ("escalation_event_id") REFERENCES "app"."escalation_event"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."performance_report" ADD CONSTRAINT "performance_report_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."performance_report" ADD CONSTRAINT "performance_report_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "app"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."performance_report" ADD CONSTRAINT "performance_report_uploaded_by_app_user_id_fk" FOREIGN KEY ("uploaded_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."placard_override" ADD CONSTRAINT "placard_override_module_instance_id_module_instance_id_fk" FOREIGN KEY ("module_instance_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."placard_override" ADD CONSTRAINT "placard_override_requested_by_app_user_id_fk" FOREIGN KEY ("requested_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."placard_override" ADD CONSTRAINT "placard_override_approved_by_app_user_id_fk" FOREIGN KEY ("approved_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD CONSTRAINT "problem_flag_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD CONSTRAINT "problem_flag_module_instance_id_module_instance_id_fk" FOREIGN KEY ("module_instance_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD CONSTRAINT "problem_flag_operator_id_app_user_id_fk" FOREIGN KEY ("operator_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."push_subscription" ADD CONSTRAINT "push_subscription_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."system" ADD CONSTRAINT "system_jurisdiction_id_jurisdiction_id_fk" FOREIGN KEY ("jurisdiction_id") REFERENCES "app"."jurisdiction"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."system_task_binding" ADD CONSTRAINT "system_task_binding_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."system_task_binding" ADD CONSTRAINT "system_task_binding_task_code_task_definition_code_fk" FOREIGN KEY ("task_code") REFERENCES "app"."task_definition"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_definition" ADD CONSTRAINT "task_definition_catalogue_version_catalogue_version_version_fk" FOREIGN KEY ("catalogue_version") REFERENCES "app"."catalogue_version"("version") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_definition_module" ADD CONSTRAINT "task_definition_module_task_code_task_definition_code_fk" FOREIGN KEY ("task_code") REFERENCES "app"."task_definition"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_definition_module" ADD CONSTRAINT "task_definition_module_module_code_module_type_code_fk" FOREIGN KEY ("module_code") REFERENCES "app"."module_type"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD CONSTRAINT "task_occurrence_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD CONSTRAINT "task_occurrence_module_instance_id_module_instance_id_fk" FOREIGN KEY ("module_instance_id") REFERENCES "app"."module_instance"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD CONSTRAINT "task_occurrence_task_code_task_definition_code_fk" FOREIGN KEY ("task_code") REFERENCES "app"."task_definition"("code") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD CONSTRAINT "task_occurrence_reviewed_by_app_user_id_fk" FOREIGN KEY ("reviewed_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_proposal" ADD CONSTRAINT "task_proposal_proposed_by_app_user_id_fk" FOREIGN KEY ("proposed_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_proposal" ADD CONSTRAINT "task_proposal_decided_by_app_user_id_fk" FOREIGN KEY ("decided_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transcript" ADD CONSTRAINT "transcript_media_id_media_id_fk" FOREIGN KEY ("media_id") REFERENCES "app"."media"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."transcript" ADD CONSTRAINT "transcript_corrected_by_app_user_id_fk" FOREIGN KEY ("corrected_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."user_system" ADD CONSTRAINT "user_system_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."user_system" ADD CONSTRAINT "user_system_system_id_system_id_fk" FOREIGN KEY ("system_id") REFERENCES "app"."system"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "alert_system_open_idx" ON "app"."alert" USING btree ("system_id","resolved_at");--> statement-breakpoint
CREATE INDEX "audit_entity_idx" ON "app"."audit_log" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE INDEX "audit_system_idx" ON "app"."audit_log" USING btree ("system_id","at");--> statement-breakpoint
CREATE INDEX "availability_user_date_idx" ON "app"."availability" USING btree ("user_id","date");--> statement-breakpoint
CREATE INDEX "completion_occurrence_idx" ON "app"."completion" USING btree ("occurrence_id");--> statement-breakpoint
CREATE UNIQUE INDEX "escalation_event_uq" ON "app"."escalation_event" USING btree ("occurrence_id","tier");--> statement-breakpoint
CREATE UNIQUE INDEX "external_reference_uq" ON "app"."external_reference" USING btree ("source_app","record_id");--> statement-breakpoint
CREATE INDEX "external_reference_entity_idx" ON "app"."external_reference" USING btree ("entity","entity_id");--> statement-breakpoint
CREATE UNIQUE INDEX "jurisdiction_level_lgd_uq" ON "app"."jurisdiction" USING btree ("level","lgd_code");--> statement-breakpoint
CREATE INDEX "jurisdiction_parent_idx" ON "app"."jurisdiction" USING btree ("parent_id");--> statement-breakpoint
CREATE INDEX "load_log_system_date_idx" ON "app"."load_log" USING btree ("system_id","date");--> statement-breakpoint
CREATE INDEX "media_key_idx" ON "app"."media" USING btree ("key");--> statement-breakpoint
CREATE UNIQUE INDEX "module_code_mapping_uq" ON "app"."module_code_mapping" USING btree ("external_app","external_code");--> statement-breakpoint
CREATE UNIQUE INDEX "module_instance_system_label_uq" ON "app"."module_instance" USING btree ("system_id","label");--> statement-breakpoint
CREATE INDEX "module_instance_system_idx" ON "app"."module_instance" USING btree ("system_id");--> statement-breakpoint
CREATE INDEX "notification_user_idx" ON "app"."notification" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "performance_report_system_idx" ON "app"."performance_report" USING btree ("system_id","sample_date");--> statement-breakpoint
CREATE INDEX "system_jurisdiction_idx" ON "app"."system" USING btree ("jurisdiction_id");--> statement-breakpoint
CREATE UNIQUE INDEX "occurrence_schedule_uq" ON "app"."task_occurrence" USING btree ("module_instance_id","task_code","due_date") WHERE origin = 'schedule';--> statement-breakpoint
CREATE INDEX "occurrence_system_status_idx" ON "app"."task_occurrence" USING btree ("system_id","status");--> statement-breakpoint
CREATE INDEX "occurrence_due_idx" ON "app"."task_occurrence" USING btree ("due_date");--> statement-breakpoint
CREATE INDEX "occurrence_updated_idx" ON "app"."task_occurrence" USING btree ("updated_at");