// Lớp HTTP duy nhất. Chỉ file này biết fetch, token, refresh.
//  - Access token giữ trong RAM (biến module), KHÔNG lưu localStorage.
//  - Refresh token nằm trong cookie HttpOnly do server đặt → trình duyệt tự gửi (credentials: "include").
//  - Gặp 401: tự gọi /auth/refresh 1 lần (gộp nhiều request cùng lúc thành 1 lần refresh), rồi gửi lại.
import { config } from "@/config";
import type { PageMeta } from "@/types/api";

export class ApiError extends Error {
  constructor(public status: number, public errorCode: string, message: string) { super(message); }
}

let accessToken: string | null = null;
export const setAccessToken = (t: string | null) => { accessToken = t; };
export const hasAccessToken = () => !!accessToken;

/** AuthContext đăng ký hàm này để biết khi phiên hết hạn hẳn (refresh cũng thất bại). */
let onSessionExpired: () => void = () => {};
export const setSessionExpiredHandler = (fn: () => void) => { onSessionExpired = fn; };

const NO_REFRESH = ["/auth/login", "/auth/refresh", "/auth/logout", "/auth/activate-password", "/me/change-password"];
let refreshing: Promise<boolean> | null = null;

export function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch(config.API_BASE + "/auth/refresh", { method: "POST", credentials: "include" })
    .then(async (r) => {
      if (!r.ok) return false;
      const j = await r.json();
      setAccessToken(j.data.accessToken);
      return true;
    })
    .catch(() => false)
    .finally(() => { refreshing = null; });
  return refreshing;
}

type Query = Record<string, string | number | boolean | null | undefined>;
interface Opts { query?: Query; body?: unknown; token?: string }

function buildUrl(path: string, query?: Query) {
  const u = new URL(config.API_BASE + path, window.location.origin);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined && v !== null && v !== "") u.searchParams.set(k, String(v));
  return u.pathname + u.search;
}

async function send<T>(method: string, path: string, o: Opts, retried = false): Promise<{ data: T; meta?: PageMeta }> {
  const token = o.token ?? accessToken;
  let res: Response;
  try {
    res = await fetch(buildUrl(path, o.query), {
      method,
      credentials: "include",
      headers: {
        ...(o.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: o.body !== undefined ? JSON.stringify(o.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.");
  }

  if (res.status === 401 && !retried && !o.token && !NO_REFRESH.includes(path)) {
    if (await refreshAccessToken()) return send<T>(method, path, o, true);
    setAccessToken(null);
    onSessionExpired();
  }

  const json = await res.json().catch(() => null);
  if (!res.ok || !json?.success) {
    throw new ApiError(res.status, json?.errorCode ?? "UNKNOWN", json?.message ?? `Lỗi máy chủ (${res.status}).`);
  }
  return { data: json.data as T, meta: json.meta };
}

export const api = {
  get: <T>(path: string, query?: Query) => send<T>("GET", path, { query }).then((r) => r.data),
  /** Dùng khi cần cả meta phân trang. */
  getPage: <T>(path: string, query?: Query) => send<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown, token?: string) => send<T>("POST", path, { body: body ?? {}, token }).then((r) => r.data),
  patch: <T>(path: string, body: unknown) => send<T>("PATCH", path, { body }).then((r) => r.data),
  del: <T>(path: string) => send<T>("DELETE", path, {}).then((r) => r.data),
};
