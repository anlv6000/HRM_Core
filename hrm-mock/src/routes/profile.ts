// Luồng 7: Hồ sơ cá nhân & phiên — API-27, 28, 29, 30
import { db, ROLE_RANK } from "../db.ts";
import { need, route } from "../http.ts";
import { deptById, empById } from "../rules.ts";
import { fail, isoVN, strongPassword } from "../util.ts";

const scopeLabel = { ALL_SYSTEM: "Toàn hệ thống", COMPANY: "Toàn công ty", SUBTREE: "Nhánh phòng ban", DEPARTMENT: "Phòng ban của tôi" };

// API-27 — Hồ sơ cá nhân (07A)
route("GET", "/me/profile", "full", (c) => {
  const { user, emp } = c.actor;
  const d = deptById(emp.deptId)!;
  return {
    profile: {
      empCode: emp.empCode, fullName: emp.fullName, email: user.email, phone: emp.phone, jobTitle: emp.jobTitle,
      deptName: d.name, role: user.role, rank: ROLE_RANK[user.role], status: user.status,
      scopeLabel: `${scopeLabel[user.scopeType]}${user.scopeDeptPath ? ` (${user.scopeDeptPath})` : ""}`,
      managerName: emp.managerId ? empById(emp.managerId)?.fullName ?? null : null,
    },
    todayShortMsg: emp.shortMsg ?? "",
    sessions: db.sessions.filter((s) => s.userId === user.id && !s.revokedAt)
      .sort((x, y) => y.lastActiveAt.localeCompare(x.lastActiveAt))
      .map((s) => ({ id: s.id, device: s.device, ip: s.ip, createdAt: s.createdAt, lastActiveAt: s.lastActiveAt, isCurrent: s.id === c.sessionId })),
  };
});

// API-28 — Lưu SĐT + message nhanh (không làm tăng employees.version)
route("PATCH", "/me/profile", "full", (c) => {
  const { emp } = c.actor, b = c.body;
  if (b.phone !== undefined) {
    const p = String(b.phone).replace(/[\s.]/g, "");
    if (!/^0\d{9,10}$/.test(p)) fail(400, "VALIDATION", "Số điện thoại không đúng định dạng.");
    emp.phone = p;
  }
  if (b.todayShortMsg !== undefined) {
    if (String(b.todayShortMsg).length > 120) fail(400, "VALIDATION", "Message tối đa 120 ký tự.");
    emp.shortMsg = b.todayShortMsg; emp.shortMsgUpdatedAt = isoVN();
  }
  return { message: "Đã lưu thông tin và đồng bộ lên Tháp OSA" };
});

// API-29 — Đổi mật khẩu (bộ đếm sai riêng, không ảnh hưởng khóa đăng nhập)
route("POST", "/me/change-password", "full", (c) => {
  const u = c.actor.user, b = c.body;
  if (u.pwdChangeLockedUntil > Date.now()) fail(429, "RATE_LIMITED", "Sai mật khẩu hiện tại quá 5 lần. Thử lại sau 15 phút.");
  const cur = need(b, "currentPassword"), pw = need(b, "newPassword");
  if (cur !== u.password) {
    u.pwdChangeFailCount++;
    if (u.pwdChangeFailCount >= 5) { u.pwdChangeFailCount = 0; u.pwdChangeLockedUntil = Date.now() + 15 * 60_000; }
    fail(401, "INVALID_CREDENTIALS", "Mật khẩu hiện tại không đúng.");
  }
  u.pwdChangeFailCount = 0;
  if (!strongPassword(pw) || pw === cur) fail(400, "WEAK_PASSWORD", "Mật khẩu mới cần ≥ 12 ký tự, có chữ hoa, chữ số, ký tự đặc biệt và khác mật khẩu cũ.");
  u.password = pw;
  let n = 0;
  if (b.revokeOtherSessions)
    for (const s of db.sessions) if (s.userId === u.id && !s.revokedAt && s.id !== c.sessionId) { s.revokedAt = isoVN(); n++; }
  return { message: "Đổi mật khẩu thành công", revokedSessionsCount: n };
});

// API-30 — Thu hồi 1 phiên đăng nhập khác của chính mình
route("DELETE", "/me/sessions/:sessionId", "full", (c) => {
  const s = db.sessions.find((x) => x.id === c.params.sessionId && x.userId === c.actor.user.id && !x.revokedAt);
  if (!s) fail(404, "NOT_FOUND", "Phiên không tồn tại hoặc không thuộc về bạn.");
  if (s!.id === c.sessionId) fail(409, "CONFLICT_STALE", "Không thu hồi phiên hiện tại (dùng Đăng xuất).");
  s!.revokedAt = isoVN();
  for (const [k, t] of db.tokens) if (t.sessionId === s!.id) db.tokens.delete(k);
  return { message: "Đã thu hồi phiên đăng nhập" };
});
