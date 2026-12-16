// Luồng 2: Nhân sự & Tháp OSA — API-07, 08, 09, 10, 11, 32
import { db, type Employee, type EmpStatus } from "../db.ts";
import { audit, need, route } from "../http.ts";
import {
  canManageEmployee, canSeeDept, canSeeEmployee, canSeeReportsOf, canViewOsa, deptById, empById, isSubordinateOf, pathOf, permissionsOf, userOfEmp,
  type Actor,
} from "../rules.ts";
import { fail, fold, genTempPassword, isDate, isoVN, paginate, vnToday } from "../util.ts";
import { revokeAllSessions } from "./auth.ts";

const under = (path: string, root: string) => path === root || path.startsWith(root + ".");
const STATUSES: EmpStatus[] = ["ONBOARDING", "ACTIVE", "ON_LEAVE", "INACTIVE"];

/** Trạng thái nộp báo cáo theo ngày: SUBMITTED (xanh) / MISSING (đỏ) / ON_LEAVE, INACTIVE (xám, không tính). */
export function reportStatusOf(e: Employee, date: string) {
  const r = db.reports.find((x) => x.employeeId === e.id && x.reportDate === date);
  const quickMsg = date === vnToday() && e.shortMsg && e.shortMsgUpdatedAt?.startsWith(date) ? e.shortMsg : null;
  if (r) {
    const shortMsg = quickMsg && e.shortMsgUpdatedAt! > r.updatedAt ? quickMsg : r.shortSummary;
    return { reportStatus: "SUBMITTED" as const, submittedAt: r.updatedAt, shortMsg, report: r };
  }
  if (e.status === "ON_LEAVE" || e.status === "INACTIVE")
    return { reportStatus: e.status, submittedAt: null, shortMsg: null, report: null };
  return { reportStatus: "MISSING" as const, submittedAt: null, shortMsg: quickMsg, report: null };
}
const required = (e: Employee) => e.status === "ACTIVE" || e.status === "ONBOARDING";

function card(e: Employee, date: string) {
  const s = reportStatusOf(e, date);
  return {
    id: e.id, empCode: e.empCode, fullName: e.fullName, jobTitle: e.jobTitle, status: e.status,
    reportStatus: s.reportStatus, submittedAt: s.submittedAt, shortMsg: s.shortMsg,
  };
}

function parseDate(v: string | null) {
  const date = v || vnToday();
  if (!isDate(date)) fail(400, "VALIDATION", "Ngày không đúng định dạng YYYY-MM-DD.");
  if (date > vnToday()) fail(400, "VALIDATION", "Không chọn được ngày trong tương lai.");
  return date;
}

// API-07 — Tháp OSA 3 tầng + trạng thái nộp báo cáo theo ngày (02A)
route("GET", "/employees/osa-pyramid", "full", (c) => {
  const a = c.actor, q = c.query;
  if (!canViewOsa(a)) fail(403, "FORBIDDEN_SCOPE", "Nhân sự tuyến dưới (tầng 3) không có quyền xem trang Nhân sự & Tháp OSA.");
  const d = deptById(q.get("deptId") || "") ?? (a.role === "EMPLOYEE" ? a.dept : db.depts.find((x) => x.path === (a.user.scopeDeptPath || "cty")));
  if (!d) fail(404, "NOT_FOUND", "Không tìm thấy phòng ban.");
  if (!canSeeDept(a, d!)) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền xem phòng ban này.");
  const date = parseDate(q.get("date"));
  const filter = (q.get("reportStatus") || "ALL").toUpperCase();
  if (!["ALL", "SUBMITTED", "MISSING"].includes(filter)) fail(400, "VALIDATION", "reportStatus không hợp lệ.");
  const includeInactive = q.get("includeInactive") === "true";
  if (includeInactive && a.role !== "DEV" && a.role !== "HR_ADMIN")
    fail(403, "FORBIDDEN_SCOPE", "Chỉ HR_ADMIN và DEV được xem nhân sự đã nghỉ.");

  const visible = (e: Employee) => !e.deletedAt && canSeeEmployee(a, e) && (includeInactive || e.status !== "INACTIVE");
  const inSub = (e: Employee, root: string) => under(pathOf(e), root);
  const matches = (e: Employee) => filter === "ALL" || reportStatusOf(e, date).reportStatus === filter;

  const leader = d!.headEmployeeId ? empById(d!.headEmployeeId) : undefined;
  const children = db.depts.filter((x) => x.parentId === d!.id);
  const teams = children.length ? children : [d!];
  const all = db.employees.filter((e) => visible(e) && inSub(e, d!.path));

  const tier2Leads = children.map((t) => {
    const head = t.headEmployeeId ? empById(t.headEmployeeId) : undefined;
    if (!head || !visible(head)) return null;
    const members = all.filter((e) => inSub(e, t.path) && e.id !== head.id);
    return { ...card(head, date), teamId: t.id, teamName: t.name, memberCount: members.length, dimmed: !matches(head) };
  }).filter(Boolean);

  const groupOf = (e: Employee) => teams.find((t) => inSub(e, t.path));
  const tier3All = all.filter((e) => e.id !== leader?.id && !children.some((t) => t.headEmployeeId === e.id));
  const tier3Summary = teams.map((t) => {
    const list = tier3All.filter((e) => groupOf(e)?.id === t.id);
    const st = list.map((e) => reportStatusOf(e, date).reportStatus);
    return {
      teamId: t.id, team: t.name, total: list.length,
      submitted: st.filter((s) => s === "SUBMITTED").length, missing: st.filter((s) => s === "MISSING").length,
      onLeave: st.filter((s) => s === "ON_LEAVE").length,
      preview: list.slice(0, 6).map((e) => ({ id: e.id, fullName: e.fullName, reportStatus: reportStatusOf(e, date).reportStatus })),
    };
  });

  const group = q.get("group");
  const expanded = q.get("expanded") !== "false";
  const list = tier3All.filter((e) => (!group || groupOf(e)?.id === group) && matches(e))
    .map((e) => ({ ...card(e, date), teamId: groupOf(e)?.id ?? null, teamName: groupOf(e)?.name ?? null }));
  const pg = paginate(list, Number(q.get("page")) || 1, Number(q.get("limit")) || 8);

  const req = all.filter(required);
  const st = all.map((e) => reportStatusOf(e, date).reportStatus);
  return {
    date, dept: { id: d!.id, name: d!.name, path: d!.path, totalEmployees: all.length },
    kpi: {
      required: req.length, submitted: req.filter((e) => reportStatusOf(e, date).reportStatus === "SUBMITTED").length,
      missing: st.filter((s) => s === "MISSING").length, onLeave: st.filter((s) => s === "ON_LEAVE").length,
    },
    tier1Leader: leader && visible(leader)
      ? { ...card(leader, date), subCount: all.length - 1, dimmed: !matches(leader) } : null,
    tier2Leads, tier3Summary,
    tier3Employees: expanded ? { items: pg.items, page: pg.meta.page, totalPages: pg.meta.totalPages, total: pg.meta.total }
                             : { items: [], page: 1, totalPages: 1, total: list.length },
  };
});

// API-32 — Ô chọn nhân sự (autocomplete)
route("GET", "/employees/search", "full", (c) => {
  const a = c.actor, q = c.query;
  const text = fold(q.get("q") || "");
  const deptId = q.get("deptId"), projectId = q.get("projectId");
  if (text.length < 2 && !deptId && !projectId) fail(400, "VALIDATION", "Nhập ít nhất 2 ký tự.");
  const d = deptId ? deptById(deptId) : undefined;
  const status = q.get("status");
  const hasAccount = q.get("hasAccount");
  const items = db.employees.filter((e) =>
    !e.deletedAt && canSeeEmployee(a, e) &&
    (!text || fold(`${e.fullName} ${e.empCode} ${userOfEmp(e.id)?.email ?? ""}`).includes(text)) &&
    (!d || under(pathOf(e), d.path)) &&
    (!projectId || db.members.some((m) => m.projectId === projectId && m.employeeId === e.id)) &&
    (!status || status === "ALL" || e.status === status) &&
    (hasAccount === null || (hasAccount === "true") === !!userOfEmp(e.id)),
  ).slice(0, Math.min(50, Number(q.get("limit")) || 10));
  return {
    items: items.map((e) => ({
      id: e.id, empCode: e.empCode, fullName: e.fullName, jobTitle: e.jobTitle,
      deptId: e.deptId, deptName: deptById(e.deptId)!.name, osaTier: e.osaTier, status: e.status,
    })),
  };
});

// Xem trước mã nhân viên tự tăng tiếp theo cho modal 02D
route("GET", "/employees/next-code", "full", (c) => {
  if (!permissionsOf(c.actor.role).includes("employee.create")) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền thêm nhân sự.");
  return { empCode: nextEmpCode() };
});

// API-08 — Drawer chi tiết nhân sự (02B), kèm báo cáo của ngày đang lọc
route("GET", "/employees/:id", "full", (c) => {
  const a = c.actor;
  if (!canViewOsa(a) && c.params.id !== a.emp.id) fail(403, "FORBIDDEN_SCOPE", "Nhân sự tuyến dưới (tầng 3) không có quyền xem hồ sơ nhân sự khác.");
  const e = empById(c.params.id);
  if (!e || !canSeeEmployee(a, e)) fail(404, "NOT_FOUND", "Không tìm thấy nhân sự.");
  const date = parseDate(c.query.get("date"));
  const chain: Employee[] = [];
  const seen = new Set<string>();
  for (let x: Employee | undefined = e; x && !seen.has(x.id) && chain.length < 20; x = x.managerId ? empById(x.managerId) : undefined) {
    seen.add(x.id);
    chain.unshift(x);
  }
  const s = reportStatusOf(e!, date);
  const manage = canManageEmployee(a, e!);
  const u = userOfEmp(e!.id);
  const seeAccount = u && (a.role === "DEV" || a.role === "HR_ADMIN" || manage || e!.id === a.emp.id);
  const d = deptById(e!.deptId)!;
  const canReadReport = canSeeReportsOf(a, e!);
  return {
    employee: {
      id: e!.id, code: e!.empCode, fullName: e!.fullName, jobTitle: e!.jobTitle, deptId: d.id, deptName: d.name,
      deptPath: d.path, osaTier: e!.osaTier, managerId: e!.managerId,
      managerName: e!.managerId ? empById(e!.managerId)?.fullName ?? null : null,
      status: e!.status, shortMsg: e!.shortMsg, version: e!.version, phone: manage || e!.id === a.emp.id ? e!.phone : null,
    },
    chainOfCommand: chain.map((x) => x.id),
    chainNames: chain.map((x) => x.fullName),
    dailyReport: {
      date, status: s.reportStatus, submittedAt: s.submittedAt,
      shortSummary: canReadReport ? (s.report?.shortSummary ?? null) : null,
      completedWork: canReadReport ? (s.report?.completedWork ?? null) : null,
      nextPlan: canReadReport ? (s.report?.nextPlan ?? null) : null,
      blocker: canReadReport ? (s.report?.blocker || null) : null,
    },
    account: seeAccount ? { userId: u!.id, email: u!.email, role: u!.role, status: u!.status } : null,
    canEdit: manage,
    canResetPassword: !!u && (a.role === "DEV" || (a.role === "HR_ADMIN" && u.role !== "DEV")) && e!.id !== a.emp.id,
  };
});

function assertManagerLimits(a: Actor, deptId: string, managerId: string | null, osaTier: number) {
  if (a.role !== "MANAGER") return;
  const d = deptById(deptId);
  if (!d || !under(d.path, a.user.scopeDeptPath!)) fail(403, "FORBIDDEN_SCOPE", "Phòng ban nằm ngoài nhánh bạn quản lý.");
  if (managerId) { const m = empById(managerId); if (!m || !under(pathOf(m), a.user.scopeDeptPath!)) fail(403, "FORBIDDEN_SCOPE", "Quản lý trực tiếp nằm ngoài nhánh."); }
  if (osaTier <= a.emp.osaTier) fail(403, "RANK_NOT_HIGHER", "Không đặt tầng OSA ngang hoặc cao hơn tầng của bạn.");
}

function nextEmpCode(): string {
  let max = 0;
  for (const e of db.employees) {
    const m = /^NV(\d+)$/i.exec(e.empCode);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `NV${String(max + 1).padStart(3, "0")}`;
}

// API-09 — Thêm nhân sự + tài khoản PENDING (02D)
route("POST", "/employees", "full", (c) => {
  const a = c.actor, b = c.body;
  if (!permissionsOf(a.role).includes("employee.create")) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền thêm nhân sự.");
  const deptId = need(b, "deptId"), empCode = nextEmpCode(), fullName = need(b, "fullName");
  const jobTitle = need(b, "jobTitle"), email = need(b, "email").toLowerCase();
  const osaTier = Number(b.osaTier ?? 3), managerId = b.managerId || null;
  const status: EmpStatus = b.status === "ACTIVE" ? "ACTIVE" : "ONBOARDING";
  if (![1, 2, 3].includes(osaTier)) fail(400, "VALIDATION", "Tầng OSA phải là 1, 2 hoặc 3.");
  if (!deptById(deptId)) fail(400, "VALIDATION", "Phòng ban không tồn tại.");
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) fail(400, "VALIDATION", "Email không hợp lệ.");
  assertManagerLimits(a, deptId, managerId, osaTier);
  if (db.users.some((u) => u.email === email)) fail(409, "DUPLICATE", "Email đã được dùng cho tài khoản khác.");

  const e: Employee = {
    id: crypto.randomUUID(), empCode, fullName, jobTitle, phone: "", deptId, osaTier, managerId, status,
    shortMsg: null, shortMsgUpdatedAt: null, version: 1, deletedAt: null,
  };
  db.employees.push(e);
  const admin = a.role === "DEV" || a.role === "HR_ADMIN";
  const temp = admin ? genTempPassword() : null;
  const u = {
    id: crypto.randomUUID(), employeeId: e.id, email, password: null, tempPassword: temp,
    tempPasswordExpiresAt: temp ? Date.now() + 72 * 3600_000 : null, role: "EMPLOYEE" as const,
    scopeType: "DEPARTMENT" as const, scopeDeptPath: deptById(deptId)!.path, status: "PENDING" as const,
    lastLoginAt: null, failedLoginCount: 0, lockedUntil: 0, pwdChangeFailCount: 0, pwdChangeLockedUntil: 0, createdAt: isoVN(),
  };
  db.users.push(u);
  audit(c, "CREATE_EMPLOYEE", "employee", e.id, { empCode });
  c.status = 201;
  return {
    employeeId: e.id, empCode: e.empCode, userId: u.id, accountStatus: "PENDING", tempPassword: temp,
    tempPasswordExpiresAt: temp ? isoVN(u.tempPasswordExpiresAt!) : null,
  };
});

// API-10 — Lưu thay đổi trên Drawer (02B)
route("PATCH", "/employees/:id", "full", (c) => {
  const a = c.actor, b = c.body;
  const e = empById(c.params.id);
  if (!e || !canSeeEmployee(a, e)) fail(404, "NOT_FOUND", "Không tìm thấy nhân sự.");
  if (e!.id === a.emp.id) fail(403, "FORBIDDEN_SELF_EDIT", "Không sửa hồ sơ của chính mình ở đây (dùng trang Hồ sơ cá nhân).");
  if (!canManageEmployee(a, e!)) fail(403, "RANK_NOT_HIGHER", "Bạn không có quyền sửa nhân sự này.");
  if (Number(b.version) !== e!.version) fail(409, "CONFLICT_STALE", "Hồ sơ vừa được người khác cập nhật. Tải lại để xem bản mới.");

  const next = {
    deptId: b.deptId ?? e!.deptId, osaTier: Number(b.osaTier ?? e!.osaTier), managerId: b.managerId === undefined ? e!.managerId : b.managerId || null,
    jobTitle: b.jobTitle ?? e!.jobTitle, status: (b.status ?? e!.status) as EmpStatus,
  };
  if (!STATUSES.includes(next.status)) fail(400, "VALIDATION", "Trạng thái không hợp lệ.");
  if (![1, 2, 3].includes(next.osaTier)) fail(400, "VALIDATION", "Tầng OSA phải là 1, 2 hoặc 3.");
  if (!deptById(next.deptId)) fail(400, "VALIDATION", "Phòng ban không tồn tại.");
  if (next.managerId === e!.id) fail(400, "VALIDATION", "Không chọn chính nhân sự làm quản lý trực tiếp.");
  if (next.managerId) {
    const mgr = empById(next.managerId);
    if (!mgr) fail(400, "VALIDATION", "Quản lý trực tiếp không tồn tại.");
    if (isSubordinateOf(e!.id, mgr!)) fail(400, "VALIDATION", "Không thể chọn nhân sự thuộc tuyến dưới làm quản lý trực tiếp.");
  }
  assertManagerLimits(a, next.deptId, next.managerId, next.osaTier);

  const u = userOfEmp(e!.id);
  let revoked = 0;
  if (next.deptId !== e!.deptId && u?.role === "MANAGER") {
    if (a.role !== "DEV" && a.role !== "HR_ADMIN") fail(403, "FORBIDDEN_SCOPE", "Chỉ HR_ADMIN/DEV được chuyển phòng cho MANAGER.");
    const sp = b.newScopeDeptPath;
    if (!sp) fail(400, "SCOPE_REQUIRED", "Chuyển phòng cho MANAGER cần chọn nhánh quản lý mới.");
    if (!under(deptById(next.deptId)!.path, sp)) fail(400, "SCOPE_MISMATCH", "Nhánh quản lý mới phải chứa phòng mới.");
    u.scopeDeptPath = sp;
    revoked += revokeAllSessions(u.id);
  }
  if (u && u.role === "EMPLOYEE") u.scopeDeptPath = deptById(next.deptId)!.path;

  const adminChanged = (Object.keys(next) as (keyof typeof next)[]).some((k) => next[k] !== (e as any)[k]);
  if (next.status === "INACTIVE" && e!.status !== "INACTIVE" && u) { u.status = "LOCKED"; revoked += revokeAllSessions(u.id); }
  const old = { ...e! };
  Object.assign(e!, next);
  if (adminChanged) e!.version++;
  if (typeof b.shortMsg === "string" && b.shortMsg !== old.shortMsg) {
    if (b.shortMsg.length > 120) fail(400, "VALIDATION", "Message tối đa 120 ký tự.");
    e!.shortMsg = b.shortMsg; e!.shortMsgUpdatedAt = isoVN();
  }
  audit(c, "UPDATE_EMPLOYEE", "employee", e!.id, { before: { deptId: old.deptId, status: old.status, osaTier: old.osaTier }, after: next });
  return { message: "Cập nhật nhân sự thành công", employee: { id: e!.id, status: e!.status, version: e!.version },
           accountStatus: u?.status ?? null, revokedSessions: revoked };
});

// API-11 — Cấp lại mật khẩu (02C, cũng là nút "Cấp MK" ở 04A) — chỉ DEV/HR_ADMIN
route("POST", "/employees/:id/reset-password", "full", (c) => {
  const a = c.actor;
  const e = empById(c.params.id);
  if (!e || !canSeeEmployee(a, e)) fail(404, "NOT_FOUND", "Không tìm thấy nhân sự.");
  if (a.role !== "DEV" && a.role !== "HR_ADMIN") fail(403, "FORBIDDEN_SCOPE", "Chỉ quản trị viên được cấp lại mật khẩu.");
  if (e!.id === a.emp.id) fail(403, "FORBIDDEN_SELF_EDIT", "Đổi mật khẩu của chính mình ở trang Hồ sơ cá nhân.");
  const u = userOfEmp(e!.id);
  if (!u) fail(409, "NO_ACCOUNT", "Nhân sự chưa có tài khoản. Cấp tài khoản ở trang Quản lý tài khoản.");
  if (a.role === "HR_ADMIN" && u!.role === "DEV") fail(403, "RANK_NOT_HIGHER", "HR_ADMIN không cấp lại mật khẩu cho tài khoản DEV.");
  const temp = genTempPassword();
  Object.assign(u!, { password: null, tempPassword: temp, tempPasswordExpiresAt: Date.now() + 72 * 3600_000, status: "PENDING" });
  const revoked = revokeAllSessions(u!.id);
  audit(c, "RESET_PASSWORD", "user", u!.id, { empCode: e!.empCode });
  return { accountStatus: "PENDING", revokedSessions: revoked, tempPassword: temp, tempPasswordExpiresAt: isoVN(u!.tempPasswordExpiresAt!) };
});

