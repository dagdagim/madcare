ALTER TABLE "appointments" ADD COLUMN "visit_id" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "appointments_visit_id_index" ON "appointments" USING btree ("visit_id");