// Luồng 6: Quản lý tài khoản & DEV — API-23, 24, 25, 26 (chỉ DEV, HR_ADMIN)
import { db, ROLE_RANK, type Role } from "../db.ts";
import { audit, need, route, type Ctx } from "../http.ts";
import { assertScopeMatchesRole, deptById, empById, scopePathFor } from "../rules.ts";
import { fail, fold, genTempPassword, isoVN, paginate } from "../util.ts";
import { revokeAllSessions } from "./auth.ts";

const ROLES: Role[] = ["DEV", "HR_ADMIN", "MANAGER", "EMPLOYEE"];
function adminOnly(c: Ctx) {
  if (c.actor.role !== "DEV" && c.actor.role !== "HR_ADMIN") fail(403, "FORBIDDEN_SCOPE", "Chỉ DEV (999) và HR_ADMIN được truy cập.");
}
const scopeLabel = (type: string, path: string | null) =>
  ({ ALL_SYSTEM: "Toàn hệ thống", COMPANY: "Toàn công ty", SUBTREE: `Nhánh ${path}`, DEPARTMENT: `Phòng ${path}` }[type] ?? type);

// API-23 — Danh sách tài khoản (04A)
route("GET", "/accounts", "full", (c) => {
  adminOnly(c);
  const q = c.query, a = c.actor;
  const role = q.get("role") || "ALL", status = q.get("status") || "ALL", search = fold(q.get("search") || "");
  const rows = db.users.map((u) => {
    const e = empById(u.employeeId)!;
    return {
      id: u.id, email: u.email, employeeId: e.id, empCode: e.empCode, fullName: e.fullName, deptName: deptById(e.deptId)!.name,
      role: u.role, rank: ROLE_RANK[u.role], scopeType: u.scopeType, scopeDeptPath: u.scopeDeptPath,
      scopeLabel: scopeLabel(u.scopeType, u.scopeDeptPath), status: u.status, lastLoginAt: u.lastLoginAt,
      canEdit: u.id !== a.user.id && !(a.role === "HR_ADMIN" && u.role === "DEV"),
    };
  });
  const filtered = rows.filter((r) => (role === "ALL" || r.role === role) && (status === "ALL" || r.status === status) &&
    (!search || fold(`${r.email} ${r.fullName} ${r.empCode}`).includes(search)));
  const pg = paginate(filtered, Number(q.get("page")) || 1, Number(q.get("limit")) || 20);
  c.meta = pg.meta;
  return {
    kpi: { total: rows.length, active: rows.filter((r) => r.status === "ACTIVE").length,
           pending: rows.filter((r) => r.status === "PENDING").length, locked: rows.filter((r) => r.status === "LOCKED").length },
    items: pg.items,
  };
});

// API-24 — Cấp tài khoản mới (04B)
route("POST", "/accounts", "full", (c) => {
  adminOnly(c);
  const a = c.actor, b = c.body;
  const e = empById(need(b, "employeeId"));
  if (!e) fail(400, "VALIDATION", "Nhân sự không tồn tại.");
  if (db.users.some((u) => u.employeeId === e!.id)) fail(409, "DUPLICATE", "Nhân sự đã có tài khoản.");
  const email = need(b, "email").toLowerCase();
  if (db.users.some((u) => u.email === email)) fail(409, "DUPLICATE", "Email đã được dùng.");
  const role = need(b, "role") as Role;
  if (!ROLES.includes(role)) fail(400, "VALIDATION", "Vai trò không hợp lệ.");
  if (role === "DEV" && a.role !== "DEV") fail(403, "RANK_NOT_HIGHER", "Chỉ DEV được cấp vai trò DEV.");
  assertScopeMatchesRole(role, need(b, "scopeType"), b.scopeDeptPath ?? null, e!);
  const temp = genTempPassword();
  const u = {
    id: crypto.randomUUID(), employeeId: e!.id, email, password: null, tempPassword: temp,
    tempPasswordExpiresAt: Date.now() + 72 * 3600_000, role, scopeType: b.scopeType,
    scopeDeptPath: scopePathFor(role, b.scopeDeptPath ?? null, e!), status: "PENDING" as const, lastLoginAt: null,
    failedLoginCount: 0, lockedUntil: 0, pwdChangeFailCount: 0, pwdChangeLockedUntil: 0, createdAt: isoVN(),
  };
  db.users.push(u);
  audit(c, "CREATE_ACCOUNT", "user", u.id, { role, email });
  c.status = 201;
  return { accountId: u.id, status: "PENDING", tempPassword: temp, tempPasswordExpiresAt: isoVN(u.tempPasswordExpiresAt) };
});

// API-25 — Sửa role / scope / khóa (04B). Cấp lại MK dùng API-11.
route("PATCH", "/accounts/:id", "full", (c) => {
  adminOnly(c);
  const a = c.actor, b = c.body;
  const u = db.users.find((x) => x.id === c.params.id);
  if (!u) fail(404, "NOT_FOUND", "Không tìm thấy tài khoản.");
  if (u!.id === a.user.id) fail(403, "FORBIDDEN_SELF_EDIT", "Không sửa role/scope/trạng thái của chính mình.");
  if (a.role === "HR_ADMIN" && u!.role === "DEV") fail(403, "RANK_NOT_HIGHER", "HR_ADMIN không sửa tài khoản DEV.");
  const role = (b.role ?? u!.role) as Role;
  if (!ROLES.includes(role)) fail(400, "VALIDATION", "Vai trò không hợp lệ.");
  if (role === "DEV" && a.role !== "DEV") fail(403, "RANK_NOT_HIGHER", "Chỉ DEV được cấp vai trò DEV.");
  const scopeType = b.scopeType ?? u!.scopeType;
  const e = empById(u!.employeeId)!;
  assertScopeMatchesRole(role, scopeType, b.scopeDeptPath ?? u!.scopeDeptPath, e);
  const status = b.status ?? u!.status;
  if (!["ACTIVE", "LOCKED", u!.status].includes(status)) fail(400, "VALIDATION", "Chỉ đổi giữa ACTIVE và LOCKED.");
  if (status === "ACTIVE" && u!.status === "PENDING") fail(400, "VALIDATION", "Tài khoản PENDING phải tự kích hoạt bằng mật khẩu tạm.");
  const before = { role: u!.role, scopeType: u!.scopeType, scopeDeptPath: u!.scopeDeptPath, status: u!.status };
  Object.assign(u!, { role, scopeType, scopeDeptPath: scopePathFor(role, b.scopeDeptPath ?? u!.scopeDeptPath, e), status });
  const changed = JSON.stringify(before) !== JSON.stringify({ role: u!.role, scopeType: u!.scopeType, scopeDeptPath: u!.scopeDeptPath, status: u!.status });
  const revoked = changed ? revokeAllSessions(u!.id) : 0;
  if (changed) audit(c, "UPDATE_ACCOUNT", "user", u!.id, { before, after: { role, scopeType, status } });
  return { message: "Cập nhật phân quyền tài khoản thành công", revokedSessions: revoked };
});

// API-26 — Nhật ký kiểm toán
route("GET", "/admin/audit-logs", "full", (c) => {
  adminOnly(c);
  const q = c.query;
  const items = db.audits.filter((x) =>
    (!q.get("actorId") || x.actorUserId === q.get("actorId")) && (!q.get("action") || x.action === q.get("action")) &&
    (!q.get("fromDate") || x.createdAt.slice(0, 10) >= q.get("fromDate")!))
    .slice().reverse().map((x) => ({ ...x, actorEmail: db.users.find((u) => u.id === x.actorUserId)?.email ?? null }));
  const pg = paginate(items, Number(q.get("page")) || 1, Number(q.get("limit")) || 50);
  c.meta = pg.meta;
  return { items: pg.items };
});
