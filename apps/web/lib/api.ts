let accessToken: string | null = null;
let refreshing: Promise<boolean> | null = null;

export type Me = {
  id: string;
  email: string;
  full_name: string;
  workspaces: { id: string; name: string; role: string }[];
  invitations: { id: string; name: string; role: string }[];
};

async function send(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (typeof init.body === "string") headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  return fetch(`/api${path}`, { ...init, headers });
}

async function doRefresh() {
  const res = await send("/auth/refresh", { method: "POST" });
  accessToken = res.ok ? (await res.json()).access_token : null;
  return res.ok;
}

// Refresh token chỉ dùng được một lần: gộp lời gọi trong tab và khoá giữa các tab
function refresh() {
  refreshing ??= (
    navigator.locks ? navigator.locks.request("auth-refresh", doRefresh) : doRefresh()
  ).finally(() => {
    refreshing = null;
  });
  return refreshing;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const detail = (await res.json().catch(() => null))?.detail;
    const message = typeof detail === "string" ? detail : "Dữ liệu không hợp lệ hoặc máy chủ lỗi";
    throw new ApiError(res.status, message);
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  let res = await send(path, init);
  if (res.status === 401 && (await refresh())) res = await send(path, init);
  return parse<T>(res);
}

// Thẻ video/img không gửi được Authorization nên tải về thành blob URL
export async function fileUrl(path: string) {
  let res = await send(path);
  if (res.status === 401 && (await refresh())) res = await send(path);
  if (!res.ok) throw new ApiError(res.status, "Không tải được file");
  return URL.createObjectURL(await res.blob());
}

// Đọc luồng SSE bằng fetch vì EventSource không gửi được Authorization
export async function stream(path: string, onData: (data: string) => void, signal: AbortSignal) {
  let res = await send(path, { signal });
  if (res.status === 401 && (await refresh())) res = await send(path, { signal });
  if (!res.ok || !res.body) throw new ApiError(res.status, "Mất kết nối, đang thử lại...");
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    const events = (buffer + value).split("\n\n");
    buffer = events.pop()!;
    for (const event of events) if (event.startsWith("data: ")) onData(event.slice(6));
  }
}

export async function authenticate(path: "/auth/login" | "/auth/register", body: object) {
  const res = await send(path, { method: "POST", body: JSON.stringify(body) });
  accessToken = (await parse<{ access_token: string }>(res)).access_token;
}

export async function changePassword(body: object) {
  const data = await api<{ access_token: string }>("/auth/password", {
    method: "POST",
    body: JSON.stringify(body),
  });
  accessToken = data.access_token;
}

export async function logout() {
  await send("/auth/logout", { method: "POST" });
  accessToken = null;
}
