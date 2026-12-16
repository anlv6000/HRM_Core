// Luồng 3: Quản lý Dự án — API-12, 13, 14, 15, 16, 33
import { db, type Project } from "../db.ts";
import { audit, need, route, type Ctx } from "../http.ts";
import {
  canAdminProject, canSeeDept, canSeeEmployee, canSeeProject, deptById, empById, isPm, pathOf, permissionsOf, projectClosed, resolveScopedDept,
} from "../rules.ts";
import { fail, isDate, isoVN, vnToday } from "../util.ts";

const under = (path: string, root: string) => path === root || path.startsWith(root + ".");
const liveTasks = (p: Project) => db.tasks.filter((t) => t.projectId === p.id && !t.deletedAt);
const isOverdue = (t: { status: string; dueDate: string }) => t.status !== "DONE" && t.dueDate < vnToday();

/** Hình dạng 1 dự án trả cho FE. AT_RISK là trạng thái TÍNH, không lưu. */
export function projectView(c: Ctx, p: Project) {
  const ts = liveTasks(p);
  const done = ts.filter((t) => t.status === "DONE").length;
  const overdue = ts.filter(isOverdue).length;
  return {
    id: p.id, code: p.code, name: p.name, deptId: p.deptId, deptName: deptById(p.deptId)!.name,
    pmId: p.pmId, pmName: empById(p.pmId)?.fullName ?? null, startDate: p.startDate, endDate: p.endDate,
    status: p.status, displayStatus: p.status === "ACTIVE" && overdue > 0 ? "AT_RISK" : p.status,
    description: p.description, memberCount: db.members.filter((m) => m.projectId === p.id).length,
    totalTasks: ts.length, doneTasks: done, overdueTasks: overdue,
    progressPct: ts.length ? Math.round((done / ts.length) * 100) : 0,
    isPm: isPm(c.actor, p), canAdmin: canAdminProject(c.actor, p),
  };
}
const getProject = (c: Ctx) => {
  const p = db.projects.find((x) => x.id === c.params.id);
  if (!p || !canSeeProject(c.actor, p)) fail(404, "NOT_FOUND", "Không tìm thấy dự án.");
  return p!;
};

// API-12 — Danh sách dự án (05A)
route("GET", "/projects", "full", (c) => {
  const q = c.query;
  const d = resolveScopedDept(c.actor, q.get("deptId"));
  const status = (q.get("status") || "ALL").toUpperCase();
  let items = db.projects.filter((p) => canSeeProject(c.actor, p) && (!d || under(deptById(p.deptId)!.path, d.path)))
    .map((p) => projectView(c, p))
    .filter((p) => status === "ALL" || p.status === status || p.displayStatus === status);
  const sort = q.get("sort") || "progress_desc";
  items = items.sort((x, y) =>
    sort === "progress_asc" ? x.progressPct - y.progressPct : sort === "end_asc" ? x.endDate.localeCompare(y.endDate) : y.progressPct - x.progressPct);
  return { items };
});

function nextProjectCode(): string {
  let max = 0;
  for (const p of db.projects) {
    const m = /^PRJ-(\d+)$/i.exec(p.code);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `PRJ-${String(max + 1).padStart(2, "0")}`;
}

// Xem trước mã dự án tự tăng tiếp theo cho modal 05C
route("GET", "/projects/next-code", "full", (c) => {
  if (!permissionsOf(c.actor.role).includes("project.create")) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền tạo dự án.");
  return { code: nextProjectCode() };
});

// API-13 — Tạo dự án (05C)
route("POST", "/projects", "full", (c) => {
  const a = c.actor, b = c.body;
  if (!permissionsOf(a.role).includes("project.create")) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền tạo dự án.");
  const deptId = need(b, "deptId"), name = need(b, "name"), pmId = need(b, "pmId");
  const startDate = need(b, "startDate"), endDate = need(b, "endDate");
  const d = deptById(deptId);
  if (!d || !canSeeDept(a, d)) fail(403, "FORBIDDEN_SCOPE", "Không có quyền tạo dự án ở phòng ban này.");
  if (a.role === "MANAGER" && !under(d!.path, a.user.scopeDeptPath!)) fail(403, "FORBIDDEN_SCOPE", "Phòng ban nằm ngoài nhánh bạn quản lý.");
  const pm = empById(pmId);
  if (!pm || !canSeeEmployee(a, pm) || pm.status === "INACTIVE") fail(400, "VALIDATION", "PM không hợp lệ hoặc ngoài phạm vi.");
  if (!isDate(startDate) || !isDate(endDate) || endDate < startDate) fail(400, "VALIDATION", "Ngày kết thúc phải sau ngày bắt đầu.");
  const code = nextProjectCode();
  const p: Project = { id: crypto.randomUUID(), code, name, deptId, pmId, startDate, endDate, status: "ACTIVE",
                       description: b.description || "", createdAt: isoVN() };
  db.projects.push(p);
  db.members.push({ projectId: p.id, employeeId: pmId, projectRole: "LEAD", joinedAt: isoVN() });
  audit(c, "CREATE_PROJECT", "project", p.id, { code });
  c.status = 201;
  return { project: { id: p.id, code: p.code, status: p.status } };
});

// API-14 — Chi tiết dự án & thành viên (05B)
route("GET", "/projects/:id", "full", (c) => {
  const p = getProject(c);
  const ts = liveTasks(p);
  const members = db.members.filter((m) => m.projectId === p.id).map((m) => {
    const e = empById(m.employeeId)!;
    const mine = ts.filter((t) => t.assigneeId === e.id);
    return { employeeId: e.id, fullName: e.fullName, jobTitle: e.jobTitle, projectRole: m.projectRole,
             doneTasks: mine.filter((t) => t.status === "DONE").length, totalTasks: mine.length };
  });
  const tasks = ts.filter((t) => t.status !== "DONE").sort((x, y) => x.dueDate.localeCompare(y.dueDate))
    .concat(ts.filter((t) => t.status === "DONE").sort((x, y) => y.dueDate.localeCompare(x.dueDate)))
    .slice(0, 10).map((t) => ({ id: t.id, title: t.title, dueDate: t.dueDate, assigneeName: empById(t.assigneeId)?.fullName ?? "",
                               status: isOverdue(t) ? "OVERDUE" : t.status }));
  return { project: projectView(c, p), members, tasks };
});

// API-15 — Sửa dự án (PM chỉ sửa tên/ngày/mô tả; đổi PM & trạng thái chỉ quản lý)
route("PATCH", "/projects/:id", "full", (c) => {
  const a = c.actor, b = c.body, p = getProject(c);
  const admin = canAdminProject(a, p), pm = isPm(a, p);
  if (!admin && !pm) fail(403, "FORBIDDEN_SCOPE", "Chỉ PM hoặc quản lý cấp trên được sửa dự án.");
  if (!admin && (b.pmId !== undefined || b.status !== undefined)) fail(403, "FORBIDDEN_SCOPE", "PM không được đổi PM hoặc trạng thái dự án.");
  if (b.status === "AT_RISK") fail(400, "VALIDATION", "AT_RISK được tính tự động, không đặt tay.");
  if (b.status && !["ACTIVE", "COMPLETED", "ARCHIVED"].includes(b.status)) fail(400, "VALIDATION", "Trạng thái không hợp lệ.");
  const startDate = b.startDate ?? p.startDate, endDate = b.endDate ?? p.endDate;
  if (!isDate(startDate) || !isDate(endDate) || endDate < startDate) fail(400, "VALIDATION", "Ngày kết thúc phải sau ngày bắt đầu.");
  if (b.pmId && b.pmId !== p.pmId) {
    const npm = empById(b.pmId);
    if (!npm || !canSeeEmployee(a, npm)) fail(400, "VALIDATION", "PM mới không hợp lệ.");
    for (const m of db.members) if (m.projectId === p.id && m.projectRole === "LEAD") m.projectRole = "MEMBER";
    const m = db.members.find((x) => x.projectId === p.id && x.employeeId === b.pmId);
    if (m) m.projectRole = "LEAD"; else db.members.push({ projectId: p.id, employeeId: b.pmId, projectRole: "LEAD", joinedAt: isoVN() });
    p.pmId = b.pmId;
  }
  Object.assign(p, { name: b.name ?? p.name, description: b.description ?? p.description, startDate, endDate, status: b.status ?? p.status });
  audit(c, "UPDATE_PROJECT", "project", p.id, { changes: b });
  return { message: "Cập nhật dự án thành công" };
});

// API-16 — Thêm thành viên (05B)
route("POST", "/projects/:id/members", "full", (c) => {
  const a = c.actor, p = getProject(c);
  if (!canAdminProject(a, p) && !isPm(a, p)) fail(403, "FORBIDDEN_SCOPE", "Chỉ PM hoặc quản lý được thêm thành viên.");
  if (projectClosed(p)) fail(409, "PROJECT_CLOSED", "Dự án đã đóng.");
  const e = empById(need(c.body, "employeeId"));
  if (!e || !canSeeEmployee(a, e) || e.status === "INACTIVE") fail(400, "VALIDATION", "Nhân sự không hợp lệ hoặc ngoài phạm vi.");
  const allowed =
    a.role === "DEV" ||
    a.role === "HR_ADMIN" ||
    (a.role === "MANAGER" && under(pathOf(e!), a.user.scopeDeptPath!)) ||
    (isPm(a, p) && under(pathOf(e!), deptById(p.deptId)!.path));
  if (!allowed) fail(403, "FORBIDDEN_SCOPE", "Nhân sự không thuộc phạm vi quản lý của bạn.");
  if (db.members.some((m) => m.projectId === p.id && m.employeeId === e!.id)) fail(409, "DUPLICATE", "Nhân sự đã có trong dự án.");
  db.members.push({ projectId: p.id, employeeId: e!.id, projectRole: c.body.projectRole === "LEAD" ? "MEMBER" : "MEMBER", joinedAt: isoVN() });
  c.status = 201;
  return { message: "Đã thêm thành viên vào dự án" };
});

// API-33 — Gỡ thành viên (05B)
route("DELETE", "/projects/:id/members/:employeeId", "full", (c) => {
  const a = c.actor, p = getProject(c);
  if (!canAdminProject(a, p) && !isPm(a, p)) fail(403, "FORBIDDEN_SCOPE", "Chỉ PM hoặc quản lý được gỡ thành viên.");
  if (c.params.employeeId === p.pmId) fail(409, "CONFLICT_STALE", "Không thể gỡ PM. Đổi PM trước.");
  const i = db.members.findIndex((m) => m.projectId === p.id && m.employeeId === c.params.employeeId);
  if (i < 0) fail(404, "NOT_FOUND", "Nhân sự không có trong dự án.");
  db.members.splice(i, 1);
  const open = liveTasks(p).filter((t) => t.assigneeId === c.params.employeeId && t.status !== "DONE").length;
  audit(c, "REMOVE_PROJECT_MEMBER", "project", p.id, { employeeId: c.params.employeeId });
  return { message: "Đã gỡ thành viên", openTasksToReassign: open };
});
