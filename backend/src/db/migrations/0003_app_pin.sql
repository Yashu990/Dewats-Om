ALTER TABLE "app"."app_user" ADD COLUMN "pin_version" integer DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "app"."device" ADD COLUMN "pin_set_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "app"."device" ADD COLUMN "pin_version" integer;--> statement-breakpoint
ALTER TABLE "app"."device" ADD COLUMN "signed_out_at" timestamp with time zone;