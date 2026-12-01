import { z } from "zod";
import { isValidTimeZone } from "./time-zone";

export const trialRequestSchema = z.object({
  studentId: z.guid(),
  preferredStartAt: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(80).refine(isValidTimeZone, "A valid IANA time zone is required."),
});

export const trialScheduleSchema = z.object({
  teacherId: z.guid(),
  subjectId: z.guid(),
  scheduledStart: z.string().datetime({ offset: true }),
  scheduledEnd: z.string().datetime({ offset: true }),
  timezone: z.string().trim().min(1).max(80).refine(isValidTimeZone, "A valid IANA time zone is required."),
  zoomJoinUrl: z.string().trim().min(1).max(2000),
  zoomHostUrl: z.string().trim().max(2000).optional().or(z.literal("")),
  assignmentOverrideReason: z.string().trim().min(1).max(1000).optional(),
});

export const trialDispositionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("CLOSE"), reason: z.string().trim().min(1).max(1000) }),
  z.object({ action: z.literal("GRANT_ADDITIONAL"), reason: z.string().trim().min(1).max(1000) }),
]);
