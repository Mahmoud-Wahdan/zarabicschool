import "server-only";

import { prisma } from "../prisma";
import { EMPTY_GATEWAY_STATE, type GatewayState } from "./gateway-state";

/**
 * Persisted gateway supervision state (Batch 6): one academy_settings row per academy
 * under this key — the WhatsApp gateway is shared, and the setting table is the
 * existing per-academy key/value store, so no migration is needed. Written by the
 * worker each tick and by the session.status webhook; read by the Admin pages.
 */
export const GATEWAY_STATE_KEY = "whatsapp_gateway_state";

export async function loadGatewayState(): Promise<GatewayState | null> {
  const row = await prisma.academySetting.findFirst({
    where: { key: GATEWAY_STATE_KEY },
    orderBy: { updatedAt: "desc" },
    select: { value: true },
  });
  return row?.value ? { ...EMPTY_GATEWAY_STATE, ...(row.value as Partial<GatewayState>) } : null;
}

export async function saveGatewayState(state: GatewayState): Promise<void> {
  const academies = await prisma.academy.findMany({ select: { id: true } });
  const value = state as unknown as object;
  await prisma.$transaction(academies.map(({ id }) => prisma.academySetting.upsert({
    where: { academyId_key: { academyId: id, key: GATEWAY_STATE_KEY } },
    create: { academyId: id, key: GATEWAY_STATE_KEY, value },
    update: { value },
    select: { id: true },
  })));
}
