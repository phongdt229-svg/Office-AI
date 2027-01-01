import { expect, test } from "@playwright/test";

test("người mới được dẫn từng bước, tắt được, mở lại ở trang Hướng dẫn", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByPlaceholder("Họ tên").fill("Người Mới");
  await page.getByPlaceholder("Tên cửa hàng / công ty").fill("Shop Mới");
  await page.getByPlaceholder("Email").fill(`e2e-guide-${Date.now()}@example.com`);
  await page.getByPlaceholder("Mật khẩu").fill("mat-khau-123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();

  const tour = page.getByRole("complementary", { name: "Hướng dẫn từng bước" });
  await expect(tour).toContainText("Bước 1/10");
  await tour.getByRole("button", { name: "Tiếp theo" }).click();
  await tour.getByRole("link", { name: "Mở trang này" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Thương hiệu" })).toBeVisible();
  await page.getByPlaceholder("Tên thương hiệu").fill("Nhãn Mới");
  await page.getByRole("button", { name: "Lưu" }).click();
  await expect(tour).toContainText("Đã làm", { timeout: 15_000 });

  // Tải lại trang vẫn ở đúng bước
  await page.reload();
  await expect(tour).toContainText("Bước 2/10");
  await tour.getByRole("button", { name: "Tắt hướng dẫn" }).click();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Thương hiệu" })).toBeVisible();
  await expect(tour).toBeHidden();

  await page.getByRole("link", { name: "Hướng dẫn" }).click();
  await page.getByPlaceholder(/Tìm trong hướng dẫn/).fill("dang bai");
  await expect(page.getByText("Bài đã duyệt có mục")).toBeVisible();
  await page.getByRole("button", { name: "Bắt đầu hướng dẫn từng bước" }).click();
  await expect(tour).toContainText("Bước 1/10");
});
