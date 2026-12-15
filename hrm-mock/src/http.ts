// Router nhỏ + xác thực, không dùng framework để người đọc thấy rõ luồng xử lý.
import type { IncomingMessage, ServerResponse } from "node:http";
import { db, ROLE_RANK } from "./db.ts";
import { deptById, type Actor } from "./rules.ts";
import { fail, HttpError, isoVN } from "./util.ts";

export type AuthMode = "none" | "full" | "activate";
export interface Ctx {
  req: IncomingMessage; res: ServerResponse; params: Record<string, string>;
  query: URLSearchParams; body: any; ip: string; cookies: Record<string, string>;
  actor: Actor; accessToken: string | null; sessionId: string | null;
  setCookie: (c: string) => void; meta?: Record<string, unknown>; status?: number;
}
type Handler = (c: Ctx) => unknown | Promise<unknown>;
interface Route { method: string; re: RegExp; keys: string[]; auth: AuthMode; handler: Handler }

const routes: Route[] = [];
export function route(method: string, path: string, auth: AuthMode, handler: Handler) {
  const keys: string[] = [];
  const re = new RegExp("^/api/v1" + path.replace(/:(\w+)/g, (_, k) => (keys.push(k), "([^/]+)")) + "/?$");
  routes.push({ method, re, keys, auth, handler });
}
export const listRoutes = () => routes.map((r) => `${r.method} ${r.re.source}`);

const parseCookies = (h = "") =>
  Object.fromEntries(h.split(";").map((s) => s.trim().split("=")).filter((p) => p[0]).map(([k, ...v]) => [k, decodeURIComponent(v.join("="))]));

function readBody(req: IncomingMessage): Promise<any> {
  return new Promise((resolve) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => { try { resolve(raw ? JSON.parse(raw) : {}); } catch { resolve(null); } });
  });
}

/** Dựng Actor từ access token. Quyền luôn đọc lại từ DB → đổi role / khóa có hiệu lực ngay. */
function resolveActor(token: string | null, mode: AuthMode) {
  if (!token) fail(401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
  const t = db.tokens.get(token!);
  if (!t || t.exp < Date.now()) fail(401, "UNAUTHENTICATED", "Phiên đăng nhập đã hết hạn.");
  if (mode === "full" && t!.scope !== "FULL") fail(401, "UNAUTHENTICATED", "Token kích hoạt chỉ dùng cho API-03.");
  if (mode === "activate" && t!.scope !== "ACTIVATE") fail(401, "UNAUTHENTICATED", "Cần activationToken.");
  if (t!.sessionId) {
    const s = db.sessions.find((x) => x.id === t!.sessionId);
    if (!s || s.revokedAt) fail(401, "UNAUTHENTICATED", "Phiên đã bị thu hồi.");
    s!.lastActiveAt = isoVN();
  }
  const user = db.users.find((u) => u.id === t!.userId)!;
  if (mode === "full" && user.status !== "ACTIVE") fail(423, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa.");
  const emp = db.employees.find((e) => e.id === user.employeeId)!;
  return { actor: { user, emp, role: user.role, rank: ROLE_RANK[user.role], dept: deptById(emp.deptId)! }, sessionId: t!.sessionId };
}

export async function handle(req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url || "/", "http://x");
  const send = (status: number, payload: unknown, cookies: string[] = []) => {
    res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", ...(cookies.length ? { "Set-Cookie": cookies } : {}) });
    res.end(JSON.stringify(payload));
  };
  const cookies: string[] = [];
  try {
    const r = routes.find((x) => x.method === req.method && x.re.test(url.pathname));
    if (!r) fail(404, "NOT_FOUND", `Không có API ${req.method} ${url.pathname}`);
    const m = url.pathname.match(r!.re)!;
    const body = ["POST", "PATCH", "PUT"].includes(req.method!) ? await readBody(req) : {};
    if (body === null) fail(400, "VALIDATION", "Body không phải JSON hợp lệ.");
    const auth = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : null;
    const ctx = {
      req, res, query: url.searchParams, body, cookies: parseCookies(req.headers.cookie),
      params: Object.fromEntries(r!.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])),
      ip: String(req.headers["cf-connecting-ip"] || req.socket.remoteAddress || ""),
      accessToken: auth, sessionId: null, setCookie: (c: string) => { cookies.push(c); },
    } as unknown as Ctx;
    if (r!.auth !== "none") Object.assign(ctx, resolveActor(auth, r!.auth));
    await new Promise((ok) => setTimeout(ok, 120 + Math.random() * 180));   // giả lập độ trễ mạng
    const data = await r!.handler(ctx);
    send(ctx.status ?? 200, { success: true, data: data ?? null, ...(ctx.meta ? { meta: ctx.meta } : {}) }, cookies);
  } catch (e) {
    if (e instanceof HttpError) send(e.status, { success: false, errorCode: e.code, message: e.message }, cookies);
    else { console.error(e); send(500, { success: false, errorCode: "INTERNAL", message: "Lỗi máy chủ giả." }); }
  }
}

/** Ghi nhật ký kiểm toán (BE thật: chỉ INSERT + chuỗi hash + pg_advisory_xact_lock). */
export function audit(c: Ctx, action: string, targetType: string, targetId: string | null, detail: Record<string, unknown> = {}) {
  db.audits.push({
    id: db.audits.length + 1, actorUserId: c.actor?.user.id ?? null, action, targetType, targetId, detail,
    ip: c.ip, createdAt: isoVN(),
  });
}

/** Lấy tham số bắt buộc trong body, sai kiểu → 400. */
export function need<T = string>(body: any, key: string, kind: "string" | "number" | "boolean" = "string"): T {
  const v = body?.[key];
  if (v === undefined || v === null || (kind === "string" && (typeof v !== "string" || !v.trim())) || (kind !== "string" && typeof v !== kind))
    fail(400, "VALIDATION", `Thiếu hoặc sai trường "${key}".`);
  return (kind === "string" ? (v as string).trim() : v) as T;
}
