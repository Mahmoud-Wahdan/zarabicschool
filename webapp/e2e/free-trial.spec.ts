import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import bcrypt from "bcrypt";
import { Client } from "pg";
import { rangeFromInputs, rangeToInputs } from "../lib/schedules/form-times";
import ar from "../messages/ar.json";
import en from "../messages/en.json";

const zone = "Africa/Cairo";
const zoom = "https://zoom.us/j/12345678901";
const teacherName = "Trial QA Teacher";
const childNames = ["Trial QA Child A", "Trial QA Child B"];

function localInput(date: Date) {
  return rangeToInputs(date.toISOString(), date.toISOString(), zone).start;
}

async function signIn(page: Page, locale: string, username: string, password: string, role: string) {
  await page.goto(`/${locale}/login`);
  await page.locator("#username").fill(username);
  await page.locator("#password").fill(password);
  await page.locator('form button[type="submit"]').click();
  await expect(page).toHaveURL(new RegExp(`/${locale}/${role}$`), { timeout: 60_000 });
  await page.waitForLoadState("networkidle");
}

for (const width of [390, 1440]) {
  for (const locale of ["ar", "en"] as const) {
    test(`${locale} at ${width}px confirms one child's trial and recovers from a teacher conflict`, async ({ browser }, testInfo) => {
      const copy = locale === "ar" ? ar : en;
      const contextOptions = { viewport: { width, height: 900 }, hasTouch: width === 390, timezoneId: zone, baseURL: testInfo.project.use.baseURL };
      const familyContext = await browser.newContext(contextOptions);
      const staffContext = await browser.newContext(contextOptions);
      const family = await familyContext.newPage();
      const staff = await staffContext.newPage();
      const db = new Client({ connectionString: process.env.DATABASE_URL });
      await db.connect();
      // Fixture calls supply fixed table/column names and bind every value.
      async function insert(table: string, columns: Record<string, unknown>) {
        const id = randomUUID();
        const values = { id, ...columns };
        await db.query(
          `INSERT INTO ${table} (${Object.keys(values).join(", ")}) VALUES (${Object.keys(values).map((_, index) => `$${index + 1}`).join(", ")})`,
          Object.values(values),
        );
        return id;
      }
      const trialState = (studentId: string) => db.query(
        `SELECT r.status AS request_status, e.status AS entitlement_status, s.student_id, c.teacher_id, c.duration_minutes, c.scheduled_start
         FROM trial_entitlements e
         LEFT JOIN trial_booking_requests r ON r.entitlement_id = e.id
         LEFT JOIN trial_sessions t ON t.entitlement_id = e.id
         LEFT JOIN session_students s ON s.id = t.session_student_id
         LEFT JOIN sessions c ON c.id = s.session_id
         WHERE e.student_id = $1`, [studentId],
      );
      try {
        const key = randomUUID().slice(0, 8);
        const password = `Trial!Local-${key}-2`;
        const passwordHash = await bcrypt.hash(password, 4);
        const updated_at = new Date();
        const academyId = await insert("academies", { name: `Trial QA ${key}`, updated_at });
        const academy_id = academyId;
        const createUser = async (role: "GUARDIAN" | "SUPERVISOR" | "TEACHER" | "STUDENT", tag: string, display_name: string) => {
          const username = `qa_${tag}_${key}`;
          const id = await insert("users", { academy_id, username, display_name, role, password_hash: passwordHash, timezone: zone, timezone_source: "ADMIN", preferred_language: locale, must_change_password: false, updated_at });
          return { id, username };
        };
        const guardianUser = await createUser("GUARDIAN", "guardian", "Trial QA Guardian");
        const supervisor = await createUser("SUPERVISOR", "supervisor", "Trial QA Supervisor");
        const teacherUser = await createUser("TEACHER", "teacher", teacherName);
        const guardianId = await insert("guardians", { academy_id, user_id: guardianUser.id, relationship: "MOTHER", updated_at });
        const teacherId = await insert("teachers", { academy_id, user_id: teacherUser.id, updated_at });
        const subjectId = await insert("subjects", { academy_id, slug: "qa-arabic", name_ar: "العربية", name_en: "Arabic", updated_at });
        await insert("teacher_subjects", { academy_id, teacher_id: teacherId, subject_id: subjectId });
        const childIds: string[] = [];
        for (const [index, displayName] of childNames.entries()) {
          const studentUser = await createUser("STUDENT", `child${index}`, displayName);
          const studentId = await insert("students", { academy_id, user_id: studentUser.id, guardian_id: guardianId, updated_at });
          await insert("student_teacher_assignments", { academy_id, teacher_id: teacherId, subject_id: subjectId, student_id: studentId, created_by: supervisor.id, updated_at });
          childIds.push(studentId);
        }
        const baseTime = Math.ceil(Date.now() / 60000) * 60000 + 72 * 60 * 60000;
        const slot = (offset: number) => new Date(baseTime + offset * 60000);
        await insert("sessions", {
          academy_id, teacher_id: teacherId, subject_id: subjectId, session_type: "PRIVATE", scheduled_start: slot(180), scheduled_end: slot(210),
          duration_minutes: 30, timezone: zone, zoom_join_url: zoom, created_by: supervisor.id, updated_at,
        });

        await signIn(family, locale, guardianUser.username, password, "guardian");
        await expect(family.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
        expect.soft(await family.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);

        const cardFor = (index: number) => family.getByRole("region", { name: `${copy.trial.title} · ${childNames[index]}`, exact: true });
        const select = async (index: number) => {
          const link = family.getByRole("link", { name: childNames[index], exact: true });
          if (width === 390) await link.tap();
          else await link.click();
          await expect(link).toHaveAttribute("aria-current", "page");
          await expect(cardFor(index)).toBeVisible();
        };

        for (const [index, studentId] of childIds.entries()) {
          await select(index);
          const card = cardFor(index);
          await expect.soft(cardFor(1 - index)).toHaveCount(0, { timeout: 1000 });
          await card.getByLabel(copy.trial.preferredTime).fill(localInput(slot(index === 0 ? 0 : 180)));
          const requestResponse = family.waitForResponse((res) => res.url().endsWith("/api/trials") && res.request().method() === "POST");
          await card.getByRole("button", { name: copy.trial.requestTrial }).click();
          expect((await requestResponse).status()).toBe(201);
          await family.reload();
          await expect(card.getByText(copy.trial.requestPending)).toBeVisible();
          expect((await trialState(studentId)).rows).toMatchObject([{ request_status: "PENDING", entitlement_status: "AVAILABLE" }]);
          if (index === 0) {
            await select(1);
            await expect(cardFor(1).getByRole("button", { name: copy.trial.requestTrial })).toBeVisible();
            await select(0);
          }

          if (index === 0) {
            await signIn(staff, locale, supervisor.username, password, "supervisor");
            if (width === 390) {
              const drawerButton = staff.locator('button[aria-controls="app-drawer"]');
              await expect(async () => {
                if (await drawerButton.getAttribute("aria-expanded") !== "true") await drawerButton.tap();
                await expect(drawerButton).toHaveAttribute("aria-expanded", "true", { timeout: 1000 });
              }).toPass({ timeout: 60_000 });
            }
            await staff.getByRole("link", { name: copy.appShell.nav.trialManagement, exact: true }).click();
            await expect(staff).toHaveURL(new RegExp(`/${locale}/admin/trials$`));
            await expect(staff.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
            expect.soft(await staff.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
          } else {
            await staff.reload();
          }
          const row = staff.locator("li").filter({ has: staff.getByRole("heading", { name: childNames[index], exact: true }) });
          const scheduleButton = row.getByRole("button", { name: copy.trialManagementUI.schedule, exact: true });
          // The schedule form's <label> elements wrap their controls (JSX drops the whitespace
          // between), so each accessible name is "<label text><current value>", e.g.
          // "TeacherSelect an approved teacher". Match the label text as a prefix; no label in
          // either locale is a prefix of another.
          const field = (text: string) => staff.getByLabel(new RegExp(`^${text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`));
          const teacher = field(copy.trialManagementUI.teacher);
          const start = field(copy.trialManagementUI.start);
          const end = field(copy.trialManagementUI.end);
          const link = field(copy.trialManagementUI.zoomLink);
          await expect(async () => {
            if (!await teacher.isVisible()) await scheduleButton.click();
            await expect(teacher).toBeVisible({ timeout: 2000 });
          }).toPass({ timeout: 60_000 });
          await teacher.selectOption(teacherId);
          await link.fill(zoom);
          const submit = async (time: number) => {
            await start.fill(localInput(slot(time)));
            await end.fill(localInput(slot(time + 30)));
            const response = staff.waitForResponse((res) => /\/api\/admin\/trial-requests\/[^/]+\/schedule$/.test(res.url()));
            await staff.getByRole("button", { name: copy.trialManagementUI.saveSchedule }).click();
            return response;
          };
          if (index === 1) {
            const conflict = await submit(180);
            expect(conflict.status()).toBe(409);
            expect((await conflict.json()).error.code).toBe("TEACHER_TIME_CONFLICT");
            const recovery = locale === "ar"
              ? "لدى المعلم حصة أخرى في هذا الوقت. اختر وقتًا آخر أو معلمًا آخر."
              : "The teacher has another class at this time. Choose another time or teacher.";
            await expect.soft(staff.getByRole("alert")).toHaveText(recovery, { timeout: 2000 });
            await expect(teacher).toHaveValue(teacherId);
            await expect(link).toHaveValue(zoom);
            expect((await trialState(studentId)).rows).toMatchObject([{ request_status: "PENDING", scheduled_start: null }]);
            await testInfo.attach("teacher-conflict", { body: JSON.stringify({ status: 409, code: "TEACHER_TIME_CONFLICT" }), contentType: "application/json" });
            await staff.screenshot({ path: testInfo.outputPath("conflict.png"), animations: "disabled" });
          }
          const finalOffset = index === 0 ? 60 : 240;
          expect((await submit(finalOffset)).status()).toBe(201);
          await expect(staff.getByText(copy.trialManagementUI.scheduled, { exact: true })).toBeVisible();
          await family.reload();
          await expect(card.getByText(teacherName, { exact: false })).toBeVisible();
          const confirmed = card.locator("p").filter({ hasText: copy.trial.confirmedTime });
          await expect(confirmed.locator("time").first()).toHaveAttribute("datetime", slot(finalOffset).toISOString());
          await expect(confirmed).toContainText(zone);
          const duration = copy.trial.duration.replace("{minutes}", "(?:30|٣٠)");
          await expect(card.getByText(new RegExp(duration))).toBeVisible();
          expect((await trialState(studentId)).rows).toMatchObject([{
            request_status: "APPROVED", entitlement_status: "SCHEDULED", student_id: studentId, teacher_id: teacherId,
            duration_minutes: 30, scheduled_start: new Date(rangeFromInputs(localInput(slot(finalOffset)), localInput(slot(finalOffset)), zone).start),
          }]);
          await family.screenshot({ path: testInfo.outputPath(`confirmed-${index + 1}.png`), animations: "disabled" });
        }
        await select(0);
        await family.goBack();
        await expect(cardFor(1)).toContainText(teacherName);
      } finally {
        await db.end();
        await familyContext.close();
        await staffContext.close();
      }
    });
  }
}
