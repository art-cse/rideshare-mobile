import { test, expect } from "@playwright/test";

test("lista, detajet dhe hyrja për rezervim në pamjen e telefonit", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator(".trip-card")).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  const links = page.getByRole("link", { name: "Shiko detajet" });
  expect((await links.first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await links.nth(1).click();
  await expect(page).toHaveURL(/\/udhetimi\/2$/);
  await expect(page.getByText("Ora: 08:15")).toBeVisible();
  await expect(page.getByText("Vendtakimi: Te stacioni kryesor")).toBeVisible();
  await expect(page.getByText(/^Vende të lira: [1-9]\d*$/)).toBeVisible();
  const booking = page.getByRole("link", { name: "Kërko vend", exact: true });
  await expect(booking).toHaveCount(1);
  await expect(booking).toHaveAttribute("href", "/udhetimi/2/kerko");
  await booking.click();
  await expect(page).toHaveURL(/\/panel\?udhetimi=2$/);
  await expect(page.getByText("Hyr në llogari për të kërkuar një vend.")).toBeVisible();
  await page.getByRole("link", { name: /Kthehu te lista/ }).click();
  await expect(page.locator(".trip-card")).toHaveCount(3);
  await page.goto("/udhetimi/3");
  await expect(page.getByRole("button", { name: "Kërko vend", exact: true })).toBeDisabled();
  await expect(page.getByText("Nuk ka vende të lira.")).toBeVisible();
  await page.goto("/udhetimi/99");
  await expect(page.getByRole("heading", { name: "Udhëtimi nuk u gjet" })).toBeVisible();
});
