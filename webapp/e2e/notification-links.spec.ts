/**
 * WhatsApp destinations → sign-in / required password change → back to the same page.
 * Runs only through playwright.trial.config.ts (fail-closed disposable database,
 * unreachable messaging provider). Each test creates its own synthetic academy.
 */
import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import bcrypt from "bcrypt";
import { Client } from "pg";

const zone = "Africa/Cairo";
const zoom = "https://zoom.us/j/12345678901";

type Role = "TEACHER" | "STUDENT" | "SUPERVISOR";

async function fixture(locale: "ar" | "en") {
  const db = new Client({ connectionString: process.env.DATABASE_URL });
  await db.connect();
  const key = randomUUID().slice(0, 8);
  const password = `Link!Local-${key}-2`;
  const passwordHash = await bcrypt.hash(password, 4);
  const updated_at = new Date();
  // Fixed table/column names; every value is bound.
  async function insert(table: string, columns: Record<string, unknown>) {
    const id = randomUUID();
    const values = { id, ...columns };
    await db.query(
      `INSERT INTO ${table} (${Object.keys(values).join(", ")}) VALUES (${Object.keys(values).map((_, i) => `$${i + 1}`).join(", ")})`,
      Object.values(values),
    );
    return id;
  }
  const academy_id = await insert("academies", { name: `Link QA ${key}`, updated_at });
  const createUser = async (role: Role, mustChange = false) => {
    const username = `qa_link_${role.toLowerCase()}_${key}`;
    const id = await insert("users", {
      academy_id, username, display_name: `Link QA ${role}`, role, password_hash: passwordHash, timezone: zone,
      timezone_source: "ADMIN", preferred_language: locale, must_change_password: mustChange, updated_at,
    });
    return { id, username };
  };
  const supervisor = await createUser("SUPERVISOR", true);
  const teacherUser = await createUser("TEACHER");
  const studentUser = await createUser("STUDENT");
  const teacherId = await insert("teachers", { academy_id, user_id: teacherUser.id, updated_at });
  const studentId = await insert("students", { academy_id, user_id: studentUser.id, updated_at });
  const subjectId = await insert("subjects", { academy_id, slug: `qa-link-${key}`, name_ar: "العربية", name_en: "Arabic", updated_at });
  const minute = 60_000;
  const session = async (startOffsetMinutes: number) => {
    const start = new Date(Math.floor(Date.now() / minute) * minute + startOffsetMinutes * minute);
    const id = await insert("sessions", {
      academy_id, teacher_id: teacherId, subject_id: subjectId, session_type: "PRIVATE", scheduled_start: start,
      scheduled_end: new Date(start.getTime() + 30 * minute), duration_minutes: 30, timezone: zone, zoom_join_url: zoom,
      created_by: supervisor.id, updated_at,
    });
    await insert("session_students", { session_id: id, student_id: studentId, updated_at });
    return id;
  };
  return { db, password, supervisor, teacherUser, studentUser, session };
}

/** Dev mode can hot-reload the login page before hydration; re-submit until it leaves /login. */
async function submitLogin(page: Page, username: string, password: string) {
  await expect(async () => {
    await page.waitForLoadState("networkidle");
    if (!new URL(page.url()).pathname.endsWith("/login")) return;
    await page.locator("#username").fill(username);
    await page.locator("#password").fill(password);
    await page.locator('form button[type="submit"]').click();
    await expect(page).not.toHaveURL((url) => url.pathname.endsWith("/login"), { timeout: 15_000 });
  }).toPass({ timeout: 90_000 });
}

function expectLoginFor(page: Page, locale: string, destination: string) {
  return expect(page).toHaveURL(
    (url) => url.pathname === `/${locale}/login` && url.searchParams.get("callbackUrl") === destination,
    { timeout: 60_000 },
  );
}

for (const locale of ["ar", "en"] as const) {
  test.describe(`${locale} WhatsApp link continuation`, () => {
    test.use({ viewport: { width: 390, height: 900 }, hasTouch: true, timezoneId: zone });

    test("signed-out teacher returns to the report link after sign-in", async ({ page }) => {
      const f = await fixture(locale);
      try {
        const destination = `/${locale}/teacher/sessions/${await f.session(-90)}/report`;
        await page.goto(destination);
        await expectLoginFor(page, locale, destination);
        await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
        await submitLogin(page, f.teacherUser.username, f.password);
        await expect(page).toHaveURL((url) => url.pathname === destination, { timeout: 60_000 });
      } finally {
        await f.db.end();
      }
    });

    test("a revoked session (cookie still present) returns to the link after sign-in", async ({ page }) => {
      const f = await fixture(locale);
      try {
        const destination = `/${locale}/teacher/sessions/${await f.session(-90)}/report`;
        await page.goto(`/${locale}/login`);
        await submitLogin(page, f.teacherUser.username, f.password);
        await expect(page).toHaveURL(new RegExp(`/${locale}/teacher$`), { timeout: 60_000 });
        // What an Admin password reset or "sign out everywhere" does to an open session.
        await f.db.query("UPDATE users SET session_version = session_version + 1 WHERE id = $1", [f.teacherUser.id]);
        await page.goto(destination);
        await expectLoginFor(page, locale, destination);
        await submitLogin(page, f.teacherUser.username, f.password);
        await expect(page).toHaveURL((url) => url.pathname === destination, { timeout: 60_000 });
      } finally {
        await f.db.end();
      }
    });

    test("supervisor with a required password change returns to the trial queue", async ({ page }) => {
      const f = await fixture(locale);
      try {
        const destination = `/${locale}/admin/trials`;
        await page.goto(destination);
        await expectLoginFor(page, locale, destination);
        await submitLogin(page, f.supervisor.username, f.password);
        await expect(page).toHaveURL(
          (url) => url.pathname === `/${locale}/change-password` && url.searchParams.get("callbackUrl") === destination,
          { timeout: 60_000 },
        );
        const fresh = `${f.password}x9`;
        await page.locator("#currentPassword").fill(f.password);
        await page.locator("#newPassword").fill(fresh);
        await page.locator("#confirmPassword").fill(fresh);
        await page.locator('form button[type="submit"]').click();
        await expect(page).toHaveURL((url) => url.pathname === destination, { timeout: 60_000 });
        expect((await f.db.query("SELECT must_change_password FROM users WHERE id = $1", [f.supervisor.id])).rows[0].must_change_password).toBe(false);
      } finally {
        await f.db.end();
      }
    });

    test("signed-in student who must change the password is sent there from the join link and comes back", async ({ page }) => {
      const f = await fixture(locale);
      try {
        // Two days ahead: the join window is closed, so the join route answers with its status page.
        const join = `/api/sessions/${await f.session(48 * 60)}/join`;
        await page.goto(`/${locale}/login`);
        await submitLogin(page, f.studentUser.username, f.password);
        await expect(page).toHaveURL(new RegExp(`/${locale}/student$`), { timeout: 60_000 });
        await f.db.query("UPDATE users SET must_change_password = true WHERE id = $1", [f.studentUser.id]);
        await page.goto(join);
        await expect(page).toHaveURL(
          (url) => url.pathname === `/${locale}/change-password` && url.searchParams.get("callbackUrl") === join,
          { timeout: 60_000 },
        );
        const fresh = `${f.password}x9`;
        await page.locator("#currentPassword").fill(f.password);
        await page.locator("#newPassword").fill(fresh);
        await page.locator("#confirmPassword").fill(fresh);
        await page.locator('form button[type="submit"]').click();
        await expect(page).toHaveURL((url) => url.pathname === `/${locale}/join-status`, { timeout: 60_000 });
        expect(new URL(page.url()).searchParams.get("reason")).toBeTruthy();
      } finally {
        await f.db.end();
      }
    });
  });
}
