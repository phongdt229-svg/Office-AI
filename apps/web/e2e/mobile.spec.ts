import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

test("điện thoại: mở menu ☰ để tới mọi trang, không bị CSP chặn gì", async ({ page }) => {
  const blocked: string[] = [];
  page.on("console", (m) => m.text().includes("Content Security Policy") && blocked.push(m.text()));

  await page.goto("/login");
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByPlaceholder("Họ tên").fill("Người Thử");
  await page.getByPlaceholder("Tên cửa hàng / công ty").fill("Shop Thử");
  await page.getByPlaceholder("Email").fill(`e2e-mobile-${Date.now()}@example.com`);
  await page.getByPlaceholder("Mật khẩu").fill("mat-khau-123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("heading", { name: "Chào Người Thử" })).toBeVisible();

  const menu = page.getByRole("dialog", { name: "Menu" });
  for (const [link, heading] of [["Thương hiệu", "Thương hiệu"], ["Tài khoản", "Tài khoản"]]) {
    await page.getByRole("button", { name: "Mở menu" }).click();
    await menu.getByRole("link", { name: link }).click();
    await expect(menu).toBeHidden();
    await expect(page.getByRole("heading", { level: 1, name: new RegExp(heading) })).toBeVisible();
  }

  await page.getByRole("button", { name: "Mở menu" }).click();
  await menu.getByRole("link", { name: "Văn phòng" }).click();
  await page.getByRole("button", { name: "Xem 3D" }).click();
  await expect(page.locator("canvas").first()).toBeVisible();
  await page.waitForTimeout(5000); // chờ cảnh 3D tải chữ và hoạ tiết
  expect(blocked).toEqual([]);
});
