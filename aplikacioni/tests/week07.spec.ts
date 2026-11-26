import { test, expect } from "@playwright/test";

test("lidhja e vjetër kalon te rezervimi dhe kërkon hyrje", async ({ page, request }) => {
  const legacy = await request.get("/udhetimi/2/kerkesa", { maxRedirects: 0 });
  expect([307, 308]).toContain(legacy.status());
  expect(new URL(legacy.headers().location, legacy.url()).pathname).toBe("/udhetimi/2/kerko");

  await page.goto("/udhetimi/2/kerkesa");
  await expect(page).toHaveURL(/\/panel\?udhetimi=2$/);
  await expect(page.getByRole("form", { name: "Hyr me përdorues" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Dërgo kërkesën" })).toHaveCount(0);
});
