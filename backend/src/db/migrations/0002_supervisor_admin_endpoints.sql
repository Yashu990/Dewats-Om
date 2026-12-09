CREATE TYPE "app"."inbox_item_kind" AS ENUM('voice_note', 'problem_flag');--> statement-breakpoint
ALTER TYPE "app"."media_kind" ADD VALUE 'training_video';--> statement-breakpoint
CREATE TABLE "app"."inbox_reply" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"item_kind" "app"."inbox_item_kind" NOT NULL,
	"item_id" uuid NOT NULL,
	"author_id" uuid NOT NULL,
	"message" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "app"."whatsapp_template" (
	"purpose" text NOT NULL,
	"language" "app"."language" NOT NULL,
	"provider_template_name" text NOT NULL,
	"params" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"active" boolean DEFAULT true NOT NULL,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "whatsapp_template_purpose_language_pk" PRIMARY KEY("purpose","language")
);
--> statement-breakpoint
ALTER TABLE "app"."completion" ADD COLUMN "inbox_resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."completion" ADD COLUMN "inbox_resolved_by" uuid;--> statement-breakpoint
ALTER TABLE "app"."completion" ADD COLUMN "inbox_resolution" text;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD COLUMN "resolved_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD COLUMN "resolved_by" uuid;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD COLUMN "resolution" text;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD COLUMN "assigned_operator_id" uuid;--> statement-breakpoint
ALTER TABLE "app"."task_proposal" ADD COLUMN "reject_reason" text;--> statement-breakpoint
ALTER TABLE "app"."inbox_reply" ADD CONSTRAINT "inbox_reply_author_id_app_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."whatsapp_template" ADD CONSTRAINT "whatsapp_template_updated_by_app_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "inbox_reply_item_idx" ON "app"."inbox_reply" USING btree ("item_kind","item_id");--> statement-breakpoint
ALTER TABLE "app"."completion" ADD CONSTRAINT "completion_inbox_resolved_by_app_user_id_fk" FOREIGN KEY ("inbox_resolved_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."problem_flag" ADD CONSTRAINT "problem_flag_resolved_by_app_user_id_fk" FOREIGN KEY ("resolved_by") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "app"."task_occurrence" ADD CONSTRAINT "task_occurrence_assigned_operator_id_app_user_id_fk" FOREIGN KEY ("assigned_operator_id") REFERENCES "app"."app_user"("id") ON DELETE no action ON UPDATE no action;