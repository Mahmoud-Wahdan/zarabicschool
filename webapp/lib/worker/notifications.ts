import "server-only";

import { randomUUID } from "node:crypto";
import type { NotificationJob, Prisma } from "../../generated/prisma/client";

import {
  ANNOUNCEMENT_MAX_PER_BATCH,
  ANNOUNCEMENT_MAX_PER_HOUR,
  ANNOUNCEMENT_SENDS_PER_TICK,
} from "../config/announcements";
import {
  ADMIN_LATE_ALERT_MINUTES,
  LATE_START_SCAN_WINDOW_MINUTES,
  TEACHER_LATE_REMINDER_MINUTES,
} from "../config/lateness";
import { platformUrl, sessionJoinPlatformUrl } from "../config/platform-url";
import { jobHref, type InboxRole } from "../notifications/job-href";
import { writePaymentAudit } from "../payments/audit";
import { formatMoney } from "../payments/format";
import { DEFAULT_JOIN_WINDOW_MINUTES, joinWindowState } from "../config/session-join";
import { runSerializable } from "../credits/reservation";
import { processAutoMissedSessions } from "./auto-missed";
import { processMonthlyCreditExpiry } from "./credits";
import { processRenewals } from "../billing/renewal";
import { composeAccountSecurityNotice } from "../notifications/security-notices";
import { getMessagingProvider } from "../messaging/provider";
import { DELIVERY_UNCONFIRMED, LEGACY_OPENWA_UNCONFIRMED, WORKER_INTERRUPTED } from "../messaging/errors";
import { markGatewayRestricted, superviseGateway } from "../messaging/gateway-monitor";
import { replaceRawZoomLinks } from "../messaging/zoom-link-guard";
import { isWhatsAppDeliveryReady } from "../messaging/readiness";
import { prisma } from "../prisma";
import { getAcademyMessageBrand } from "../branding";
import { getJoinWindowMinutes } from "../sessions/join-window";
import { monthKeyRangeUtc, previousMonthKey } from "../reports/month-key";
import { resolveReportLanguage, type ReportLanguageCode } from "../reports/report-language";
import { isSession1ReportsReady } from "../reports/session1-ready";
import { buildDailyScheduleMessage, DAILY_SCHEDULE_KIND, planDailySchedules, withinDailyScheduleWindow } from "../notifications/daily-schedule";
import { buildTeacherReportDigest, planTeacherReportDigests, TEACHER_REPORT_DIGEST_KIND } from "../notifications/report-digest";
import { addWeeksInTimeZone } from "../schedules/recurrence";
import { generateSeriesWeek, parseSeriesRule, SeriesRuleError, type SeriesForGeneration } from "../schedules/series";
import { logEvent } from "../observability/logger";
import {
  formatNotificationMessage,
} from "../messaging/templates";
import { localeDateTimeFormat } from "../schedules/display";
const POLL_BATCH = 50;
const EXTENSION_HORIZON_MS = 14 * 24 * 60 * 60 * 1000;
// 24h scan window (owner decision 2026-10-14, Phase 5 review F-10): a worker outage no
// longer silently drops reminders and the red flag; unique dedup keys still guarantee
// each nudge/flag happens exactly once.
const LATE_REPORT_WINDOW_MS = 24 * 60 * 60 * 1000;
const LATE_REPORT_FOLLOWUP_MS = 15 * 60 * 1000;
const LATE_REPORT_FLAG_MS = 30 * 60 * 1000;
// Monthly-report missing reminders fire on the 1st and 3rd of each month, in the
// TEACHER's local calendar (CONFIRMED by the owner 2026-10-26 — CONTEXT §9).
const MONTHLY_REPORT_REMINDER_DAYS = [1, 3];
// Still missing after the last reminder → a MONTHLY_REPORT_MISSING teacher flag for
// the Admin (owner decision 7; timing CONFIRMED 2026-10-26). Days 4–7 of the
// teacher's local month form a scan window so a worker outage on the 4th does not
// drop the flag; the partial unique index keeps it to one flag per teacher and month.
const MONTHLY_REPORT_FLAG_FIRST_DAY = 4;
const MONTHLY_REPORT_FLAG_LAST_DAY = 7;
// Delivery hardening (WhatsApp slice, 2026-10-25). A TRANSIENT provider failure
// (gateway rate limit) is retried with a growing delay up to MAX_SEND_ATTEMPTS sends
// in total; a gateway/session outage holds the job without using an attempt; a
// permanent failure (bad number, auth) goes straight to FAILED. CREDENTIALS jobs are never
// produced here (the approval route sends them directly), so the worker can
// never re-send a password.
const MAX_SEND_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [2 * 60 * 1000, 10 * 60 * 1000];
// A job left in PROCESSING this long means the process died mid-send. It is
// marked FAILED, never re-sent automatically (the message may have gone out).
const STALE_PROCESSING_MS = 10 * 60 * 1000;
// Pause between two sends of one tick: WhatsApp gateways are unofficial and bursts raise
// the ban risk (CONTEXT §8).
const SEND_SPACING_MS = 1_000;

function isReportNudgeKind(kind: string) {
  return kind === "REPORT_REMINDER" || kind === "REPORT_REMINDER_FOLLOWUP";
}

/** Late-start steps (a) teacher reminder and (b) Admin alert — lib/config/lateness.ts. */
function isLateStartKind(kind: string) {
  return kind === "TEACHER_LATE_START" || kind === "TEACHER_LATE_START_ADMIN";
}

function formatSessionTime(instant: Date, timeZone: string, language: "ar" | "en"): string {
  return localeDateTimeFormat(language === "en" ? "en-GB" : "ar-EG-u-nu-latn", { timeZone, dateStyle: "medium", timeStyle: "short" }).format(instant);
}

function formatMonthLabel(monthKey: string, language: string): string {
  const year = Number(monthKey.slice(0, 4));
  const month = Number(monthKey.slice(5, 7));
  if (!year || !month) return monthKey;
  const instant = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat(language === "en" ? "en-GB" : language === "ar" ? "ar-EG-u-nu-latn" : language, { timeZone: "UTC", month: "long", year: "numeric" }).format(instant);
}

/** Local calendar day for a teacher's timezone (DST-safe via Intl, CONTEXT §6). */
function localDayOfMonth(instant: Date, timeZone: string): number | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", { timeZone, day: "2-digit" }).formatToParts(instant);
    const day = parts.find((part) => part.type === "day")?.value;
    return day ? Number(day) : null;
  } catch {
    return null;
  }
}

type JobWithRelations = NotificationJob & {
 isTrialSession?: boolean;
  recipientUser: { id: string; role: InboxRole; phone: string | null; isActive: boolean; preferredLanguage: string; timezone: string };
  session: {
    scheduledStart: Date;
    scheduledEnd: Date;
    timezone: string;
    status: string;
    subject: { nameAr: string; nameEn: string };
    teacher?: { userId: string; user: { displayName: string } };
    /** Roster, so a message can say who the class is with (a guardian sees only their children). */
    students?: { student: { userId: string; guardian: { userId: string } | null; user: { displayName: string } } }[];
  } | null;
  report?: {
    language: string;
    student: { user: { displayName: string } };
    session: { scheduledEnd: Date; timezone: string; subject: { nameAr: string; nameEn: string } };
  } | null;
  
  monthlyReport?: {
    id: string;
    monthKey: string;
    language: string;
    student: { user: { displayName: string } };
  } | null;
  /** ADMIN_MESSAGE body, loaded from admin_messages at send time (never stored on the job). */
  adminMessageBody?: string | null;
  /** ANNOUNCEMENT text, loaded from announcements at send time (never stored on the job). */
  announcement?: { title: string; body: string } | null;
};

/**
 * "Who is this class with" lines, by recipient (owner, 2026-12-06): the teacher sees the
 * students, a student sees the teacher, a guardian sees only their own children on the
 * roster plus the teacher, and staff see both.
 */
function rosterLines(job: JobWithRelations, language: "ar" | "en"): string[] {
  const role = job.recipientUser.role;
  const rows = job.session?.students ?? [];
  const separator = language === "en" ? ", " : "، ";
  const teacherName = job.session?.teacher?.user.displayName;
  const teacherLine = teacherName ? [`👨‍🏫 ${language === "en" ? "Teacher" : "المعلم"}: ${teacherName}`] : [];
  const studentsLine = rows.length
    ? [`👥 ${language === "en" ? "Students" : "الطلاب"}: ${rows.map((row) => row.student.user.displayName).join(separator)}`]
    : [];
  if (role === "TEACHER") return studentsLine;
  if (role === "STUDENT") return teacherLine;
  if (role === "GUARDIAN") {
    const own = rows.filter((row) => row.student.guardian?.userId === job.recipientUser.id);
    const childLine = own.length
      ? [`👤 ${language === "en" ? "For" : "الطالب"}: ${own.map((row) => row.student.user.displayName).join(separator)}`]
      : [];
    return [...childLine, ...teacherLine];
  }
  return [...teacherLine, ...studentsLine];
}

function durationLine(session: { scheduledStart: Date; scheduledEnd: Date }, language: "ar" | "en"): string {
  const minutes = Math.round((session.scheduledEnd.getTime() - session.scheduledStart.getTime()) / 60_000);
  return language === "en" ? `⏱️ Duration: ${minutes} minutes` : `⏱️ المدة: ${minutes} دقيقة`;
}

// Exported for the late-report chain unit tests (message/time assertions).
export function composeJobMessage(job: JobWithRelations, joinWindowMinutes = DEFAULT_JOIN_WINDOW_MINUTES): string {
  // Templates in Arabic + English by the RECIPIENT's language; times rendered in the
  // RECIPIENT's IANA timezone when known, falling back to the session's (Batch D).
  const language: "ar" | "en" = job.recipientUser.preferredLanguage === "en" ? "en" : "ar";
  
if (job.kind === "TRIAL_REQUESTED") {
  return language === "en"
    ? [
        "📩 *New Free Trial Request*",
        "",
        "A new free trial request has been submitted.",
        "",
        "Please review the request and confirm a suitable lesson time.",
      ].join("\n")
    : [
        "📩 *طلب حصة تجريبية جديد*",
        "",
        "تم تقديم طلب جديد لحصة تجريبية مجانية.",
        "",
        "يرجى مراجعة الطلب وتحديد موعد مناسب للحصة.",
      ].join("\n");
}

if (job.kind === "TRIAL_REQUEST_RECEIVED") {
  return language === "en"
    ? [
        "🌿 *Free Trial Request Received!*",
        "",
        "Assalamu Alaikum!",
        "",
        "Thank you for choosing our academy.",
        "We have received your free trial request.",
        "",
        "Our team will review your preferred time and confirm your lesson.",
        "",
        "We look forward to meeting you!",
      ].join("\n")
    : [
        "🌿 *تم استلام طلب الحصة التجريبية*",
        "",
        "السلام عليكم ورحمة الله وبركاته",
        "",
        "شكرًا لاختياركم أكاديميتنا.",
        "تم استلام طلب الحصة التجريبية المجانية بنجاح.",
        "",
        "سيقوم فريقنا بمراجعة الموعد المفضل وتأكيد الحصة.",
        "",
        "نتطلع للقائكم!",
      ].join("\n");
}
if (job.kind === "TRIAL_SCHEDULED") {
  if (!job.session) return "";

  const subject =
    language === "en"
      ? job.session.subject.nameEn
      : job.session.subject.nameAr;

  const timeZone =
    job.recipientUser.timezone ||
    job.session.timezone;

  const time = formatSessionTime(
    job.session.scheduledStart,
    timeZone,
    language,
  );

  const duration = Math.round(
    (
      job.session.scheduledEnd.getTime() -
      job.session.scheduledStart.getTime()
    ) / 60_000,
  );

  const isTeacher =
    job.recipientUser.role === "TEACHER";

  if (language === "en") {
    return [
      isTeacher
        ? "📚 *New Free Trial Lesson Assigned*"
        : "🎉 *Your Free Trial Is Confirmed!*",
      "",
      "Assalamu Alaikum!",
      "",
      `📚 Subject: ${subject}`,
      `📅 Date & time: ${time}`,
      `🌍 Time zone: ${timeZone}`,
      `⏱️ Duration: ${duration} minutes`,
      ...rosterLines(job, "en"),
      "",
      isTeacher
        ? "Please prepare for your trial lesson."
        : "We look forward to welcoming you to your free trial lesson.",
      "",
      `The join link opens ${joinWindowMinutes} minutes before the lesson.`,
      "",
      "Please check your dashboard for lesson details.",
    ].join("\n");
  }

  return [
    isTeacher
      ? "📚 *تم إسناد حصة تجريبية جديدة إليك*"
      : "🎉 *تم تأكيد الحصة التجريبية!*",
    "",
    "السلام عليكم ورحمة الله وبركاته",
    "",
    `📚 المادة: ${subject}`,
    `📅 التاريخ والوقت: ${time}`,
    `🌍 المنطقة الزمنية: ${timeZone}`,
    `⏱️ المدة: ${duration} دقيقة`,
    ...rosterLines(job, "ar"),
    "",
    isTeacher
      ? "يرجى الاستعداد للحصة التجريبية."
      : "نتطلع لاستقبالكم في الحصة التجريبية المجانية.",
    "",
    `سيتم فتح رابط الدخول قبل الحصة بـ ${joinWindowMinutes} دقيقة.`,
    "",
    "يمكنكم مراجعة التفاصيل من لوحة التحكم.",
  ].join("\n");
}

if (job.kind === "TRIAL_DECLINED") {
  return language === "en"
    ? [
        "📅 *Free Trial Request Update*",
        "",
        "Assalamu Alaikum!",
        "",
        "Unfortunately, we could not confirm your requested free trial time.",
        "",
        "You can request another suitable time through your dashboard.",
        "",
        "We look forward to welcoming you soon.",
      ].join("\n")
    : [
        "📅 *تحديث طلب الحصة التجريبية*",
        "",
        "السلام عليكم ورحمة الله وبركاته",
        "",
        "نعتذر عن عدم إمكانية تأكيد الموعد المطلوب للحصة التجريبية.",
        "",
        "يمكنكم تقديم طلب بموعد آخر مناسب من خلال لوحة التحكم.",
        "",
        "نتطلع للقائكم قريبًا.",
      ].join("\n");
}

if (job.kind === "TRIAL_COMPLETED") {
  return language === "en"
    ? [
        "🌟 *Free Trial Completed!*",
        "",
        "Thank you for joining your free trial lesson.",
        "",
        "We hope you enjoyed your learning experience.",
        "",
        "Visit your dashboard for the next steps.",
      ].join("\n")
    : [
        "🌟 *تم الانتهاء من الحصة التجريبية*",
        "",
        "شكرًا لانضمامكم إلى الحصة التجريبية.",
        "",
        "نتمنى أن تكونوا قد استمتعتم بتجربة التعلم معنا.",
        "",
        "يمكنكم متابعة الخطوات القادمة من لوحة التحكم.",
      ].join("\n");
}

if (job.kind === "TRIAL_CONVERSION_INVITATION") {
  return language === "en"
    ? [
        "🚀 *Continue Your Learning Journey*",
        "",
        "We would love to help you continue learning Arabic and Quran with us.",
        "",
        "Explore your available learning options through your account.",
      ].join("\n")
    : [
        "🚀 *استكمل رحلتك التعليمية معنا*",
        "",
        "يسعدنا مساعدتكم على مواصلة تعلم اللغة العربية والقرآن الكريم.",
        "",
        "يمكنكم الاطلاع على خيارات التعلم المتاحة من خلال حسابكم.",
      ].join("\n");
}
  if (job.kind === "ACCOUNT_SECURITY_NOTICE") {
    const url = platformUrl(`/${language}/login`);
    const payload = (job.payload as { action?: string; changedFields?: string[] } | null) ?? null;
    return url
      ? composeAccountSecurityNotice(language, url, {
          action: typeof payload?.action === "string" ? payload.action : undefined,
          changedFields: Array.isArray(payload?.changedFields)
            ? (payload.changedFields as import("../notifications/security-notices").AccountNoticeField[])
            : undefined,
        })
      : "";
  }

  // Session 1 (owner, 2026-10-18 — CONTEXT §8/§9): the report notice is composed
  // in the REPORT's language when a template exists (all five today), else the
  // recipient's locale. Never any hardcoded minutes or free text from the job row.
  if (job.kind === "REPORT_SUBMITTED" && job.report) {
    const reportLanguage = resolveReportLanguage(job.report.language);
    const subject = reportLanguage === "ar" ? job.report.session.subject.nameAr : job.report.session.subject.nameEn;
    const studentName = job.report.student.user.displayName;
    const timeZone = job.recipientUser.timezone || job.report.session.timezone;
    const time = localeDateTimeFormat(
      reportLanguage === "ar" ? "ar-EG-u-nu-latn" : reportLanguage === "en" ? "en-GB" : reportLanguage,
      { timeZone, dateStyle: "medium", timeStyle: "short" },
    ).format(job.report.session.scheduledEnd);
    const templates: Record<ReportLanguageCode, string> = {
      ar: `تقرير جديد متاح للطالب ${studentName} بعد حصة ${subject} التي انتهت في ${time}. يمكنك مراجعته من لوحة التحكم.`,
      en: `A new report for ${studentName} is available after the ${subject} session that ended at ${time}. Review it on your dashboard.`,
      fr: `Un nouveau rapport pour ${studentName} est disponible après le cours de ${subject} qui s'est terminé à ${time}. Consultez-le sur votre tableau de bord.`,
      de: `Ein neuer Bericht für ${studentName} ist nach der ${subject}-Unterrichtsstunde verfügbar, die um ${time} endete. Sehen Sie ihn sich im Dashboard an.`,
      tr: `${studentName} için ${subject} dersi sona erdikten sonra (${time}) yeni bir rapor hazır. Panelden inceleyebilirsiniz.`,
    };
    return templates[reportLanguage];
  }
  if (job.kind === "MONTHLY_REPORT_SUBMITTED" && job.monthlyReport) {
    // Composed in the report's language (CONTEXT §9); the month label follows it.
    const reportLanguage = resolveReportLanguage(job.monthlyReport.language);
    const studentName = job.monthlyReport.student.user.displayName;
    const month = formatMonthLabel(job.monthlyReport.monthKey, reportLanguage);
    const templates: Record<ReportLanguageCode, string> = {
      ar: `التقرير الشهري لـ ${studentName} لشهر ${month} أصبح متاحًا. يمكنك مراجعته من لوحة التحكم.`,
      en: `The monthly report for ${studentName} (${month}) is now available. Review it on your dashboard.`,
      fr: `Le rapport mensuel de ${studentName} (${month}) est disponible. Consultez-le sur votre tableau de bord.`,
      de: `Der Monatsbericht für ${studentName} (${month}) ist jetzt verfügbar. Sehen Sie ihn sich im Dashboard an.`,
      tr: `${studentName} için aylık rapor (${month}) hazır. Panelden inceleyebilirsiniz.`,
    };
    return templates[reportLanguage];
  }
  if (job.kind === "ANNOUNCEMENT" && job.announcement) {
    // Admin/Supervisor announcement to everyone: their own text, verbatim.
    return `${job.announcement.title}\n\n${job.announcement.body}`;
  }
  if (job.kind === "ADMIN_MESSAGE" && job.adminMessageBody) {
    // Admin individual message: the Admin's own text, verbatim (Admin-only feature).
    return job.adminMessageBody;
  }
  if (job.kind === "MONTHLY_REPORT_REMINDER") {
    // Operational nudge to the TEACHER (recipient locale ar/en): missing monthly
    // reports for the previous month. The month/count come from the redacted
    // payload (ids/keys only — never message content, CONTEXT §5/§24).
    const payload = (job.payload as { monthKey?: unknown; missingCount?: unknown } | null) ?? null;
    const monthKey = typeof payload?.monthKey === "string" ? payload.monthKey : "";
    const missingCount = typeof payload?.missingCount === "number" ? payload.missingCount : 0;
    const month = monthKey ? formatMonthLabel(monthKey, language) : "";
    return language === "en"
      ? `Reminder: ${missingCount} monthly report${missingCount === 1 ? "" : "s"} for ${month} still missing. Please submit them from the monthly reports page.`
      : `تذكير: لديك ${missingCount} تقرير شهري مفقود لشهر ${month}. يرجى إرسالها من صفحة التقارير الشهرية.`;
  }
  if (job.session) {
    const subject = language === "en" ? job.session.subject.nameEn : job.session.subject.nameAr;
    const timeZone = job.recipientUser.timezone || job.session.timezone;
    // Late-report nudges reference the scheduled END ("the session that ended at …");
    // session reminders reference the start (Phase 5 review F-08).
    const anchor = isReportNudgeKind(job.kind) ? job.session.scheduledEnd : job.session.scheduledStart;
    const time = formatSessionTime(anchor, timeZone, language);
    // Join links (owner, 2026-10-26): NEVER the raw Zoom link in any WhatsApp message.
    // Only the platform's join redirect, and only while its join window is open at
    // send time — before the window the text says when it opens instead of a link
    // that would answer "not yet open".
    const windowOpen = joinWindowState(job.session.scheduledStart, job.session.scheduledEnd, new Date(), joinWindowMinutes) === "open";
    const joinUrl = windowOpen && job.sessionId ? sessionJoinPlatformUrl(job.sessionId) : null;
    if (job.kind === "ROSTER_REMOVED") {
      // S-07 (D18): removed from a group session; the time in the recipient's zone, no link.
      return language === "en"
        ? `A student was removed from the ${subject} session on ${time} (${timeZone}). That session's credit is back in the package.`
        : `تمت إزالة الطالب من حصة ${subject} بتاريخ ${time} (${timeZone}). عادت حصة الرصيد إلى الباقة.`;
    }
    if (job.kind === "TEACHER_LATE_START") {
      return (language === "en"
        ? [
            "⏰ *Your class has not started yet*",
            "",
            `📚 Subject: ${subject}`,
            `🕒 Started at: ${time} (${timeZone})`,
            ...rosterLines(job, language),
            "",
            "The session link has not been opened yet. Please join now.",
            ...(joinUrl ? ["", "🔗 Join your class:", joinUrl] : []),
          ]
        : [
            "⏰ *لم تبدأ حصتك بعد*",
            "",
            `📚 المادة: ${subject}`,
            `🕒 موعد البدء: ${time} (${timeZone})`,
            ...rosterLines(job, language),
            "",
            "لم يتم فتح رابط الحصة بعد. يرجى الدخول الآن.",
            ...(joinUrl ? ["", "🔗 الدخول إلى الحصة:", joinUrl] : []),
          ]).join("\n");
    }
    if (job.kind === "TEACHER_LATE_START_ADMIN") {
      return (language === "en"
        ? [
            "⚠️ *Class not started*",
            "",
            `📚 Subject: ${subject}`,
            `🕒 Started at: ${time} (${timeZone})`,
            ...rosterLines(job, language),
            "",
            "The teacher has not opened the session link yet.",
          ]
        : [
            "⚠️ *حصة لم تبدأ*",
            "",
            `📚 المادة: ${subject}`,
            `🕒 موعد البدء: ${time} (${timeZone})`,
            ...rosterLines(job, language),
            "",
            "لم يفتح المعلم رابط الحصة بعد.",
          ]).join("\n");
    }
    if (language === "en") {
if (job.kind === "SESSION_START") {
  return [
    "🟢 *Your class has started!*",
    "",
    `📚 Subject: ${subject}`,
    `🕒 Scheduled time: ${time}`,
    "",
    "Please join your class through our platform.",
    ...(joinUrl
      ? ["", "🔗 Join your class:", joinUrl]
      : []),
  ].join("\n");
}
      if (job.kind === "REPORT_REMINDER") {
        return `The report for ${subject} (ended ${time}, ${timeZone}) is still missing. Please submit it.`;
      }
      if (job.kind === "REPORT_REMINDER_FOLLOWUP") {
        return `Reminder: the report for ${subject} (ended ${time}) is still missing.`;
      }
      return [
  "🔔 *Upcoming Class Reminder*",
  "",
  "Assalamu Alaikum!",
  "",
  `📚 Subject: ${subject}`,
  `📅 Date & time: ${time}`,
  `🌍 Time zone: ${timeZone}`,
  durationLine(job.session, language),
  ...rosterLines(job, language),
  "",
  joinUrl
    ? "Your class is ready to join through the platform."
    : `The join link opens ${joinWindowMinutes} minutes before the class.`,
  ...(joinUrl
    ? ["", "🔗 Join your class:", joinUrl]
    : []),
].join("\n");}

if (job.kind === "SESSION_START") {
  return [
    "🟢 *بدأ موعد حصتك الآن!*",
    "",
    `📚 المادة: ${subject}`,
    `🕒 الموعد المحدد: ${time}`,
    "",
    "يرجى الانضمام إلى الحصة من خلال المنصة.",
    ...(joinUrl
      ? ["", "🔗 الدخول إلى الحصة:", joinUrl]
      : []),
  ].join("\n");
}
    if (job.kind === "REPORT_REMINDER") {
      return `لديك تقرير غير مسجل لحصة ${subject} التي انتهت في ${time} (${timeZone}).`;
    }
    if (job.kind === "REPORT_REMINDER_FOLLOWUP") {
      return `التقرير ما زال ناقصاً لحصة ${subject} المنتهية في ${time}. يرجى تسجيله.`;
    }
   return [
  "🔔 *تذكير بموعد الحصة القادمة*",
  "",
  "السلام عليكم ورحمة الله وبركاته",
  "",
  `📚 المادة: ${subject}`,
  `📅 التاريخ والوقت: ${time}`,
  `🌍 المنطقة الزمنية: ${timeZone}`,
  durationLine(job.session, language),
  ...rosterLines(job, language),
  "",
  joinUrl
    ? "يمكنك الدخول إلى الحصة من خلال المنصة."
    : `سيتم فتح رابط الدخول قبل الحصة بـ ${joinWindowMinutes} دقيقة.`,
  ...(joinUrl
    ? ["", "🔗 الدخول إلى الحصة:", joinUrl]
    : []),
].join("\n");  }
  if (job.kind === "SESSION_REQUEST") {
    // Outage/absence requests land in the Admin/Supervisor queue (CONTEXT §6);
    // these jobs carry no session link, so no join URL or schedule is involved.
    return language === "en"
      ? "A new outage/absence request is waiting for review."
      : "طلب غياب/عطل جديد في انتظار مراجعة الإدارة.";
  }
  if (job.kind === "BALANCE_NEGATIVE") {
    // Admin-only flag (Phase 6): a settlement drove a subscription negative.
    // No amounts are included — the Admin reviews the ledger in the dashboard.
    return language === "en"
      ? "A student package balance went negative after a session settlement. Please review it in the payroll dashboard."
      : "أصبح رصيد باقة أحد الطلاب سالبًا بعد تسوية حصة. يرجى مراجعته من لوحة الرواتب.";
  }
  if (job.kind === "SETTLED_WITHOUT_SUBSCRIPTION") {
    // Admin-only flag (Phase 6 A5/P8): an attended session was approved for a student
    // with no active package — the teacher was credited, nothing was deducted.
    return language === "en"
      ? "A session report was approved for a student without an active package: the teacher was credited, no session was deducted. Please review it."
      : "تم اعتماد تقرير حصة لطالب ليس لديه باقة نشطة: تمت إضافة أجر المعلم ولم يُخصم أي رصيد. يرجى المراجعة.";
  }
  if (job.kind === "SETTLED_OUTSIDE_PACKAGE_PERIOD") {
    // Admin-only flag (I-2, 2026-10-27): no package covered the session date, so the
    // session was deducted from the student's ACTIVE package outside its period.
    return language === "en"
      ? "A session was deducted from a student package outside that package's period (no package covered the session date). Please review it."
      : "تم خصم حصة من باقة طالب خارج فترة الباقة (لم تغطِّ أي باقة تاريخ الحصة). يرجى المراجعة.";
  }
  if (job.kind === "ATTENDANCE_RESOLVED") {
    // Admin-only notice (S-01, D2): a manual attendance resolution was recorded.
    return language === "en"
      ? "A student's attendance was resolved manually for an ended session. The teacher is not credited by it; review it on the session page."
      : "تم تسجيل حضور طالب يدويًا لحصة منتهية. لا يُضاف للمعلم أجر بسببه؛ راجِعه من صفحة الحصة.";
  }
  if (job.kind === "ATTENDANCE_RESOLUTION_MISMATCH") {
    // Admin-only flag (S-01, D36b): the approved teacher report disagrees with the
    // manual resolution. Nothing changed automatically; the resolution stands.
    return language === "en"
      ? "An approved teacher report disagrees with a manual attendance resolution. Nothing was changed automatically; review the session and correct it with an adjustment if needed."
      : "تقرير معلم معتمد يخالف تسجيل حضور يدوي. لم يتغير شيء تلقائيًا؛ راجِع الحصة وصحّحها بقيد تعديل عند الحاجة.";
  }
  if (job.kind === "PAYMENT_ANOMALY") {
    // Admin-only flag (Phase 6 A1): a signed payment event (dispute, refund, void, or
    // mismatch) that did not move money and needs a human look. Reason code only — no
    // amounts, no payer data.
    const reason = (job.payload as { reason?: unknown } | null)?.reason;
    const isDisputeOrRefund =
      reason === "PAID_INVOICE_REFUNDED" || reason === "PAID_INVOICE_VOIDED";
    if (isDisputeOrRefund) {
      return language === "en"
        ? "Payment alert: a provider refund or void/dispute event was received for a paid invoice. Review the Payment Audit & Chargeback Evidence page."
        : "تنبيه مالي: ورد إشعار استرداد أو إلغاء/اعتراض من بوابة الدفع لفاتورة مدفوعة. راجع صفحة التدقيق المالي ومستندات الإثبات.";
    }
    return language === "en"
      ? "A payment event needs your review (no money was moved automatically). Check the payments audit page."
      : "حدث دفع يحتاج إلى مراجعتك (لم تُنفَّذ أي حركة مالية تلقائيًا). راجع صفحة سجل المدفوعات.";
  }
  // Automatic renewal (D51/D52/D58): no amounts, no card data; every payer notice
  // after a charge offers the cancel option. Final wording waits for the owner (D57).
  const cancelOption =
    language === "en"
      ? "You can cancel automatic renewal at any time from the Payments page in the academy app."
      : "يمكنك إلغاء التجديد التلقائي في أي وقت من صفحة المدفوعات في تطبيق الأكاديمية.";
  if (job.kind === "RENEWAL_SIGNUP") {
    // D57 receipt at sign-up: terms, frequency and how to cancel (owner wording pending).
    return language === "en"
      ? `Automatic monthly renewal is on. The first payment covers this month; the same amount is charged on the same day each month (or the month's last day if that day does not exist). No refund is made for a month already paid. ${cancelOption}`
      : `تم تفعيل التجديد الشهري التلقائي. الدفعة الأولى تغطي هذا الشهر، ويُخصم نفس المبلغ في نفس اليوم من كل شهر (أو آخر يوم في الشهر إن لم يوجد ذلك اليوم). لا يُسترد مبلغ شهر مدفوع. ${cancelOption}`;
  }
  if (job.kind === "RENEWAL_PAID") {
    return language === "en"
      ? `Your monthly package was renewed automatically and the new month's sessions were added. ${cancelOption}`
      : `تم تجديد الباقة الشهرية تلقائيًا وأُضيفت حصص الشهر الجديد. ${cancelOption}`;
  }
  if (job.kind === "RENEWAL_FAILED") {
    return language === "en"
      ? `The automatic renewal charge of your monthly package did not go through. Please check your card. ${cancelOption}`
      : `لم تنجح عملية الدفع للتجديد التلقائي للباقة الشهرية. يرجى مراجعة البطاقة. ${cancelOption}`;
  }
  if (job.kind === "RENEWAL_PAST_DUE") {
    return language === "en"
      ? `Your monthly package ended without a successful renewal payment. You have three days before new sessions can no longer be booked. ${cancelOption}`
      : `انتهت الباقة الشهرية دون نجاح دفع التجديد. أمامك ثلاثة أيام قبل إيقاف حجز حصص جديدة. ${cancelOption}`;
  }
  if (job.kind === "RENEWAL_PAST_DUE_ADMIN") {
    return language === "en"
      ? "A monthly package ended without a successful automatic renewal payment; its 3-day grace has started. Review it on the subscriptions page."
      : "انتهت باقة شهرية دون نجاح دفع التجديد التلقائي وبدأت مهلة الأيام الثلاثة. راجِعها من صفحة الاشتراكات.";
  }
  if (job.kind === "RENEWAL_CANCELLED") {
    return language === "en"
      ? "Automatic renewal was cancelled. No further charges will be made; the sessions already paid for stay usable until the current period ends."
      : "تم إلغاء التجديد التلقائي. لن تُخصم أي مبالغ أخرى، وتبقى الحصص المدفوعة متاحة حتى نهاية الفترة الحالية.";
  }
  if (job.kind === "RENEWAL_CANCELLED_ADMIN") {
    return language === "en"
      ? "Automatic renewal of a monthly package was cancelled by the academy. The payer was informed."
      : "تم إلغاء التجديد التلقائي لباقة شهرية من الأكاديمية، وتم إبلاغ ولي الأمر.";
  }
  if (job.kind === "INVOICE_PAYMENT_LINK") {
    // S-13 (a) / D6: the platform invoices page of the payer (a server-chosen path in
    // the payload), in the recipient's language — never a Paymob URL, never an amount.
    const path = (job.payload as { path?: unknown } | null)?.path;
    // Batch 5 B5-10: the link names its 7-day payment-link row; the page reports it once expired or replaced.
    const linkId = (job.payload as { linkId?: unknown } | null)?.linkId;
    const linkQuery = typeof linkId === "string" && /^[0-9a-f-]{36}$/i.test(linkId) ? `?link=${linkId}` : "";
    const link = path === "/guardian/invoices" || path === "/student/invoices" ? platformUrl(`/${language}${path}${linkQuery}`) : null;
    if ((job.payload as { copy?: boolean } | null)?.copy) {
      return language === "en"
        ? `The academy has issued an invoice for your classes. Your guardian handles payment.${link ? ` View your copy: ${link}` : ""}`
        : `أصدرت الأكاديمية فاتورة لحصصك. يتولى ولي أمرك الدفع.${link ? ` للاطلاع على نسختك: ${link}` : ""}`;
    }
    return language === "en"
      ? `You have an invoice waiting for payment at the academy.${link ? ` Pay it here: ${link}` : " Open the academy app to pay it."}`
      : `لديك فاتورة في انتظار الدفع في الأكاديمية.${link ? ` يمكنك الدفع من هنا: ${link}` : " افتح تطبيق الأكاديمية للدفع."}`;
  }
  if (job.kind === "REFUND_REQUEST_RECEIVED") {
    // S-15 (D74): Admin in-app notice (recorded SENT, never sent to WhatsApp); ids only.
    return language === "en"
      ? "A payer asked for a refund. Open the invoices page to refund or reject it."
      : "طلب أحد أولياء الأمور أو الطلاب استرداد مبلغ. افتح صفحة الفواتير للاسترداد أو الرفض.";
  }
  if (job.kind === "REFUND_REQUEST_APPROVED" || job.kind === "REFUND_REQUEST_REJECTED") {
    // S-15 (D74): the payer, in their language, with the platform invoices page (a
    // server-chosen path). Approved: the amount refunded to the same card; rejected: the
    // Admin's reason.
    const payload = (job.payload ?? {}) as { path?: unknown; amountMinor?: unknown; currency?: unknown; reason?: unknown };
    const link = payload.path === "/guardian/invoices" || payload.path === "/student/invoices" ? platformUrl(`/${language}${payload.path}`) : null;
    const more = link ? (language === "en" ? ` Details: ${link}` : ` التفاصيل: ${link}`) : "";
    if (job.kind === "REFUND_REQUEST_APPROVED") {
      const amount = typeof payload.amountMinor === "string" && /^\d+$/.test(payload.amountMinor) && typeof payload.currency === "string" && /^[A-Z]{3}$/.test(payload.currency)
        ? formatMoney(BigInt(payload.amountMinor), payload.currency, language)
        : null;
      return language === "en"
        ? `Your refund request was approved${amount ? `: ${amount} goes back to the same card` : ""}. It can take a few days to appear.${more}`
        : `تمت الموافقة على طلب الاسترداد${amount ? `: يُعاد ${amount} إلى نفس البطاقة` : ""}. قد يستغرق ظهوره بضعة أيام.${more}`;
    }
    const reason = typeof payload.reason === "string" ? payload.reason.trim().slice(0, 300) : "";
    return language === "en"
      ? `Your refund request was not approved.${reason ? ` Reason: ${reason}` : ""}${more}`
      : `لم تتم الموافقة على طلب الاسترداد.${reason ? ` السبب: ${reason}` : ""}${more}`;
  }
  if (job.kind === "TEACHER_PENDING_APPROVAL") {
    // Admin-only (S-02 / D9): a Supervisor added a teacher; ids only in the payload.
    return language === "en"
      ? "A Supervisor added a new teacher. Approve them and set the rate on the teachers page."
      : "أضاف أحد المشرفين معلمًا جديدًا. اعتمده وحدّد الأجر من صفحة المعلمين.";
  }
  if (job.kind === "OVERTIME_DECISION") {
    // Teacher notice after the Admin reviews an overtime claim — no amounts.
    return language === "en"
      ? "Your overtime claim was reviewed by the Admin. See the payroll page for your updated earnings."
      : "تمت مراجعة طلب الوقت الإضافي من قبل الإدارة. يمكنك مراجعة أرباحك المحدثة في صفحة الرواتب.";
  }
  if (job.kind === "REPORT_APPROVED") {
    // Kept for historical job rows enqueued before the Session 1 change (the family
    // is now notified on SUBMIT instead — owner, 2026-10-18).
    return language === "en"
      ? "The session report has been approved. You can review the homework and attachments on the dashboard."
      : "تم اعتماد تقرير الحصة. يمكنك مراجعة الواجب والمرفقات من لوحة التحكم.";
  }
  if (job.kind === "REPORT_REJECTED") {
    return language === "en"
      ? "Your session report was rejected. Please edit it and resubmit."
      : "تم رفض تقرير الحصة. يرجى تعديله وإعادة إرساله.";
  }
  // Batch 5 (owner, 2026-12-08 evening). No amounts in any of these messages.
  if (job.kind === "REPORT_REOPEN_REQUESTED") {
    return language === "en"
      ? "A teacher asked to submit a session report after its 7-day window. Review the request on the session page."
      : "طلب معلم إرسال تقرير حصة بعد انتهاء مهلة الأيام السبعة. راجِع الطلب من صفحة الحصة.";
  }
  if (job.kind === "REPORT_REOPEN_APPROVED") {
    return language === "en"
      ? "Your request was approved: you can submit the session report for 7 more days."
      : "تمت الموافقة على طلبك: يمكنك إرسال تقرير الحصة خلال 7 أيام إضافية.";
  }
  if (job.kind === "REPORT_REOPENED_FOR_CORRECTION") {
    return language === "en"
      ? "The academy reopened one of your approved session reports for correction. You can edit and resubmit it for 7 days."
      : "أعادت الأكاديمية فتح أحد تقارير حصصك المعتمدة للتصحيح. يمكنك تعديله وإعادة إرساله خلال 7 أيام.";
  }
  if (job.kind === "REPORT_REOPEN_REJECTED") {
    return language === "en"
      ? "Your request to submit a late session report was declined. Contact the academy for details."
      : "تم رفض طلب إرسال تقرير الحصة المتأخر. تواصل مع الأكاديمية لمعرفة التفاصيل.";
  }
  // Batch 5 B5-23 (Q15): ids only, never an amount.
  if (job.kind === "EARNINGS_INQUIRY_OPENED") {
    return language === "en"
      ? "A teacher asked a question about an earnings entry. Review it on the payroll page."
      : "أرسل معلم استفسارًا عن أحد قيود أجره. راجِعه من صفحة الرواتب.";
  }
  if (job.kind === "EARNINGS_INQUIRY_ANSWERED") {
    return language === "en"
      ? "The academy answered your earnings inquiry. Open your payroll page to read it."
      : "ردّت الأكاديمية على استفسارك عن الأجر. افتح صفحة الأجور للاطلاع على الرد.";
  }
  if (job.kind === "EARNINGS_INQUIRY_CLOSED") {
    return language === "en"
      ? "Your earnings inquiry was closed. Its history stays on your payroll page."
      : "تم إغلاق استفسارك عن الأجر. يبقى سجله في صفحة الأجور.";
  }
  if (job.kind === "LOW_CREDIT") {
    // Batch 5 B5-09 (Q8): lessons left only, never an amount.
    const payload = job.payload as { available?: unknown; path?: unknown } | null;
    const available = typeof payload?.available === "number" ? payload.available : 0;
    const path = payload?.path === "/guardian/invoices" || payload?.path === "/student/invoices" ? payload.path : null;
    const link = path ? platformUrl(`/${language}${path}`) : null;
    return language === "en"
      ? `Only ${available} bookable ${available === 1 ? "lesson is" : "lessons are"} left in the package. Renew it to keep classes on schedule.${link ? ` ${link}` : ""}`
      : `تبقّى ${available} ${available === 1 ? "حصة متاحة" : "حصص متاحة"} فقط في الباقة. جدّد الباقة للحفاظ على مواعيد الحصص.${link ? ` ${link}` : ""}`;
  }
  if (job.kind === "GROUP_PARTIAL_ATTENDANCE") {
    return language === "en"
      ? "A group session was only partly attended. Set the teacher's compensation for it manually in payroll."
      : "حصة جماعية حضرها بعض الطلاب فقط. حدّد أجر المعلم عنها يدويًا من صفحة الرواتب.";
  }
  if (job.kind === "PAYROLL_RECONCILIATION_REQUIRED") {
    return language === "en"
      ? "An attendance correction means a teacher was credited for a session that is no longer payable. Nothing was deducted automatically; review it in payroll."
      : "تصحيح حضور يعني أن معلمًا حصل على أجر حصة لم تعد مستحقة. لم يُخصم شيء تلقائيًا؛ راجِعها من صفحة الرواتب.";
  }
  if (job.kind === "SERIES_PAUSED") {
    return language === "en"
      ? "A recurring schedule paused temporarily because a student ran out of credit; it resumes automatically when credit is available."
      : "توقّف جدول حصص متكرر مؤقتاً لعدم توفر رصيد أحد الطلاب، وسيُستكمل تلقائياً عند توفر الرصيد.";
  }
  return language === "en" ? "You have a notification from the academy." : "لديك إشعار من الأكاديمية.";
}

async function sessionFullyReported(sessionId: string): Promise<boolean> {
  const [rosterCount, reportCount] = await Promise.all([
    prisma.sessionStudent.count({ where: { sessionId } }),
    prisma.report.count({ where: { sessionId, reportType: "SESSION_COMPLETION_REPORT" } }),
  ]);
  return rosterCount > 0 && reportCount >= rosterCount;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Session reminders/start notices are pointless once the session has ended. */
function isSessionNoticeKind(kind: string) {
  return (
    kind === "SESSION_REMINDER" ||
    kind === "SESSION_START" ||
    kind === "TRIAL_SCHEDULED"
  );
}

export async function recoverStaleProcessingJobs(now = new Date(), academyId?: string) {
  await prisma.notificationJob.updateMany({
    where: {
      status: "PROCESSING",
      updatedAt: { lt: new Date(now.getTime() - STALE_PROCESSING_MS) },
      ...(academyId ? { academyId } : {}),
    },
    data: { status: "FAILED", lastError: WORKER_INTERRUPTED },
  });
}

export async function processDueNotificationJobs(now = new Date(), academyId?: string) {
  // Batch 6: one gateway/session check per tick, before anything is claimed. While the
  // gateway is not sendable, every job stays PENDING with its attempts untouched, and
  // the send-time rules below apply unchanged once sending resumes.
  const provider = getMessagingProvider();
  if (!(await superviseGateway(provider, now)).sendable) return;
  // REPORT_SUBMITTED jobs (Session 1) carry a report link; the relation only exists
  // after the owner applies migration 20261018190000. Before that, no such jobs
  // exist (the enqueue gates on the same readiness check), so the include is
  // conditional and pre-migration sends keep working unchanged.
  const session1Ready = await isSession1ReportsReady();
  // Announcements never compete with time-critical kinds (session start notices,
  // late-start reminders): ordinary jobs get the full batch and are sent FIRST;
  // announcement jobs are fetched SEPARATELY, after them, and only up to the throttle
  // budget (lib/config/announcements.ts: per-tick send count + rolling-hour cap). The
  // spacing between announcements comes from each job's staggered eligible time, so
  // the tick never sleeps for them (review #3). Jobs over budget simply stay PENDING.
  const sentLastHour = await prisma.notificationJob.count({
    where: { kind: "ANNOUNCEMENT", status: "SENT", sentAt: { gte: new Date(now.getTime() - 60 * 60 * 1000) } },
  });
  const announcementBudget = Math.max(
    0,
    Math.min(ANNOUNCEMENT_SENDS_PER_TICK, ANNOUNCEMENT_MAX_PER_BATCH, ANNOUNCEMENT_MAX_PER_HOUR - sentLastHour),
  );
  const findDue = (kind: Prisma.StringFilter, take: number) => prisma.notificationJob.findMany({
    where: {
      status: "PENDING",
      scheduledFor: { lte: now },
      kind,
      ...(academyId ? { academyId } : {}),
    },
    orderBy: { scheduledFor: "asc" },
    take,
    // Explicit select (never `include`): the generated client requests every schema
    // column on implicit queries, and `payload`/`report_id` only exist once the
    // owner applies the Session 1 migration. The loop only needs these fields.
    select: {
      id: true,
      academyId: true,
      sessionId: true,
      kind: true,
      attempts: true,
      ...(session1Ready ? { payload: true } : {}),
      recipientUser: { select: { id: true, role: true, phone: true, isActive: true, preferredLanguage: true, timezone: true } },
      session: {
        select: {
          scheduledStart: true,
          scheduledEnd: true,
          timezone: true,
          status: true,
          subject: { select: { nameAr: true, nameEn: true } },
          teacher: { select: { userId: true, user: { select: { displayName: true } } } },
          students: {
            select: {
              student: {
                select: { userId: true, guardian: { select: { userId: true } }, user: { select: { displayName: true } } },
              },
            },
          },
        },
      },
      ...(session1Ready
        ? {
            report: {
              select: {
                language: true,
                student: { select: { user: { select: { displayName: true } } } },
                session: {
                  select: {
                    scheduledEnd: true,
                    timezone: true,
                    subject: { select: { nameAr: true, nameEn: true } },
                  },
                },
              },
            },
          }
        : {}),
    },
  });
  const due = [
    ...(await findDue({ not: "ANNOUNCEMENT" }, POLL_BATCH)),
    ...(announcementBudget > 0 ? await findDue({ equals: "ANNOUNCEMENT" }, announcementBudget) : []),
  ];
  if (!due.length) return;
  const deliveryReady = await isWhatsAppDeliveryReady();
  let sendsThisTick = 0;
  // Join window per academy (D4), read once per tick: the reminder text and its
  // platform link follow the Admin setting at send time.
  const joinWindowByAcademy = new Map<string, number>();
  const announcementTally = { sent: 0, failed: 0 };
  for (const job of due as JobWithRelations[]) {
    const claimed = await prisma.notificationJob.updateMany({
      where: { id: job.id, status: "PENDING" },
      data: { status: "PROCESSING", attempts: { increment: 1 } },
    });
    if (claimed.count !== 1) continue;
    if (job.sessionId && !job.session) {
      await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED" }, select: { id: true } });
      continue;
    }
    if (job.session) {
      // Session nudges only fire while the session is SCHEDULED; late-report nudges also
      // fire for COMPLETED sessions because a completed session still owes its reports
      // (Phase 5 review F-09). Cancelled and missed sessions never owe reports.
const isCompletedSessionNotice =
  isReportNudgeKind(job.kind) ||
  job.kind === "REPORT_SUBMITTED" ||
  job.kind === "REPORT_APPROVED" ||
  job.kind === "REPORT_REJECTED" ||
  job.kind === "ATTENDANCE_RESOLVED" ||
  job.kind === "ATTENDANCE_RESOLUTION_MISMATCH" ||
  job.kind === "REPORT_REOPEN_REQUESTED" ||
  job.kind === "REPORT_REOPEN_APPROVED" ||
  job.kind === "REPORT_REOPEN_REJECTED" ||
  job.kind === "REPORT_REOPENED_FOR_CORRECTION" ||
  job.kind === "SETTLED_WITHOUT_SUBSCRIPTION" ||
  job.kind === "TRIAL_COMPLETED" ||
  job.kind === "TRIAL_CONVERSION_INVITATION" ||
  job.kind === "SETTLED_OUTSIDE_PACKAGE_PERIOD";

const sessionEligible =
  job.session.status === "SCHEDULED" ||
  (
    isCompletedSessionNotice &&
    job.session.status === "COMPLETED"
  );
      if (!sessionEligible) {
        await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED" }, select: { id: true } });
        continue;
      }
      if (isLateStartKind(job.kind)) {
        // Re-check at send time: the session must still be SCHEDULED and running,
        // and the assigned teacher must still have no link click.
        const clicked = job.session.teacher
          ? await prisma.sessionJoinClick.count({ where: { sessionId: job.sessionId!, userId: job.session.teacher.userId } })
          : 0;
        // A teacher replaced after enqueue never gets the old teacher's reminder.
        const teacherChanged = job.kind === "TEACHER_LATE_START" && job.session.teacher?.userId !== job.recipientUser.id;
        // Real clock: the tick may have slept between sends since `now` was taken.
        if (job.session.status !== "SCHEDULED" || job.session.scheduledEnd.getTime() <= Date.now() || clicked > 0 || teacherChanged) {
          await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED" }, select: { id: true } });
          continue;
        }
      }
      if (isSessionNoticeKind(job.kind) && job.session.scheduledEnd.getTime() <= now.getTime()) {
        // After a worker outage, never send "starts at …" or a join link for a
        // session that is already over.
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: { status: "CANCELLED", lastError: "Session already ended before the notice was sent." },
          select: { id: true },
        });
        continue;
      }
      if (isReportNudgeKind(job.kind) && job.sessionId && (await sessionFullyReported(job.sessionId))) {
        // Every roster student already has a report — cancel instead of sending
        // (Phase 5 review F-07; backstop for the submit-route cancellation).
        await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED" }, select: { id: true } });
        continue;
      }
    }
    if (job.kind === "ACCOUNT_SECURITY_NOTICE" && (job.payload as { inAppOnly?: boolean } | null)?.inAppOnly !== false) {
      // A legacy/manual retry must never deliver an old-number notice to the current number.
      await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "FAILED", lastError: "Direct delivery unavailable." }, select: { id: true } });
      continue;
    }
    if (!job.recipientUser.isActive && job.kind !== "ACCOUNT_SECURITY_NOTICE") {
      await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED" }, select: { id: true } });
      continue;
    }
    // MONTHLY_REPORT_SUBMITTED composes from its report (linked via the redacted
    // payload — ids only, CONTEXT §5/§24). These jobs only exist post-migration.
    let monthlyReport: JobWithRelations["monthlyReport"] = null;
    if (job.kind === "MONTHLY_REPORT_SUBMITTED") {
      const payload = (job.payload as { monthlyReportId?: unknown } | null) ?? null;
      if (typeof payload?.monthlyReportId === "string") {
        monthlyReport = await prisma.monthlyReport.findUnique({
          where: { id: payload.monthlyReportId },
          select: {
            id: true,
            monthKey: true,
            language: true,
            student: { select: { user: { select: { displayName: true } } } },
          },
        });
      }
    }
    let adminMessageBody: string | null = null;
    if (job.kind === "ADMIN_MESSAGE") {
      const payload = (job.payload as { adminMessageId?: unknown } | null) ?? null;
      if (deliveryReady && typeof payload?.adminMessageId === "string") {
        const row = await prisma.adminMessage.findFirst({
          where: { id: payload.adminMessageId, recipientUserId: job.recipientUser.id },
          select: { body: true },
        });
        adminMessageBody = row?.body ?? null;
      }
      if (!adminMessageBody) {
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: { status: "FAILED", lastError: "Admin message not found." },
          select: { id: true },
        });
        continue;
      }
    }
    let announcement: JobWithRelations["announcement"] = null;
    if (job.kind === "ANNOUNCEMENT") {
      const payload = (job.payload as { announcementId?: unknown } | null) ?? null;
      if (typeof payload?.announcementId === "string") {
        announcement = await prisma.announcement.findUnique({
          where: { id: payload.announcementId },
          select: { title: true, body: true },
        });
      }
      if (!announcement) {
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: { status: "FAILED", lastError: "Announcement not found." },
          select: { id: true },
        });
        announcementTally.failed += 1;
        continue;
      }
    }
    // S-08 / D5: composed at send time from {localDate}; never sent at or after 08:00
    // local (a late tick cancels it — later changes are shown in-app only).
    let dailyScheduleText: string | null = null;
    if (job.kind === DAILY_SCHEDULE_KIND) {
      const localDate = (job.payload as { localDate?: unknown } | null)?.localDate;
      const timeZone = job.recipientUser.timezone || "Africa/Cairo";
      const reason =
        typeof localDate !== "string"
          ? "Daily schedule without a local date."
          : !withinDailyScheduleWindow(now, localDate, timeZone)
            ? "Daily schedule not sent at or after 08:00 local."
            : null;
      dailyScheduleText = reason ? null : await buildDailyScheduleMessage(job.recipientUser.id, job.academyId, localDate as string);
      if (!dailyScheduleText) {
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: { status: "CANCELLED", lastError: reason ?? "No sessions left for that day." },
          select: { id: true },
        });
        continue;
      }
    }
    // Consolidated report reminder (owner 2026-12-06): composed now, from live data.
    let reportDigestText: string | null = null;
    if (job.kind === TEACHER_REPORT_DIGEST_KIND) {
      const localDate = (job.payload as { localDate?: unknown } | null)?.localDate;
      const digest = typeof localDate === "string"
        ? await buildTeacherReportDigest(job.recipientUser.id, job.academyId, localDate, now, (item, language) =>
            platformUrl(`/${language}/teacher/sessions/${encodeURIComponent(item.sessionId)}/report?studentId=${encodeURIComponent(item.studentId)}`))
        : { kind: "skip" as const, reason: "Report digest without a local date." };
      if (digest.kind === "defer") {
        // The day's final session moved later: wait for it (the claim's attempt is undone).
        await prisma.notificationJob.update({
          where: { id: job.id },
          data: { status: "PENDING", scheduledFor: digest.until, attempts: job.attempts },
          select: { id: true },
        });
        continue;
      }
      if (digest.kind === "skip") {
        await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "CANCELLED", lastError: digest.reason }, select: { id: true } });
        continue;
      }
      reportDigestText = digest.text;
    }
    let joinWindowMinutes = joinWindowByAcademy.get(job.academyId);
    if (joinWindowMinutes === undefined) {
      joinWindowMinutes = await getJoinWindowMinutes(job.academyId);
      joinWindowByAcademy.set(job.academyId, joinWindowMinutes);
    }
    const isTrialSession =
  job.sessionId &&
  (
    job.kind === "SESSION_REMINDER" ||
    job.kind === "SESSION_START"
  )
    ? Boolean(
        await prisma.trialSession.findFirst({
          where: {
            sessionStudent: {
              sessionId: job.sessionId,
              session: {
                academyId: job.academyId,
              },
            },
            status: "SCHEDULED",
          },
          select: {
            id: true,
          },
        }),
      )
    : false;
    // Never a raw Zoom link in WhatsApp, whatever built the text (an Admin message or an
    // announcement may contain one typed by hand): it becomes the platform join link.
    const message = replaceRawZoomLinks(
      dailyScheduleText ?? reportDigestText ?? composeJobMessage(
  {
    ...job,
    monthlyReport,
    adminMessageBody,
    announcement,
    isTrialSession,
  },
  joinWindowMinutes,
),
      {
        platformLink: job.sessionId ? sessionJoinPlatformUrl(job.sessionId) : null,
        language: job.recipientUser.preferredLanguage === "en" ? "en" : "ar",
      },
    );
    const language = job.recipientUser.preferredLanguage === "en" ? "en" : "ar";
    const destination = platformUrl(`/${language}${jobHref(job.kind, job.recipientUser.role, job.sessionId)}`);
    if (!message || !destination) {
      await prisma.notificationJob.update({ where: { id: job.id }, data: { status: "FAILED", lastError: "Platform link unavailable." }, select: { id: true } });
      continue;
    }
    // Short spacing between two sends of the same tick (ban risk, CONTEXT §8). The
    // heavier announcement spacing is the job's staggered eligible time, not a sleep.
    if (sendsThisTick > 0) {
      await sleep(SEND_SPACING_MS);
    }
    sendsThisTick += 1;
    // The job id is the provider idempotency key: a retried job is never delivered twice.
const joinLink = job.sessionId
  ? sessionJoinPlatformUrl(job.sessionId)
  : null;

const formattedMessage =
  formatNotificationMessage(
    message,
    language,
    destination,
    joinLink,
    await getAcademyMessageBrand(job.academyId),
  );

const result = await provider.sendText(
  {
    userId: job.recipientUser.id,
    phone: job.recipientUser.phone,
    preferredLanguage:
      job.recipientUser.preferredLanguage,
    role: job.recipientUser.role,
  },
  formattedMessage,
  {
    idempotencyKey: `notification-job:${job.id}`,
  },
);
    const attemptsSoFar = job.attempts + 1;
    const retryDelay = RETRY_DELAYS_MS[Math.min(attemptsSoFar - 1, RETRY_DELAYS_MS.length - 1)];
    // A restriction is held like a session outage: nothing was sent, no attempt is used.
    const waiting = result.waitingForSession === true || result.restricted === true;
    const willRetry = !result.ok && (waiting || (result.transient === true && attemptsSoFar < MAX_SEND_ATTEMPTS));
    const update = {
      where: { id: job.id },
      data: result.ok
        ? {
            status: "SENT",
            sentAt: new Date(),
            lastError: null,
            // Gateway acceptance only: deliveryStatus stays empty until WhatsApp's own
            // acknowledgement arrives through the signed webhook (SERVER → SENT, …).
            ...(job.kind !== "ACCOUNT_SECURITY_NOTICE" && deliveryReady && result.providerMessageId
              ? { providerSessionId: result.providerSessionId, providerMessageId: result.providerMessageId }
              : {}),
          }
        : willRetry
          ? {
              status: "PENDING",
              ...(waiting ? { attempts: { decrement: 1 } } : {}),
              scheduledFor: new Date(Date.now() + (waiting ? 60_000 : retryDelay)),
              lastError: job.kind === "ACCOUNT_SECURITY_NOTICE" ? "Account notice delivery failed." : result.error ?? "Messaging provider failed.",
            }
          : { status: "FAILED", lastError: result.uncertain ? DELIVERY_UNCONFIRMED : job.kind === "ACCOUNT_SECURITY_NOTICE" ? "Account notice delivery failed." : result.error ?? "Messaging provider failed." },
      select: { id: true },
    } satisfies Prisma.NotificationJobUpdateArgs;
    const link = job.payload as { invoiceId?: string; requestedBy?: string } | null;
    const invoiceId = link?.invoiceId;
    if (job.kind === "INVOICE_PAYMENT_LINK" && result.ok && invoiceId) {
      await prisma.$transaction(async tx => {
        await tx.notificationJob.update(update);
        await writePaymentAudit({
          academyId: job.academyId, invoiceId, eventType: "LINK_SENT",
          actorId: link?.requestedBy ?? null, actorRole: link?.requestedBy ? "ADMIN" : "SYSTEM",
          metadata: { reason: "PAYMENT_LINK" },
        }, tx);
      });
    } else {
      await prisma.notificationJob.update(update);
    }
    if (job.kind === "ANNOUNCEMENT") {
      if (result.ok) announcementTally.sent += 1;
      else if (!willRetry) announcementTally.failed += 1;
    }
    if (result.restricted) await markGatewayRestricted(result.error ?? "WhatsApp account restricted.", new Date());
    // The session dropped or the account is restricted: leave the rest of the batch PENDING.
    if (waiting) break;
  }
  if (announcementTally.sent || announcementTally.failed) {
    // Redacted delivery summary: counts only — no text, no numbers, no names.
    console.info(`[announcements] tick: sent ${announcementTally.sent}, failed ${announcementTally.failed}.`);
  }
}

export async function processLateReportNotifications(now = new Date(), academyId?: string) {
  // Re-arm report nudges that failed once (transient provider outage) so a single
  // failure never permanently silences the chain — exactly ONE retry (attempts < 2;
  // owner decision 2026-10-14, Phase 5 review F-13). The sender re-checks session
  // and report state before sending, so re-armed jobs for handled sessions are
  // cancelled, never mis-sent.
  await prisma.notificationJob.updateMany({
    where: {
      kind: { in: ["REPORT_REMINDER", "REPORT_REMINDER_FOLLOWUP"] },
      status: "FAILED",
      attempts: { lt: 2 },
      OR: [{ lastError: null }, { lastError: { notIn: [DELIVERY_UNCONFIRMED, LEGACY_OPENWA_UNCONFIRMED, WORKER_INTERRUPTED] } }],
      ...(academyId ? { academyId } : {}),
    },
    data: { status: "PENDING", scheduledFor: now, lastError: null },
  });
  const windowStart = new Date(now.getTime() - LATE_REPORT_WINDOW_MS);
  const sessions = await prisma.session.findMany({
    where: {
      status: { in: ["SCHEDULED", "COMPLETED"] },
      scheduledEnd: { gte: windowStart, lte: now },
      ...(academyId ? { academyId } : {}),
    },
    select: {
      id: true,
      academyId: true,
      scheduledEnd: true,
      timezone: true,
      teacher: { select: { id: true, user: { select: { id: true, phone: true, isActive: true } } } },
      students: { select: { studentId: true } },
    },
  });
  if (!sessions.length) return;
  const sessionIds = sessions.map((session) => session.id);
  const reports = await prisma.report.findMany({
    where: { sessionId: { in: sessionIds } },
    select: { sessionId: true, studentId: true },
  });
  const reported = new Set(reports.map((report) => `${report.sessionId}:${report.studentId}`));
  const flagged = new Set(
    (
      await prisma.teacherFlag.findMany({
        where: { sessionId: { in: sessionIds }, flagType: "LATE_REPORT" },
        select: { sessionId: true },
      })
    ).map((flag) => flag.sessionId),
  );
  const jobs: Prisma.NotificationJobCreateManyInput[] = [];
  for (const session of sessions) {
    if (session.students.every((student) => reported.has(`${session.id}:${student.studentId}`))) continue;
    if (!session.teacher.user.isActive) continue;
    const sinceEndMs = now.getTime() - session.scheduledEnd.getTime();
    if (sinceEndMs >= LATE_REPORT_FLAG_MS && !flagged.has(session.id)) {
      await prisma.teacherFlag.upsert({
        where: { sessionId_flagType: { sessionId: session.id, flagType: "LATE_REPORT" } },
        create: {
          academyId: session.academyId,
          teacherId: session.teacher.id,
          sessionId: session.id,
          flagType: "LATE_REPORT",
        },
        update: {},
      });
    }
    const base = {
      academyId: session.academyId,
      sessionId: session.id,
      recipientUserId: session.teacher.user.id,
      scheduledFor: now,
    };
    jobs.push({ ...base, kind: "REPORT_REMINDER", dedupKey: `REPORT_REMINDER:${session.id}` });
    if (sinceEndMs >= LATE_REPORT_FOLLOWUP_MS) {
      jobs.push({ ...base, kind: "REPORT_REMINDER_FOLLOWUP", dedupKey: `REPORT_REMINDER_FOLLOWUP:${session.id}` });
    }
  }
  if (jobs.length) {
    await prisma.notificationJob.createMany({ data: jobs, skipDuplicates: true });
  }
}

/**
 * Monthly-report missing reminders (Session 1 — CONTEXT §9; 1st/3rd timing CONFIRMED by the owner 2026-10-26):
 * on the 1st and 3rd of each month (the TEACHER's local calendar), every active
 * teacher with at least one missing monthly report for the PREVIOUS month gets ONE
 * reminder. Eligible (teacher, student) pairs = students on at least one of that
 * teacher's non-cancelled sessions in that month; missing = eligible minus already
 * reported. Dedup keys make repeated scans within the same day harmless.
 * From the 4th to the 7th, a teacher still missing reports gets one
 * MONTHLY_REPORT_MISSING flag for that month (owner decision 7 — no money effect).
 */
export async function processMonthlyReportReminders(now = new Date(), academyId?: string) {
  if (!(await isSession1ReportsReady())) return;

  const teachers = await prisma.teacher.findMany({
    where: { user: { isActive: true }, ...(academyId ? { academyId } : {}) },
    select: { id: true, academyId: true, user: { select: { id: true, timezone: true } } },
  });
  const jobs: Prisma.NotificationJobCreateManyInput[] = [];
  const flags: Prisma.TeacherFlagCreateManyInput[] = [];

  // Same rule as before; batched (owner 2026-10-27, review #6): the scan runs every
  // tick, so instead of 3 queries PER TEACHER it runs 3 queries per previous-month key
  // (normally one key: all teachers share it) — existing flags, eligible pairs, reports.
  type Due = { teacherId: string; academyId: string; userId: string; day: number; flagToday: boolean };
  const dueByMonth = new Map<string, Due[]>();
  for (const teacher of teachers) {
    const day = localDayOfMonth(now, teacher.user.timezone || "Africa/Cairo");
    if (day === null) continue;
    const remindToday = MONTHLY_REPORT_REMINDER_DAYS.includes(day);
    const flagToday = day >= MONTHLY_REPORT_FLAG_FIRST_DAY && day <= MONTHLY_REPORT_FLAG_LAST_DAY;
    if (!remindToday && !flagToday) continue;

    const parts = new Intl.DateTimeFormat("en-CA", { timeZone: teacher.user.timezone || "Africa/Cairo", year: "numeric", month: "2-digit" }).formatToParts(now);
    const year = parts.find((part) => part.type === "year")?.value ?? "";
    const month = parts.find((part) => part.type === "month")?.value ?? "";
    const monthKey = previousMonthKey(`${year}-${month}`);
    const group = dueByMonth.get(monthKey) ?? [];
    group.push({ teacherId: teacher.id, academyId: teacher.academyId, userId: teacher.user.id, day, flagToday });
    dueByMonth.set(monthKey, group);
  }

  for (const [monthKey, group] of dueByMonth) {
    // Already flagged for this month → nothing left to do for that teacher today.
    const flagDayIds = group.filter((due) => due.flagToday).map((due) => due.teacherId);
    const alreadyFlagged = new Set(
      flagDayIds.length
        ? (
            await prisma.teacherFlag.findMany({
              where: { teacherId: { in: flagDayIds }, flagType: "MONTHLY_REPORT_MISSING", monthKey },
              select: { teacherId: true },
            })
          ).map((row) => row.teacherId)
        : [],
    );
    const candidates = group.filter((due) => !(due.flagToday && alreadyFlagged.has(due.teacherId)));
    if (!candidates.length) continue;
    const candidateIds = candidates.map((due) => due.teacherId);

    const { start, end } = monthKeyRangeUtc(monthKey);
    const eligible = await prisma.sessionStudent.findMany({
      where: {
        session: {
          teacherId: { in: candidateIds },
          status: { notIn: ["CANCELLED", "MISSED"] },
          scheduledStart: { gte: start, lt: end },
        },
      },
      select: { studentId: true, session: { select: { teacherId: true } } },
    });
    const reported = new Set(
      (
        await prisma.monthlyReport.findMany({
          where: { teacherId: { in: candidateIds }, monthKey },
          select: { teacherId: true, studentId: true },
        })
      ).map((row) => `${row.teacherId}:${row.studentId}`),
    );
    const missingByTeacher = new Map<string, Set<string>>();
    for (const row of eligible) {
      const pair = `${row.session.teacherId}:${row.studentId}`;
      if (reported.has(pair)) continue;
      const missing = missingByTeacher.get(row.session.teacherId) ?? new Set<string>();
      missing.add(row.studentId);
      missingByTeacher.set(row.session.teacherId, missing);
    }

    for (const due of candidates) {
      const missingCount = missingByTeacher.get(due.teacherId)?.size ?? 0;
      if (missingCount === 0) continue;
      if (due.flagToday) {
        flags.push({ academyId: due.academyId, teacherId: due.teacherId, flagType: "MONTHLY_REPORT_MISSING", monthKey });
        continue;
      }
      jobs.push({
        academyId: due.academyId,
        sessionId: null,
        recipientUserId: due.userId,
        kind: "MONTHLY_REPORT_REMINDER",
        dedupKey: `MONTHLY_REPORT_REMINDER:${due.teacherId}:${monthKey}:d${due.day}`,
        scheduledFor: now,
        // Redacted composition context: month key + count only (CONTEXT §5/§24 —
        // ids/keys, never message content).
        payload: { monthKey, missingCount },
      });
    }
  }

  if (jobs.length) {
    await prisma.notificationJob.createMany({ data: jobs, skipDuplicates: true });
  }
  if (flags.length) {
    // ON CONFLICT DO NOTHING against teacher_flags_teacher_type_month_key.
    await prisma.teacherFlag.createMany({ data: flags, skipDuplicates: true });
  }
}

/**
 * Teacher late start (owner decision 2026-10-26, lib/config/lateness.ts): for every
 * SCHEDULED, still-running session that started 3–60 minutes ago and whose ASSIGNED
 * teacher has no platform link click yet:
 *  (a) from T+3 → one TEACHER_LATE_START WhatsApp job to the teacher;
 *  (b) from T+10 → one TEACHER_LATE_START_ADMIN job per active Admin.
 * Idempotent per session through the unique dedup keys (createMany skipDuplicates).
 * Students and guardians are never involved. No link is ever put in these jobs.
 */
export async function processLateStartAlerts(now = new Date(), academyId?: string) {
  const minute = 60 * 1000;
  const sessions = await prisma.session.findMany({
    where: {
      status: "SCHEDULED",
      scheduledStart: {
        gte: new Date(now.getTime() - LATE_START_SCAN_WINDOW_MINUTES * minute),
        lte: new Date(now.getTime() - TEACHER_LATE_REMINDER_MINUTES * minute),
      },
      scheduledEnd: { gt: now },
      ...(academyId ? { academyId } : {}),
    },
    select: {
      id: true,
      academyId: true,
      scheduledStart: true,
      teacher: { select: { userId: true, user: { select: { isActive: true } } } },
    },
  });
  if (!sessions.length) return;
  const clicked = new Set(
    (
      await prisma.sessionJoinClick.findMany({
        where: { OR: sessions.map((session) => ({ sessionId: session.id, userId: session.teacher.userId })) },
        select: { sessionId: true },
      })
    ).map((click) => click.sessionId),
  );
  const adminsByAcademy = new Map<string, string[]>();
  const jobs: Prisma.NotificationJobCreateManyInput[] = [];
  for (const session of sessions) {
    if (clicked.has(session.id)) continue;
    const lateMs = now.getTime() - session.scheduledStart.getTime();
    // (a) only to an active teacher; (b) still alerts the Admins either way.
    if (session.teacher.user.isActive) {
      jobs.push({
        academyId: session.academyId,
        sessionId: session.id,
        recipientUserId: session.teacher.userId,
        kind: "TEACHER_LATE_START",
        // Per (session, ASSIGNED teacher) — owner 2026-10-27: a teacher replaced
        // after the T+3 reminder is reminded once too (the old one is cancelled at send).
        dedupKey: `TEACHER_LATE_START:${session.id}:${session.teacher.userId}`,
        scheduledFor: now,
      });
    }
    if (lateMs >= ADMIN_LATE_ALERT_MINUTES * minute) {
      let admins = adminsByAcademy.get(session.academyId);
      if (!admins) {
        admins = (
          await prisma.user.findMany({ where: { academyId: session.academyId, role: "ADMIN", isActive: true }, select: { id: true } })
        ).map((admin) => admin.id);
        adminsByAcademy.set(session.academyId, admins);
      }
      for (const adminId of admins) {
        jobs.push({
          academyId: session.academyId,
          sessionId: session.id,
          recipientUserId: adminId,
          kind: "TEACHER_LATE_START_ADMIN",
          dedupKey: `TEACHER_LATE_START_ADMIN:${session.id}:${adminId}`,
          scheduledFor: now,
        });
      }
    }
  }
  if (jobs.length) {
    await prisma.notificationJob.createMany({ data: jobs, skipDuplicates: true });
  }
}

export async function extendDueSeries(now = new Date(), academyId?: string, correlationId?: string) {
  const seriesList = await prisma.recurrenceSeries.findMany({
    where: { status: { in: ["ACTIVE", "PAUSED"] }, ...(academyId ? { academyId } : {}) },
  });
  for (const series of seriesList) {
    try {
      const nextWeekIndex = series.generatedThroughWeek + 1;
      if (nextWeekIndex >= series.totalWeeks) continue;
      // Validate BEFORE touching the database: a persisted rule with missing or
      // malformed scheduledStart/scheduledEnd (e.g. legacy seed data) is skipped
      // with a specific warning instead of killing the whole loop with
      // "Invalid time value" from Intl (Phase 5 completion, 2026-10-18).
      const parsed = parseSeriesRule(series.recurrenceRule);
      const nextStart = addWeeksInTimeZone(parsed.anchorStart, nextWeekIndex, series.timezone);
      if (Number.isNaN(nextStart.getTime())) continue;
      if (nextStart.getTime() > now.getTime() + EXTENSION_HORIZON_MS) continue;
      await runSerializable(async (tx) => {
        const fresh = await tx.recurrenceSeries.findUnique({ where: { id: series.id } });
        if (
          !fresh ||
          fresh.generatedThroughWeek !== series.generatedThroughWeek ||
          fresh.status === "COMPLETED" ||
          fresh.status === "CANCELLED"
        ) {
          return null;
        }
        const seriesRecord: SeriesForGeneration = {
          id: fresh.id,
          academyId: fresh.academyId,
          teacherId: fresh.teacherId,
          subjectId: fresh.subjectId,
          sessionType: fresh.sessionType,
          timezone: fresh.timezone,
          totalWeeks: fresh.totalWeeks,
          createdById: fresh.createdById,
          recurrenceRule: parsed.rule,
        };
        return generateSeriesWeek(tx, seriesRecord, nextWeekIndex);
      });
    } catch (cause) {
      if (cause instanceof SeriesRuleError) {
        logEvent({
          level: "WARN",
          event: "worker.recurrence.invalid_rule",
          correlationId,
          workflowStage: "series_extension",
          errorCategory: "validation",
        });
        continue;
      }
      logEvent({
        level: "ERROR",
        event: "worker.recurrence.extension_failed",
        correlationId,
        workflowStage: "series_extension",
        cause,
      });
    }
  }
}

/**
 * One worker tick (review #3, owner 2026-10-27): the scans run FIRST so the jobs they
 * create (T+3 / T+10 lateness, report nudges, monthly reminders) are sent in the same
 * tick; then due jobs are sent — ordinary kinds before the throttled announcements.
 * `academyId` limits every step to one academy (tests use per-run academies only).
 */
export async function runWorkerTick(now = new Date(), academyId?: string, correlationId = randomUUID()) {
  const steps: [string, () => Promise<unknown>][] = [
    ["stale job recovery", () => recoverStaleProcessingJobs(now, academyId)],
    ["late report processing", () => processLateReportNotifications(now, academyId)],
    ["late start processing", () => processLateStartAlerts(now, academyId)],
    // Batch 5 B5-06 (Q3): ended sessions nobody opened and nobody reported become MISSED.
    ["automatic missed sessions", () => processAutoMissedSessions(now, academyId)],
    ["monthly report reminder processing", () => processMonthlyReportReminders(now, academyId)],
    ["daily teacher schedule planning", () => planDailySchedules(now, academyId)],
    ["teacher report digest planning", () => planTeacherReportDigests(now, academyId)],
    // Automatic renewal (D56/D58): re-fetch due renewals, then grace and period-end cancel.
    ["automatic renewal", () => processRenewals(now, { academyId, correlationId })],
    ["monthly credit expiry", () => processMonthlyCreditExpiry(now, academyId, correlationId)],
    ["series extension", () => extendDueSeries(now, academyId, correlationId)],
    ["notification job processing", () => processDueNotificationJobs(now, academyId)],
  ];
  for (const [name, step] of steps) {
    try {
      await step();
    } catch (cause) {
      logEvent({
        level: "ERROR",
        event: "worker.step.failed",
        correlationId,
        workflowStage: name.toLowerCase().replace(/ /g, "_"),
        cause,
      });
    }
  }
}
