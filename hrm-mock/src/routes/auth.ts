// Luồng 1: Xác thực & Kích hoạt — API-01, 03, 04, 05, 31 (+ API riêng của mock: /__mock/*)
import { db, DEMO_PASSWORD, DEMO_TEMP_PASSWORD, ROLE_RANK, seed, type User } from "../db.ts";
import { audit, need, route, type Ctx } from "../http.ts";
import { deptById, permissionsOf } from "../rules.ts";
import { fail, isoVN, newToken, strongPassword, uuid } from "../util.ts";

const ACCESS_TTL = 15 * 60_000;
const REFRESH_TTL = 7 * 24 * 3600_000;
const COOKIE = "hrm_rt";
/** Refresh token đã bị xoay vòng → family, để phát hiện dùng lại (dấu hiệu bị đánh cắp). */
const rotated = new Map<string, string>();

// Dev chạy http nên bỏ Secure; BE thật bắt buộc thêm Secure.
const setRefreshCookie = (c: Ctx, token: string) =>
  c.setCookie(`${COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=${REFRESH_TTL / 1000}`);
const clearRefreshCookie = (c: Ctx) => c.setCookie(`${COOKIE}=; HttpOnly; SameSite=Lax; Path=/api/v1/auth; Max-Age=0`);

function issueAccess(userId: string, sessionId: string | null, scope: "FULL" | "ACTIVATE", ttl = ACCESS_TTL) {
  const token = newToken();
  db.tokens.set(token, { userId, sessionId, exp: Date.now() + ttl, scope });
  return token;
}

/** Tạo phiên đầy đủ: access token 15 phút + refresh token trong cookie HttpOnly. */
export function issueSession(c: Ctx, user: User) {
  const s = {
    id: uuid(), userId: user.id, familyId: uuid(), refreshToken: newToken(), refreshExp: Date.now() + REFRESH_TTL,
    device: String(c.req.headers["user-agent"] || "Không rõ thiết bị").slice(0, 120), ip: c.ip,
    createdAt: isoVN(), lastActiveAt: isoVN(), revokedAt: null,
  };
  db.sessions.push(s);
  setRefreshCookie(c, s.refreshToken);
  user.lastLoginAt = isoVN();
  return {
    accessToken: issueAccess(user.id, s.id, "FULL"), expiresIn: ACCESS_TTL / 1000,
    user: { id: user.id, role: user.role, rank: ROLE_RANK[user.role], status: user.status },
    requirePasswordChange: false,
  };
}

/** Thu hồi mọi phiên của một tài khoản (đổi quyền, khóa, cấp lại MK…). Trả số phiên bị thu hồi. */
export function revokeAllSessions(userId: string, exceptSessionId: string | null = null): number {
  let n = 0;
  for (const s of db.sessions)
    if (s.userId === userId && !s.revokedAt && s.id !== exceptSessionId) { s.revokedAt = isoVN(); n++; }
  for (const [k, t] of db.tokens) if (t.userId === userId && t.sessionId !== exceptSessionId) db.tokens.delete(k);
  return n;
}

// API-01 — Đăng nhập (01A)
route("POST", "/auth/login", "none", (c) => {
  if (!c.body.turnstileToken) fail(400, "TURNSTILE_FAILED", "Chưa xác minh Cloudflare Turnstile.");
  const email = need(c.body, "email").toLowerCase();
  const password = need(c.body, "password");
  const user = db.users.find((u) => u.email === email);
  if (!user) fail(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
  const u = user!;
  if (u.lockedUntil > Date.now()) fail(429, "RATE_LIMITED", "Sai mật khẩu quá 5 lần. Thử lại sau 15 phút.");

  const pending = u.status === "PENDING";
  const ok = pending ? u.tempPassword !== null && u.tempPassword === password
                     : u.password !== null && u.password === password;     // password_hash NULL → luôn sai
  if (!ok) {
    u.failedLoginCount++;
    if (u.failedLoginCount >= 5) { u.failedLoginCount = 0; u.lockedUntil = Date.now() + 15 * 60_000; }
    fail(401, "INVALID_CREDENTIALS", "Email hoặc mật khẩu không đúng.");
  }
  u.failedLoginCount = 0;
  if (u.status === "LOCKED") fail(423, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa. Liên hệ quản trị viên.");
  if (pending) {
    if (!u.tempPasswordExpiresAt || u.tempPasswordExpiresAt < Date.now())
      fail(410, "TEMP_PASSWORD_EXPIRED", "Mật khẩu tạm đã hết hạn. Liên hệ HR để được cấp lại.");
    return { requirePasswordChange: true, activationToken: issueAccess(u.id, null, "ACTIVATE", 10 * 60_000), expiresIn: 600 };
  }
  return issueSession(c, u);
});

// API-03 — Kích hoạt tài khoản PENDING (07B), chỉ nhận activationToken
route("POST", "/auth/activate-password", "activate", (c) => {
  const u = c.actor.user;
  const temp = need(c.body, "tempPassword"), pw = need(c.body, "newPassword"), confirm = need(c.body, "confirmPassword");
  if (u.status !== "PENDING") fail(409, "CONFLICT_STALE", "Tài khoản không ở trạng thái chờ kích hoạt.");
  if (!u.tempPasswordExpiresAt || u.tempPasswordExpiresAt < Date.now())
    fail(410, "TEMP_PASSWORD_EXPIRED", "Mật khẩu tạm đã hết hạn. Liên hệ HR để được cấp lại.");
  if (temp !== u.tempPassword) fail(401, "INVALID_CREDENTIALS", "Mật khẩu tạm không đúng.");
  if (pw !== confirm) fail(400, "VALIDATION", "Mật khẩu xác nhận không khớp.");
  if (!strongPassword(pw) || pw === temp)
    fail(400, "WEAK_PASSWORD", "Mật khẩu mới cần ≥ 12 ký tự, có chữ hoa, chữ số, ký tự đặc biệt và khác mật khẩu tạm.");
  Object.assign(u, { password: pw, tempPassword: null, tempPasswordExpiresAt: null, status: "ACTIVE" });
  db.tokens.delete(c.accessToken!);
  audit(c, "ACTIVATE_ACCOUNT", "user", u.id);
  return { status: "ACTIVE", ...issueSession(c, u) };
});

// API-04 — Gia hạn phiên bằng cookie (xoay vòng refresh token)
route("POST", "/auth/refresh", "none", (c) => {
  const token = c.cookies[COOKIE];
  if (!token) fail(401, "UNAUTHENTICATED", "Chưa đăng nhập.");
  const reusedFamily = rotated.get(token);
  if (reusedFamily) {                                   // token cũ bị dùng lại → thu hồi cả family
    for (const s of db.sessions) if (s.familyId === reusedFamily) s.revokedAt ??= isoVN();
    clearRefreshCookie(c);
    fail(401, "UNAUTHENTICATED", "Phiên không hợp lệ. Vui lòng đăng nhập lại.");
  }
  const s = db.sessions.find((x) => x.refreshToken === token && !x.revokedAt && x.refreshExp > Date.now());
  if (!s) { clearRefreshCookie(c); fail(401, "UNAUTHENTICATED", "Phiên đã hết hạn."); }
  const user = db.users.find((u) => u.id === s!.userId)!;
  if (user.status !== "ACTIVE") { s!.revokedAt = isoVN(); clearRefreshCookie(c); fail(423, "ACCOUNT_LOCKED", "Tài khoản đã bị khóa."); }
  rotated.set(token, s!.familyId);
  s!.refreshToken = newToken();
  s!.lastActiveAt = isoVN();
  setRefreshCookie(c, s!.refreshToken);
  return { accessToken: issueAccess(user.id, s!.id, "FULL"), expiresIn: ACCESS_TTL / 1000 };
});

// API-05 — Đăng xuất (chạy được cả khi access token đã hết hạn)
route("POST", "/auth/logout", "none", (c) => {
  const s = db.sessions.find((x) => x.refreshToken === c.cookies[COOKIE]);
  if (s) { s.revokedAt ??= isoVN(); for (const [k, t] of db.tokens) if (t.sessionId === s.id) db.tokens.delete(k); }
  if (c.accessToken) db.tokens.delete(c.accessToken);
  clearRefreshCookie(c);
  return { message: "Đã đăng xuất thành công" };
});

// API-31 — Thông tin tối thiểu để dựng giao diện
route("GET", "/me", "full", (c) => {
  const { user, emp, role, rank } = c.actor;
  const d = deptById(emp.deptId)!;
  return {
    userId: user.id, employeeId: emp.id, fullName: emp.fullName, email: user.email, jobTitle: emp.jobTitle,
    deptId: d.id, deptName: d.name, role, rank,
    scope: { type: user.scopeType, deptPath: user.scopeDeptPath }, permissions: permissionsOf(role, emp.osaTier, emp.id),
  };
});

// ---------- Chỉ có ở mock (không thuộc Excel) ----------
route("POST", "/__mock/reset", "none", () => { seed(); rotated.clear(); return { message: "Đã nạp lại dữ liệu mẫu" }; });
route("GET", "/__mock/accounts", "none", () => db.users.map((u) => {
  const e = db.employees.find((x) => x.id === u.employeeId)!;
  return { email: u.email, password: u.status === "PENDING" ? DEMO_TEMP_PASSWORD : DEMO_PASSWORD, role: u.role, status: u.status, fullName: e.fullName };
}));
