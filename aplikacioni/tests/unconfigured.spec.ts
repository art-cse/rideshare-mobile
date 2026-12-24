import { test, expect } from "@playwright/test";

test("pa Neon: gabimi është i qartë; paneli publik kërkon hyrje", async ({ page }) => {
  for (const path of ["/", "/udhetimi/2"]) {
    await page.goto(path);
    await expect(page.locator('main [role="alert"]')).toHaveText("Nuk u lidhëm me databazën. Provo përsëri.");
    await expect(page.locator(".trip-card")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
  expect((await page.goto("/java-08-test"))?.status()).toBe(200);
  await expect(page.getByTestId("location-status")).toHaveAttribute("data-state", "idle");
  await page.goto("/panel");
  await expect(page.getByRole("button", { name: "Hyr me GitHub" })).toBeVisible();
  await expect(page.getByRole("form", { name: "Hyr me përdorues" })).toBeVisible();
  await expect(page.locator('input[name="operation"]')).toHaveCount(0);
  await page.goto("/panel?m=ndaluar");
  await expect(page.getByRole("status")).toContainText("Nuk ke leje");
  await page.goto("/panel?m=toString");
  await expect(page.getByRole("button", { name: "Hyr me GitHub" })).toBeVisible();
});
