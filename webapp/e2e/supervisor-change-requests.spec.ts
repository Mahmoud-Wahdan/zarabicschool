import { expect, test } from "@playwright/test";

for (const locale of ["en", "ar"] as const) {
  test(`supervisor can open pending session changes in ${locale}`, async ({ page }) => {
    const request = page.context().request;
    const { csrfToken } = await (await request.get("/api/auth/csrf")).json();
    await request.post("/api/auth/callback/credentials", {
      form: {
        csrfToken,
        username: "demo_supervisor",
        password: process.env.SEED_DEMO_PASSWORD ?? "",
        json: "true",
      },
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/${locale}/supervisor`);

    await expect(page.locator("html")).toHaveAttribute("dir", locale === "ar" ? "rtl" : "ltr");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const action = page.getByRole("link", {
      name: locale === "ar" ? "طلبات تغيير مواعيد الحصص" : "Session rescheduling requests",
    });
    await expect(action).toBeVisible();
    await expect(action.locator(".badge")).toHaveText(/\d+/);
    await expect(page.locator('a[href$="/supervisor/session-requests"]')).toBeVisible();

    await action.click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/admin/sessions(?:\\?|$)`));
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  });
}
