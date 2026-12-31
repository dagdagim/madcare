ALTER TABLE "appointments" ADD COLUMN "returning" boolean;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "card_until" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD COLUMN "possible_patient_id" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "merged_into" text;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_possible_patient_id_patients_patient_id_fk" FOREIGN KEY ("possible_patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;