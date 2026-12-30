ALTER TABLE "patients" ADD COLUMN "blood_group_confirmed_at" timestamp (3) with time zone;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "blood_group_confirmed_by" text;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "height_cm" double precision;--> statement-breakpoint
ALTER TABLE "patients" ADD COLUMN "long_term_medicines" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "visits" ADD COLUMN "skipped_at" timestamp (3) with time zone;--> statement-breakpoint
UPDATE "patients" SET "height_cm" = round((v."height" * 100)::numeric, 1)::double precision FROM (SELECT DISTINCT ON ("patient_id") "patient_id", "height" FROM "vital_signs" WHERE "height" BETWEEN 0.3 AND 2.5 ORDER BY "patient_id", "seq" DESC) v WHERE v."patient_id" = "patients"."patient_id" AND "patients"."age" >= 18;
