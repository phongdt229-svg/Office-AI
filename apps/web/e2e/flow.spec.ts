import { expect, test } from "@playwright/test";

test("đăng ký, tạo video, duyệt, đổi mật khẩu rồi đăng nhập lại", async ({ page }) => {
  const email = `e2e-${Date.now()}@example.com`;
  await page.goto("/login");
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByPlaceholder("Họ tên").fill("Người Thử");
  await page.getByPlaceholder("Tên cửa hàng / công ty").fill("Shop Thử");
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Mật khẩu").fill("mat-khau-123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("heading", { name: "Chào Người Thử" })).toBeVisible();

  await page.getByRole("link", { name: "Duyệt bài" }).first().click();
  await page.getByPlaceholder("Chủ đề hoặc từ khoá").fill("Áo thun mùa hè");
  await page.getByRole("button", { name: /Tạo video/ }).click();
  await expect(page.getByText("Chờ duyệt ·")).toBeVisible({ timeout: 90_000 });
  await expect(page.locator("video")).toBeVisible();
  await page.getByRole("button", { name: "✅ Duyệt" }).click();
  await expect(page.getByText("Đã duyệt ·")).toBeVisible();

  await page.getByRole("link", { name: "Tài khoản" }).click();
  await page.getByLabel("Mật khẩu hiện tại").fill("mat-khau-123");
  await page.getByLabel("Mật khẩu mới (ít nhất 8 ký tự)").fill("mat-khau-moi-1");
  await page.getByRole("button", { name: "Đổi mật khẩu" }).click();
  await expect(page.getByText("Đã đổi mật khẩu.")).toBeVisible();

  await page.getByRole("link", { name: "Tổng quan" }).click();
  await page.getByRole("button", { name: "Đăng xuất" }).click();
  await page.getByPlaceholder("Email").fill(email);
  await page.getByPlaceholder("Mật khẩu").fill("mat-khau-moi-1");
  await page.getByRole("button", { name: "Đăng nhập" }).click();
  await expect(page.getByRole("heading", { name: "Chào Người Thử" })).toBeVisible();
});

test("chưa đăng nhập thì bị chuyển về trang đăng nhập", async ({ page }) => {
  await page.goto("/costs");
  await expect(page).toHaveURL(/\/login$/);
});
