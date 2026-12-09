import type {
  MessagingCredentials,
  MessagingRecipient,
} from "./types";

export type MessageLanguage = "ar" | "en";

export function resolveMessageLanguage(
  language?: string,
): MessageLanguage {
  return language === "ar" ? "ar" : "en";
}

export function composeCredentialsMessage(
  recipient: MessagingRecipient,
  credentials: MessagingCredentials,
  loginUrl: string,
): string {
  const language = resolveMessageLanguage(
    recipient.preferredLanguage,
  );

  const academy =
    credentials.academyName?.trim() || "ZarabicSchool";

  const name = recipient.displayName?.trim();

  if (language === "ar") {
    return [
      `🌿 *مرحبًا بك في ${academy}*`,
      "",
      name ? `السلام عليكم، ${name}` : "السلام عليكم،",
      "",
      "تم تفعيل حسابك بنجاح.",
      "",
      `👤 اسم المستخدم: ${credentials.username}`,
      `🔑 كلمة المرور المؤقتة: ${credentials.tempPassword}`,
      "",
      "يرجى تغيير كلمة المرور عند تسجيل الدخول لأول مرة.",
      "",
      "🔗 تسجيل الدخول:",
      loginUrl,
      "",
      "يرجى عدم مشاركة بيانات حسابك مع أي شخص.",
      "",
      `فريق ${academy}`,
    ].join("\n");
  }

  return [
    `🌿 *Welcome to ${academy}!*`,
    "",
    name ? `Assalamu Alaikum, ${name}` : "Assalamu Alaikum,",
    "",
    "Your account has been activated successfully.",
    "",
    `👤 Username: ${credentials.username}`,
    `🔑 Temporary password: ${credentials.tempPassword}`,
    "",
    "Please change your password when you first log in.",
    "",
    "🔗 Access your account:",
    loginUrl,
    "",
    "Please keep your login credentials private.",
    "",
    `${academy} Team`,
  ].join("\n");
}

export function formatNotificationMessage(
  message: string,
  language: MessageLanguage,
  destination: string | null,
  joinLink: string | null = null,
  /** B5-31: the academy's message brand (lib/branding.ts); the platform default when omitted. */
  brandName = "ZarabicSchool",
): string {
  const body = message.trim();

  if (!body) return "";

  const links = body.split(/\s+/);

  const hasActionLink = links.some(
    (word) =>
      word === destination ||
      word === joinLink,
  );

  const action =
    language === "ar"
      ? "🔗 متابعة التفاصيل:"
      : "🔗 View details:";

  return [
    `*${brandName}*`,
    "",
    body,
    ...(!hasActionLink && destination
      ? ["", action, destination]
      : []),
  ].join("\n");
}