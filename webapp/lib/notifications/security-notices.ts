import { getMessagingProvider } from "../messaging/provider";
import { prisma } from "../prisma";
import { platformUrl } from "../config/platform-url";
import type { Prisma, UserSecurityAction } from "../../generated/prisma/client";
import {
  formatNotificationMessage,
} from "../messaging/templates";
export type AccountNoticeField =
  | "username"
  | "displayName"
  | "email"
  | "phone"
  | "dateOfBirth"
  | "preferredLanguage"
  | "timezone"
  | "announcementsOptOut";

const TRACKED_ACCOUNT_FIELDS: readonly AccountNoticeField[] = [
  "username",
  "displayName",
  "email",
  "phone",
  "dateOfBirth",
  "preferredLanguage",
  "timezone",
  "announcementsOptOut",
];

const FIELD_LABELS: Record<"ar" | "en", Record<AccountNoticeField, string>> = {
  ar: {
    username: "اسم المستخدم",
    displayName: "الاسم الظاهر",
    email: "البريد الإلكتروني",
    phone: "رقم الهاتف",
    dateOfBirth: "تاريخ الميلاد",
    preferredLanguage: "اللغة المفضلة",
    timezone: "المنطقة الزمنية",
    announcementsOptOut: "إعدادات الإعلانات",
  },
  en: {
    username: "username",
    displayName: "display name",
    email: "email",
    phone: "phone number",
    dateOfBirth: "date of birth",
    preferredLanguage: "preferred language",
    timezone: "time zone",
    announcementsOptOut: "announcements preference",
  },
};

/**
 * Records an account security event and enqueues its corresponding generic
 * notification job within the provided transaction.
 *
 * Persists ONLY identifiers, the action enum, changed field keys, and the notice kind;
 * never persists credentials, field values, OTPs, cookies, or JWTs.
 */
export async function recordAccountSecurityEvent(
  tx: Prisma.TransactionClient,
  input: {
    academyId: string;
    actorUserId: string;
    targetUserId: string;
    action: UserSecurityAction;
    inAppOnly?: boolean;
    changedFields?: AccountNoticeField[];
  },
): Promise<{ eventId: string; notificationJobId: string }> {
  const event = await tx.userSecurityEvent.create({
    data: {
      academyId: input.academyId,
      actorUserId: input.actorUserId,
      targetUserId: input.targetUserId,
      action: input.action,
    },
    select: { id: true },
  });

  const now = new Date();
  const job = await tx.notificationJob.create({
    data: {
      academyId: input.academyId,
      recipientUserId: input.targetUserId,
      kind: "ACCOUNT_SECURITY_NOTICE",
      dedupKey: `ACCOUNT_SECURITY_NOTICE:${event.id}`,
      scheduledFor: now,
      // Reserve direct old-number sends before commit. The queue cannot send them to the new number.
      ...(input.inAppOnly ? { status: "PROCESSING", attempts: 1 } : {}),
      payload: {
        action: input.action,
        inAppOnly: Boolean(input.inAppOnly),
        ...(input.changedFields?.length ? { changedFields: input.changedFields } : {}),
      },
    },
    select: { id: true },
  });

  return { eventId: event.id, notificationJobId: job.id };
}

export function composeAccountSecurityNotice(
  language: "ar" | "en",
  loginUrl: string,
  options?: {
    action?: UserSecurityAction | string;
    changedFields?: AccountNoticeField[];
  },
): string {
  const action = options?.action;

  const fields = options?.changedFields?.filter(
    (field): field is AccountNoticeField =>
      Object.prototype.hasOwnProperty.call(
        FIELD_LABELS[language],
        field,
      ),
  ) ?? [];

  let details: string;

  switch (action) {
    case "PASSWORD_RESET":
      details = language === "en"
        ? "Your account password was reset by the administration. Sign in using your temporary credentials to set a new password."
        : "تم إعادة تعيين كلمة المرور لحسابك من قبل الإدارة. يرجى تسجيل الدخول باستخدام بياناتك المؤقتة لتعيين كلمة مرور جديدة.";
      break;

    case "PASSWORD_CHANGED":
      details = language === "en"
        ? "Your account password was changed."
        : "تم تغيير كلمة المرور لحسابك.";
      break;

    case "SESSIONS_REVOKED":
      details = language === "en"
        ? "All active sessions for your account were signed out by the administration."
        : "تم تسجيل خروج جميع الجلسات النشطة لحسابك من قبل الإدارة.";
      break;

    case "ACCOUNT_DEACTIVATED":
      details = language === "en"
        ? "Your account has been deactivated by the administration."
        : "تم إيقاف حسابك من قبل الإدارة.";
      break;

    case "ACCOUNT_ACTIVATED":
      details = language === "en"
        ? "Your account has been activated by the administration."
        : "تم تفعيل حسابك من قبل الإدارة.";
      break;

    default: {
      if (fields.includes("phone") && fields.length === 1) {
        details = language === "en"
          ? "The phone number on your account was changed."
          : "تم تغيير رقم الهاتف المسجل في حسابك.";
      } else if (fields.length > 0) {
        const labels = fields
          .map((field) => FIELD_LABELS[language][field])
          .join(language === "en" ? ", " : "، ");

        details = language === "en"
          ? `Your account (${labels}) was updated.`
          : `تم تحديث (${labels}) في حسابك.`;
      } else {
        details = language === "en"
          ? "Your account information has changed."
          : "تم تغيير معلومات حسابك.";
      }
      break;
    }
  }

  const warning = language === "en"
    ? "If you did not request or expect this change, please contact the academy administration immediately."
    : "إذا لم تطلب هذا التغيير أو لم تكن تتوقعه، يرجى التواصل مع إدارة الأكاديمية فورًا.";

  const actionLabel = language === "en"
    ? "🔗 Access the platform:"
    : "🔗 الدخول إلى المنصة:";

  return [
    language === "en"
      ? "🔐 *Account Security Alert*"
      : "🔐 *تنبيه أمان الحساب*",
    "",
    language === "en"
      ? "Assalamu Alaikum!"
      : "السلام عليكم ورحمة الله وبركاته",
    "",
    details,
    "",
    warning,
    "",
    actionLabel,
    loginUrl,
  ].join("\n");
}

type PhoneChangeNotice = {
  notificationJobId: string;
  userId: string;
  oldPhone: string | null;
  language: "ar" | "en";
  action: UserSecurityAction;
  changedFields: AccountNoticeField[];
};

export async function sendPhoneChangeNotice(input: PhoneChangeNotice): Promise<{ status: "SENT" | "FAILED" }> {
  const url = platformUrl(`/${input.language}/login`);
  let sent = false;
  try {
    if (input.oldPhone && url) {
const message = composeAccountSecurityNotice(
  input.language,
  url,
  {
    action: input.action,
    changedFields: input.changedFields,
  },
);

const formattedMessage = formatNotificationMessage(
  message,
  input.language,
  url,
);

const result = await getMessagingProvider().sendText(
  {
    userId: input.userId,
    phone: input.oldPhone,
  },
  formattedMessage,
  {
    idempotencyKey:
      `notification-job:${input.notificationJobId}`,
  },
);
      sent = result.ok;
    }
  } catch {
    // Provider exceptions may include recipient data. Persist only the outcome.
  }
  const status = sent ? "SENT" : "FAILED";
  try {
    await prisma.notificationJob.update({
      where: { id: input.notificationJobId },
      data: { status, sentAt: sent ? new Date() : null, lastError: sent ? null : "Account notice delivery failed." },
      select: { id: true },
    });
  } catch {
    // The account transaction committed. Stale-job recovery will close this reserved job without retrying.
    return { status: "FAILED" };
  }
  return { status };
}

function listChangedFields(current: object, patch: object): AccountNoticeField[] {
  return TRACKED_ACCOUNT_FIELDS.filter((key) => {
    if (!Object.prototype.hasOwnProperty.call(patch, key)) return false;
    const value = Reflect.get(patch, key);
    if (value === undefined) return false;
    const previous = Reflect.get(current, key);
    if (value instanceof Date && previous instanceof Date) return value.getTime() !== previous.getTime();
    return value !== previous;
  });
}

/** Compare normalized scalar writes, including date-only fields represented as Date. */
export function accountFieldsChanged(current: object, patch: object): boolean {
  return Object.entries(patch).some(([key, value]) => {
    const previous = Reflect.get(current, key);
    if (value instanceof Date && previous instanceof Date) return value.getTime() !== previous.getTime();
    return value !== previous;
  });
}

export async function recordAccountUpdate(
  tx: Prisma.TransactionClient,
  actor: { id: string; academyId: string },
  target: { id: string; phone: string | null; preferredLanguage: string },
  patch: { phone?: string | null },
  action: UserSecurityAction = "ACCOUNT_UPDATED",
): Promise<PhoneChangeNotice | null> {
  const changedFields = listChangedFields(target, patch);
  const phoneChanged = patch.phone !== undefined && patch.phone !== target.phone;
  const { notificationJobId } = await recordAccountSecurityEvent(tx, {
    academyId: actor.academyId,
    actorUserId: actor.id,
    targetUserId: target.id,
    action,
    inAppOnly: phoneChanged,
    changedFields,
  });
  return phoneChanged
    ? {
        notificationJobId,
        userId: target.id,
        oldPhone: target.phone,
        language: target.preferredLanguage === "en" ? "en" : "ar",
        action,
        changedFields,
      }
    : null;
}
