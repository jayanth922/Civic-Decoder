ALTER TABLE "subscriptions" DISABLE ROW LEVEL SECURITY;--> statement-breakpoint
DROP TABLE "subscriptions" CASCADE;--> statement-breakpoint
ALTER TABLE "users" DROP CONSTRAINT "users_city_id_cities_id_fk";
--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "city_id";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "neighborhood";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "district";--> statement-breakpoint
ALTER TABLE "users" DROP COLUMN "interests";