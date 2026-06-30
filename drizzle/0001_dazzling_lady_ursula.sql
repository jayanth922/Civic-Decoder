CREATE TABLE "signups" (
	"id" serial PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"city_slug" varchar(64) NOT NULL,
	"interests" jsonb DEFAULT '[]'::jsonb,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "cities" ADD COLUMN "legistar_client" varchar(64);--> statement-breakpoint
ALTER TABLE "cities" ADD COLUMN "district_count" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "signup_email_city_idx" ON "signups" USING btree ("email","city_slug");