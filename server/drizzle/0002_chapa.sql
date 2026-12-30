CREATE TABLE "chapa_payments" (
	"id" text PRIMARY KEY DEFAULT gen_random_uuid()::text NOT NULL,
	"seq" bigint GENERATED ALWAYS AS IDENTITY (sequence name "chapa_payments_seq_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"tx_ref" text NOT NULL,
	"invoice_id" text NOT NULL,
	"amount" numeric(14, 2) NOT NULL,
	"checkout_url" text,
	"status" text DEFAULT 'PENDING' NOT NULL,
	"note" text,
	"reference" text,
	"started_by" text NOT NULL,
	"refunded_by" text,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"checked_at" timestamp (3) with time zone,
	"paid_at" timestamp (3) with time zone,
	CONSTRAINT "chapa_payments_txRef_unique" UNIQUE("tx_ref"),
	CONSTRAINT "chapa_payments_status_known" CHECK ("chapa_payments"."status" in ('PENDING', 'PAID', 'CANCELLED', 'REVIEW', 'REFUNDED'))
);
--> statement-breakpoint
ALTER TABLE "chapa_payments" ADD CONSTRAINT "chapa_payments_invoice_id_invoices_invoice_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("invoice_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "chapa_payments_invoice_id_index" ON "chapa_payments" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "chapa_payments_status_index" ON "chapa_payments" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "chapa_payments_one_open" ON "chapa_payments" USING btree ("invoice_id") WHERE "chapa_payments"."status" = 'PENDING';