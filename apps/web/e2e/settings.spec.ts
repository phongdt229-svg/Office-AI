import { expect, test } from "@playwright/test";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

test("sửa phòng ban, cấu hình thương hiệu, xem chi phí", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Chưa có tài khoản? Đăng ký" }).click();
  await page.getByPlaceholder("Họ tên").fill("Người Thử");
  await page.getByPlaceholder("Tên cửa hàng / công ty").fill("Shop Thử");
  await page.getByPlaceholder("Email").fill(`e2e-settings-${Date.now()}@example.com`);
  await page.getByPlaceholder("Mật khẩu").fill("mat-khau-123");
  await page.getByRole("button", { name: "Tạo tài khoản" }).click();
  await expect(page.getByRole("heading", { name: "Chào Người Thử" })).toBeVisible();

  await page.getByRole("link", { name: "Nhân sự" }).click();
  await page.getByPlaceholder("Tên phòng ban mới").fill("Phòng Thử");
  await page.getByRole("button", { name: "Thêm", exact: true }).click();
  const card = page.getByRole("heading", { name: "Phòng Thử" }).locator("..");
  await card.getByRole("button", { name: "Sửa" }).click();
  await page.getByLabel("Tên phòng ban", { exact: true }).fill("Phòng Đã Sửa");
  await page.getByRole("button", { name: "Lưu" }).click();
  await expect(page.getByRole("heading", { name: "Phòng Đã Sửa" })).toBeVisible();

  await page.getByRole("link", { name: "Thương hiệu" }).click();
  await page.getByPlaceholder("Tên thương hiệu").fill("Nhãn Thử");
  await page.getByPlaceholder("#111827 #3B82F6").fill("#111827 #3B82F6");
  await page.getByRole("button", { name: "Lưu" }).click();
  await page.getByLabel(/^Logo/).setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: PNG });
  await expect(page.getByText("Logo (chèn góc trên video) · đã có ✓")).toBeVisible();
  await page.getByLabel(/^Nhạc nền/).setInputFiles({ name: "a.mp3", mimeType: "audio/mpeg", buffer: Buffer.from("ID3") });
  await expect(page.getByText("Nhạc nền MP3 có bản quyền · đã có ✓")).toBeVisible();
  await page.reload();
  await expect(page.getByPlaceholder("#111827 #3B82F6")).toHaveValue("#111827 #3B82F6");

  await page.getByRole("link", { name: "Chi phí" }).click();
  await expect(page.getByRole("heading", { name: "Theo phòng ban (tháng này)" })).toBeVisible();
});
