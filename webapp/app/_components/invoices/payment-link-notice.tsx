import { getTranslations } from "next-intl/server";

import { prisma } from "../../../lib/prisma";

/**
 * Batch 5 B5-10 (owner Q9): what an opened WhatsApp payment link (`?link=<id>`) means. A link is valid for
 * 7 days and is replaced by a newer one; an expired or replaced link says so and asks for a new link. Only a
 * link for one of the viewer's own invoices is described; anything else shows nothing. Signed-in payers can
 * still pay their open invoices from the list below — the expiry applies to the shared link.
 */
export default async function PaymentLinkNotice({ linkId, academyId, invoiceIds }: { linkId: string | undefined; academyId: string; invoiceIds: string[] }) {
  if (!linkId || !/^[0-9a-f-]{36}$/i.test(linkId) || invoiceIds.length === 0) return null;
  const link = await prisma.invoicePaymentLink.findFirst({
    where: { id: linkId, academyId, invoiceId: { in: invoiceIds } },
    select: { expiresAt: true, revokedAt: true, invoice: { select: { status: true } } },
  });
  if (!link) return null;
  const t = await getTranslations("invoices.paymentLink");
  const now = new Date();
  const state = link.invoice.status !== "PENDING" ? "settled" : link.revokedAt ? "replaced" : link.expiresAt.getTime() <= now.getTime() ? "expired" : null;
  if (!state) return null;
  return (
    <p role="status" className="mt-4 rounded-lg border border-outline-variant bg-surface-container-low px-4 py-3 text-body-md text-on-surface">
      {t(state)}
    </p>
  );
}
