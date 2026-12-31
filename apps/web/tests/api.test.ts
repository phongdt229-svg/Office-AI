import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { api, ApiError, authenticate } from "../lib/api.ts";

let calls: string[] = [];
let validToken = "";

const json = (status: number, body: object) => new Response(JSON.stringify(body), { status });

// Máy chủ giả: chỉ chấp nhận access token mới nhất
function fakeServer(refreshOk: boolean) {
  globalThis.fetch = async (input, init) => {
    const url = String(input);
    calls.push(url);
    if (url === "/api/auth/refresh") {
      if (!refreshOk) return json(401, { detail: "Phiên đăng nhập đã hết hạn" });
      validToken = "moi";
      return json(200, { access_token: validToken });
    }
    if (url === "/api/auth/login") return json(200, { access_token: "cu" });
    const auth = new Headers(init?.headers).get("Authorization");
    return auth === `Bearer ${validToken}`
      ? json(200, { ok: true })
      : json(401, { detail: "Chưa đăng nhập" });
  };
}

const refreshCount = () => calls.filter((c) => c === "/api/auth/refresh").length;

beforeEach(async () => {
  calls = [];
  validToken = "cu";
  fakeServer(true);
  await authenticate("/auth/login", {});
  calls = [];
});

test("token còn hạn thì không refresh", async () => {
  assert.deepEqual(await api("/x"), { ok: true });
  assert.equal(refreshCount(), 0);
});

test("token hết hạn thì refresh rồi gọi lại", async () => {
  validToken = "het-han";
  assert.deepEqual(await api("/x"), { ok: true });
  assert.equal(refreshCount(), 1);
});

test("nhiều request cùng lúc chỉ refresh một lần", async () => {
  validToken = "het-han";
  await Promise.all([api("/a"), api("/b"), api("/c")]);
  assert.equal(refreshCount(), 1);
});

test("refresh thất bại thì trả lỗi 401", async () => {
  validToken = "het-han";
  fakeServer(false);
  await assert.rejects(api("/x"), (e) => e instanceof ApiError && e.status === 401);
});

test("lỗi validation dạng mảng hiển thị thông báo chung", async () => {
  globalThis.fetch = async () => json(422, { detail: [{ msg: "x" }] });
  await assert.rejects(api("/x"), /Dữ liệu không hợp lệ/);
});
