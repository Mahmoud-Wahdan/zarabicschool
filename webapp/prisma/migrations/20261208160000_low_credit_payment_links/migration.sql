-- Batch 5 B5-09 (owner Q8) and B5-10 (owner Q9). Additive only.

-- B5-09: start of the current low-credit episode for the student (NULL = armed). Set when the notice is
-- queued; cleared when available bookable lessons rise above the threshold again (re-arm).
ALTER TABLE "students" ADD COLUMN "low_credit_notified_at" TIMESTAMPTZ(6);

-- B5-10: each payment link sent by WhatsApp; valid for 7 days, replaced (revoked) by a newer link.
CREATE TABLE "invoice_payment_links" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "invoice_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "invoice_payment_links_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "invoice_payment_links_expiry_check" CHECK ("expires_at" > "created_at")
);
CREATE INDEX "invoice_payment_links_invoice_id_created_at_idx" ON "invoice_payment_links" ("invoice_id", "created_at");
CREATE INDEX "invoice_payment_links_academy_id_idx" ON "invoice_payment_links" ("academy_id");
ALTER TABLE "invoice_payment_links"
  ADD CONSTRAINT "invoice_payment_links_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "invoice_payment_links_invoice_id_fkey" FOREIGN KEY ("invoice_id") REFERENCES "invoices"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT "invoice_payment_links_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
