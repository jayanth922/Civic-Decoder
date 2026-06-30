CREATE TABLE "saved_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_external_id" varchar(128) NOT NULL,
	"agenda_item_id" integer NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "signups" ADD COLUMN "user_external_id" varchar(128);--> statement-breakpoint
ALTER TABLE "saved_items" ADD CONSTRAINT "saved_items_agenda_item_id_agenda_items_id_fk" FOREIGN KEY ("agenda_item_id") REFERENCES "public"."agenda_items"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "saved_user_item_idx" ON "saved_items" USING btree ("user_external_id","agenda_item_id");--> statement-breakpoint
CREATE INDEX "saved_user_idx" ON "saved_items" USING btree ("user_external_id");