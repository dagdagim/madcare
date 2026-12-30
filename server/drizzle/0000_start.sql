CREATE TABLE "admissions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "admissions_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"admission_id" text NOT NULL,
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"ward_name" text NOT NULL,
	"room_no" text NOT NULL,
	"bed_no" text NOT NULL,
	"daily_rate" numeric(14, 2) DEFAULT 500 NOT NULL,
	"admitted_by_doctor" text NOT NULL,
	"status" text DEFAULT 'ADMITTED' NOT NULL,
	"nursing_notes" text[] DEFAULT '{}'::text[] NOT NULL,
	"outcome" text,
	"discharge_diagnosis" text,
	"discharge_diagnosis_code" text,
	"admission_date" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"discharge_date" timestamp (3) with time zone,
	CONSTRAINT "admissions_admissionId_unique" UNIQUE("admission_id"),
	CONSTRAINT "admissions_status_known" CHECK ("admissions"."status" in ('ADMITTED', 'DISCHARGED')),
	CONSTRAINT "admissions_outcome_known" CHECK ("admissions"."outcome" in ('IMPROVED', 'REFERRED', 'DIED', 'ABSCONDED', 'LAMA'))
);
--> statement-breakpoint
CREATE TABLE "appointments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "appointments_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"appointment_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"doctor_id" text DEFAULT 'doc-1' NOT NULL,
	"doctor_name" text DEFAULT 'Attending Physician' NOT NULL,
	"department" text NOT NULL,
	"date" text NOT NULL,
	"time_slot" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'Scheduled' NOT NULL,
	"reminder_status" text,
	"reminder_at" timestamp (3) with time zone,
	"reminder_attempts" double precision,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "appointments_appointmentId_unique" UNIQUE("appointment_id")
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "audit_logs_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"user_id" text NOT NULL,
	"user_name" text NOT NULL,
	"user_role" text NOT NULL,
	"action" text NOT NULL,
	"details" text NOT NULL,
	"patient_id" text,
	"ip_address" text DEFAULT '127.0.0.1' NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "consultations" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "consultations_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"doctor_id" text NOT NULL,
	"doctor_name" text NOT NULL,
	"chief_complaint" text DEFAULT '' NOT NULL,
	"history_of_present_illness" text DEFAULT '' NOT NULL,
	"physical_exam" text DEFAULT '' NOT NULL,
	"primary_diagnosis" text DEFAULT '' NOT NULL,
	"secondary_diagnoses" text[] DEFAULT '{}'::text[] NOT NULL,
	"diagnoses" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"assessment" text,
	"treatments" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"advice" text,
	"return_precautions" text,
	"referral" text,
	"status" text DEFAULT 'DRAFT' NOT NULL,
	"signed_at" timestamp (3) with time zone,
	"plan_flags" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"follow_up_date" text,
	"notes" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "consultations_status_known" CHECK ("consultations"."status" in ('DRAFT', 'SIGNED'))
);
--> statement-breakpoint
CREATE TABLE "dose_records" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "dose_records_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"dose_key" text NOT NULL,
	"order_no" text NOT NULL,
	"admission_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"scheduled_for" timestamp (3) with time zone NOT NULL,
	"status" text NOT NULL,
	"recorded_at" timestamp (3) with time zone NOT NULL,
	"recorded_by" text NOT NULL,
	"recorded_by_id" text NOT NULL,
	"reason" text,
	"corrections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "dose_records_doseKey_unique" UNIQUE("dose_key"),
	CONSTRAINT "dose_records_status_known" CHECK ("dose_records"."status" in ('GIVEN', 'MISSED', 'REFUSED'))
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "invoices_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"invoice_id" text NOT NULL,
	"receipt_id" text,
	"visit_id" text,
	"order_id" text,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"subtotal" numeric(14, 2) NOT NULL,
	"insurance_coverage_percent" double precision DEFAULT 0 NOT NULL,
	"insurance_amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"patient_amount" numeric(14, 2) NOT NULL,
	"paid_amount" numeric(14, 2) DEFAULT 0 NOT NULL,
	"payment_status" text DEFAULT 'UNPAID' NOT NULL,
	"payment_method" text,
	"cashier_name" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"paid_at" timestamp (3) with time zone,
	CONSTRAINT "invoices_invoiceId_unique" UNIQUE("invoice_id"),
	CONSTRAINT "invoices_payment_known" CHECK ("invoices"."payment_status" in ('UNPAID', 'PARTIAL', 'PAID', 'CANCELLED'))
);
--> statement-breakpoint
CREATE TABLE "laboratory_orders" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "laboratory_orders_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"order_id" text NOT NULL,
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"doctor_id" text NOT NULL,
	"doctor_name" text NOT NULL,
	"sample_type" text DEFAULT 'Blood' NOT NULL,
	"suspected_disease" text,
	"tests" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"critical" text[] DEFAULT '{}'::text[] NOT NULL,
	"acknowledged_by" text,
	"acknowledged_at" timestamp (3) with time zone,
	"priority" text DEFAULT 'Normal' NOT NULL,
	"payment_status" text DEFAULT 'UNPAID' NOT NULL,
	"total_price" numeric(14, 2) NOT NULL,
	"order_status" text DEFAULT 'ORDERED' NOT NULL,
	"lab_technician_name" text,
	"comments" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp (3) with time zone,
	CONSTRAINT "laboratory_orders_orderId_unique" UNIQUE("order_id"),
	CONSTRAINT "laboratory_priority_known" CHECK ("laboratory_orders"."priority" in ('Normal', 'Urgent', 'STAT')),
	CONSTRAINT "laboratory_payment_known" CHECK ("laboratory_orders"."payment_status" in ('UNPAID', 'PAID', 'EXEMPT')),
	CONSTRAINT "laboratory_status_known" CHECK ("laboratory_orders"."order_status" in ('ORDERED', 'IN_PROGRESS', 'COMPLETED'))
);
--> statement-breakpoint
CREATE TABLE "medication_orders" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "medication_orders_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"order_no" text NOT NULL,
	"admission_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"medicine_name" text NOT NULL,
	"dose" text NOT NULL,
	"dose_amount" double precision,
	"dose_unit" text,
	"route" text NOT NULL,
	"frequency" text NOT NULL,
	"frequency_code" text NOT NULL,
	"times" text[] DEFAULT '{}'::text[] NOT NULL,
	"prn" boolean DEFAULT false NOT NULL,
	"instructions" text DEFAULT '' NOT NULL,
	"start_at" timestamp (3) with time zone NOT NULL,
	"end_at" timestamp (3) with time zone,
	"status" text DEFAULT 'ACTIVE' NOT NULL,
	"stopped_at" timestamp (3) with time zone,
	"stopped_by" text,
	"stop_reason" text,
	"ordered_by_id" text NOT NULL,
	"ordered_by" text NOT NULL,
	"safety_alerts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"override_reason" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medication_orders_orderNo_unique" UNIQUE("order_no"),
	CONSTRAINT "medication_orders_status_known" CHECK ("medication_orders"."status" in ('ACTIVE', 'STOPPED'))
);
--> statement-breakpoint
CREATE TABLE "medicines" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "medicines_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"category" text NOT NULL,
	"dosage_form" text NOT NULL,
	"strength" text NOT NULL,
	"stock_quantity" numeric(14, 2) DEFAULT 0 NOT NULL,
	"min_stock_level" numeric(14, 2) DEFAULT 20 NOT NULL,
	"purchase_price" numeric(14, 2) NOT NULL,
	"selling_price" numeric(14, 2) NOT NULL,
	"location" text DEFAULT 'Main Pharmacy' NOT NULL,
	"supplier" text DEFAULT 'Standard Pharma' NOT NULL,
	"batches" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "medicines_name_unique" UNIQUE("name"),
	CONSTRAINT "medicines_stock_not_negative" CHECK ("medicines"."stock_quantity" >= 0)
);
--> statement-breakpoint
CREATE TABLE "notifications" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "notifications_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"target_role" text,
	"target_user_id" text,
	"title" text NOT NULL,
	"message" text NOT NULL,
	"type" text DEFAULT 'info' NOT NULL,
	"read" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "patients" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "patients_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"patient_id" text NOT NULL,
	"full_name" text NOT NULL,
	"dob" text NOT NULL,
	"age" double precision NOT NULL,
	"gender" text NOT NULL,
	"phone" text NOT NULL,
	"email" text,
	"address" text,
	"emergency_contact_name" text DEFAULT 'N/A' NOT NULL,
	"emergency_contact_phone" text DEFAULT 'N/A' NOT NULL,
	"national_id" text,
	"blood_group" text DEFAULT 'Unknown' NOT NULL,
	"allergies" text[] DEFAULT '{}'::text[] NOT NULL,
	"chronic_conditions" text[] DEFAULT '{}'::text[] NOT NULL,
	"previous_surgeries" text[] DEFAULT '{}'::text[] NOT NULL,
	"family_history" text[] DEFAULT '{}'::text[] NOT NULL,
	"insurance_provider" text,
	"insurance_policy_number" text,
	"insurance_coverage_percent" double precision DEFAULT 0 NOT NULL,
	"registration_date" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "patients_patientId_unique" UNIQUE("patient_id"),
	CONSTRAINT "patients_gender_known" CHECK ("patients"."gender" in ('Male', 'Female', 'Other'))
);
--> statement-breakpoint
CREATE TABLE "payroll_records" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "payroll_records_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"payroll_id" text NOT NULL,
	"employee_id" text NOT NULL,
	"employee_name" text NOT NULL,
	"employee_email" text NOT NULL,
	"role" text NOT NULL,
	"department" text NOT NULL,
	"month" text NOT NULL,
	"base_salary" numeric(14, 2) NOT NULL,
	"allowances" numeric(14, 2) DEFAULT 0 NOT NULL,
	"bonus" numeric(14, 2) DEFAULT 0 NOT NULL,
	"deductions" numeric(14, 2) DEFAULT 0 NOT NULL,
	"net_salary" numeric(14, 2) NOT NULL,
	"payment_method" text DEFAULT 'Bank Transfer (CBE)' NOT NULL,
	"payment_status" text DEFAULT 'PAID' NOT NULL,
	"payment_date" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"transaction_reference" text DEFAULT '' NOT NULL,
	"disbursed_by" text NOT NULL,
	"notes" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "payroll_records_payrollId_unique" UNIQUE("payroll_id"),
	CONSTRAINT "payroll_payment_known" CHECK ("payroll_records"."payment_status" in ('PAID', 'PENDING', 'PROCESSING'))
);
--> statement-breakpoint
CREATE TABLE "prescriptions" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "prescriptions_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"prescription_id" text NOT NULL,
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"doctor_id" text NOT NULL,
	"doctor_name" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"diagnosis" text,
	"notes_to_pharmacist" text,
	"safety_alerts" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"override_reason" text,
	"cancel_reason" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"payment_status" text DEFAULT 'UNPAID' NOT NULL,
	"total_price" numeric(14, 2) NOT NULL,
	"pharmacist_name" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"dispensed_at" timestamp (3) with time zone,
	CONSTRAINT "prescriptions_prescriptionId_unique" UNIQUE("prescription_id"),
	CONSTRAINT "prescriptions_status_known" CHECK ("prescriptions"."status" in ('PENDING', 'DISPENSED', 'CANCELLED')),
	CONSTRAINT "prescriptions_payment_known" CHECK ("prescriptions"."payment_status" in ('UNPAID', 'PAID', 'EXEMPT'))
);
--> statement-breakpoint
CREATE TABLE "radiology_orders" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "radiology_orders_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"order_id" text NOT NULL,
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"doctor_id" text NOT NULL,
	"doctor_name" text NOT NULL,
	"modality" text NOT NULL,
	"body_part" text NOT NULL,
	"indication" text,
	"price" numeric(14, 2) NOT NULL,
	"payment_status" text DEFAULT 'UNPAID' NOT NULL,
	"order_status" text DEFAULT 'ORDERED' NOT NULL,
	"findings" text,
	"impression" text,
	"radiologist_name" text,
	"image_url" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp (3) with time zone,
	CONSTRAINT "radiology_orders_orderId_unique" UNIQUE("order_id"),
	CONSTRAINT "radiology_modality_known" CHECK ("radiology_orders"."modality" in ('X-Ray', 'Ultrasound', 'CT Scan', 'MRI', 'ECG')),
	CONSTRAINT "radiology_payment_known" CHECK ("radiology_orders"."payment_status" in ('UNPAID', 'PAID', 'EXEMPT')),
	CONSTRAINT "radiology_status_known" CHECK ("radiology_orders"."order_status" in ('ORDERED', 'IN_PROGRESS', 'COMPLETED'))
);
--> statement-breakpoint
CREATE TABLE "sms_messages" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "sms_messages_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"to" text NOT NULL,
	"text" text NOT NULL,
	"purpose" text NOT NULL,
	"patient_id" text,
	"appointment_id" text,
	"provider" text NOT NULL,
	"status" text NOT NULL,
	"error" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sms_messages_status_known" CHECK ("sms_messages"."status" in ('SENT', 'TEST', 'FAILED'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "users_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"email" text NOT NULL,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"department" text,
	"phone" text,
	"avatar_url" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "users_role_known" CHECK ("users"."role" in ('super_admin', 'admin', 'receptionist', 'nurse', 'doctor', 'lab_tech', 'radiologist', 'pharmacist', 'cashier', 'accountant', 'patient'))
);
--> statement-breakpoint
CREATE TABLE "visits" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "visits_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"patient_name" text NOT NULL,
	"visit_type" text DEFAULT 'Outpatient' NOT NULL,
	"department" text NOT NULL,
	"reason_for_visit" text NOT NULL,
	"queue_token" text NOT NULL,
	"status" text DEFAULT 'WAITING_TRIAGE' NOT NULL,
	"attending_doctor_id" text,
	"attending_doctor_name" text,
	"triage_level" text,
	"called_to" text,
	"called_at" timestamp (3) with time zone,
	"registration_date" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"discharge_date" timestamp (3) with time zone,
	CONSTRAINT "visits_visitId_unique" UNIQUE("visit_id"),
	CONSTRAINT "visits_type_known" CHECK ("visits"."visit_type" in ('Outpatient', 'Emergency', 'Inpatient', 'Appointment', 'Referral')),
	CONSTRAINT "visits_triage_known" CHECK ("visits"."triage_level" in ('Emergency', 'Very urgent', 'Urgent', 'Routine'))
);
--> statement-breakpoint
CREATE TABLE "vital_signs" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "vital_signs_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"visit_id" text NOT NULL,
	"patient_id" text NOT NULL,
	"temperature" double precision NOT NULL,
	"weight" double precision,
	"height" double precision,
	"bp_systolic" double precision NOT NULL,
	"bp_diastolic" double precision NOT NULL,
	"pulse" double precision NOT NULL,
	"sp_o2" double precision NOT NULL,
	"resp_rate" double precision,
	"pain_score" double precision DEFAULT 0 NOT NULL,
	"glucose" double precision,
	"blood_group" text,
	"bmi" double precision,
	"notes" text,
	"recorded_by" text NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "admissions" ADD CONSTRAINT "admissions_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "consultations" ADD CONSTRAINT "consultations_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_records" ADD CONSTRAINT "dose_records_order_no_medication_orders_order_no_fk" FOREIGN KEY ("order_no") REFERENCES "public"."medication_orders"("order_no") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_records" ADD CONSTRAINT "dose_records_admission_id_admissions_admission_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("admission_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dose_records" ADD CONSTRAINT "dose_records_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laboratory_orders" ADD CONSTRAINT "laboratory_orders_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laboratory_orders" ADD CONSTRAINT "laboratory_orders_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_orders" ADD CONSTRAINT "medication_orders_admission_id_admissions_admission_id_fk" FOREIGN KEY ("admission_id") REFERENCES "public"."admissions"("admission_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "medication_orders" ADD CONSTRAINT "medication_orders_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "prescriptions" ADD CONSTRAINT "prescriptions_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radiology_orders" ADD CONSTRAINT "radiology_orders_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "radiology_orders" ADD CONSTRAINT "radiology_orders_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_messages" ADD CONSTRAINT "sms_messages_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sms_messages" ADD CONSTRAINT "sms_messages_appointment_id_appointments_appointment_id_fk" FOREIGN KEY ("appointment_id") REFERENCES "public"."appointments"("appointment_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "visits" ADD CONSTRAINT "visits_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_visit_id_visits_visit_id_fk" FOREIGN KEY ("visit_id") REFERENCES "public"."visits"("visit_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "vital_signs" ADD CONSTRAINT "vital_signs_patient_id_patients_patient_id_fk" FOREIGN KEY ("patient_id") REFERENCES "public"."patients"("patient_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admissions_visit_id_index" ON "admissions" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "admissions_patient_id_index" ON "admissions" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "admissions_status_index" ON "admissions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "appointments_patient_id_index" ON "appointments" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "appointments_date_index" ON "appointments" USING btree ("date");--> statement-breakpoint
CREATE INDEX "audit_logs_created_at_index" ON "audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "consultations_visit_id_index" ON "consultations" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "consultations_patient_id_index" ON "consultations" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "dose_records_order_no_index" ON "dose_records" USING btree ("order_no");--> statement-breakpoint
CREATE INDEX "dose_records_admission_id_index" ON "dose_records" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "dose_records_patient_id_index" ON "dose_records" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "invoices_visit_id_index" ON "invoices" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "invoices_order_id_index" ON "invoices" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "invoices_patient_id_index" ON "invoices" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "invoices_payment_status_index" ON "invoices" USING btree ("payment_status");--> statement-breakpoint
CREATE INDEX "invoices_paid_at_index" ON "invoices" USING btree ("paid_at");--> statement-breakpoint
CREATE INDEX "laboratory_orders_visit_id_index" ON "laboratory_orders" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "laboratory_orders_patient_id_index" ON "laboratory_orders" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "laboratory_orders_order_status_index" ON "laboratory_orders" USING btree ("order_status");--> statement-breakpoint
CREATE INDEX "medication_orders_admission_id_index" ON "medication_orders" USING btree ("admission_id");--> statement-breakpoint
CREATE INDEX "medication_orders_patient_id_index" ON "medication_orders" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "patients_phone_index" ON "patients" USING btree ("phone");--> statement-breakpoint
CREATE INDEX "patients_email_index" ON "patients" USING btree ("email");--> statement-breakpoint
CREATE INDEX "payroll_records_employee_id_index" ON "payroll_records" USING btree ("employee_id");--> statement-breakpoint
CREATE INDEX "prescriptions_visit_id_index" ON "prescriptions" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "prescriptions_patient_id_index" ON "prescriptions" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "prescriptions_status_index" ON "prescriptions" USING btree ("status");--> statement-breakpoint
CREATE INDEX "radiology_orders_visit_id_index" ON "radiology_orders" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "radiology_orders_patient_id_index" ON "radiology_orders" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "sms_messages_patient_id_index" ON "sms_messages" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "sms_messages_appointment_id_index" ON "sms_messages" USING btree ("appointment_id");--> statement-breakpoint
CREATE INDEX "visits_patient_id_index" ON "visits" USING btree ("patient_id");--> statement-breakpoint
CREATE INDEX "visits_status_index" ON "visits" USING btree ("status");--> statement-breakpoint
CREATE INDEX "visits_registration_date_index" ON "visits" USING btree ("registration_date");--> statement-breakpoint
CREATE INDEX "vital_signs_visit_id_index" ON "vital_signs" USING btree ("visit_id");--> statement-breakpoint
CREATE INDEX "vital_signs_patient_id_index" ON "vital_signs" USING btree ("patient_id");