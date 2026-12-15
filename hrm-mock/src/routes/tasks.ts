// Luồng 4: Hiệu suất & Task — API-17, 18, 19, 20, 34, 35
import { db, type Task } from "../db.ts";
import { audit, need, route, type Ctx } from "../http.ts";
import {
  canAssign, canEditTask, canSeeProject, canSeeTasksOf, canSetTaskStatus, deptById, empById, isPm, pathOf,
  projectClosed,
} from "../rules.ts";
import { fail, isDate, isoVN, vnToday } from "../util.ts";

const under = (path: string, root: string) => path === root || path.startsWith(root + ".");
const isOverdue = (t: Task) => t.status !== "DONE" && t.dueDate < vnToday();
const live = () => db.tasks.filter((t) => !t.deletedAt);
const proj = (id: string) => db.projects.find((p) => p.id === id)!;

function taskView(c: Ctx, t: Task) {
  const p = proj(t.projectId);
  return {
    id: t.id, title: t.title, description: t.description, priority: t.priority, status: t.status,
    displayStatus: isOverdue(t) ? "OVERDUE" : t.status, dueDate: t.dueDate, projectId: p.id, projectCode: p.code,
    projectName: p.name, projectStatus: p.status, assigneeId: t.assigneeId, assigneeName: empById(t.assigneeId)?.fullName ?? "",
    completedAt: t.completedAt, canEdit: !projectClosed(p) && canEditTask(c.actor, t, p),
    canSetStatus: !projectClosed(p) && canSetTaskStatus(c.actor, t, p),
  };
}
const inMonth = (t: Task, month: string | null) => !month || t.dueDate.startsWith(month);
function completion(empId: string, projectId: string) {
  const mine = live().filter((t) => t.assigneeId === empId);
  const ps = live().filter((t) => t.projectId === projectId);
  const pct = (xs: Task[]) => (xs.length ? Math.round((xs.filter((t) => t.status === "DONE").length / xs.length) * 100) : 0);
  return { updatedEmployeeCompletionPct: pct(mine), updatedProjectProgressPct: pct(ps) };
}
const getTask = (c: Ctx) => {
  const t = live().find((x) => x.id === c.params.id);
  if (!t || !canSeeProject(c.actor, proj(t.projectId)) && !canSeeTasksOf(c.actor, empById(t.assigneeId)!))
    fail(404, "NOT_FOUND", "Task không tồn tại hoặc đã xóa.");
  return t!;
};

// API-17 — KPI & xếp hạng khối lượng (03A cột trái). EMPLOYEE chỉ thấy bản thân.
// total = done + inProgress + overdue (inProgress KHÔNG gồm task quá hạn, khớp counts của API-18).
route("GET", "/performance/summary", "full", (c) => {
  const a = c.actor, q = c.query;
  const month = q.get("month") || vnToday().slice(0, 7);
  const d = q.get("deptId") ? deptById(q.get("deptId")!) : undefined;
  const projectId = q.get("projectId") && q.get("projectId") !== "ALL" ? q.get("projectId") : null;
  const tasks = live().filter((t) => {
    const e = empById(t.assigneeId);
    return !!e && inMonth(t, month) && canSeeTasksOf(a, e) && (!d || under(pathOf(e), d.path)) && (!projectId || t.projectId === projectId);
  });
  const by = new Map<string, Task[]>();
  for (const t of tasks) by.set(t.assigneeId, [...(by.get(t.assigneeId) ?? []), t]);
  const sort = q.get("sort") || "total_desc";
  const rankings = [...by].map(([id, ts]) => {
    const e = empById(id)!, done = ts.filter((t) => t.status === "DONE").length;
    return { employeeId: id, fullName: e.fullName, jobTitle: e.jobTitle, total: ts.length, done,
             inProgress: ts.length - done - ts.filter(isOverdue).length, overdue: ts.filter(isOverdue).length, completionPct: Math.round((done / ts.length) * 100) };
  }).sort((x, y) => sort === "overdue_desc" ? y.overdue - x.overdue : sort === "pct_asc" ? x.completionPct - y.completionPct : y.total - x.total);
  const done = tasks.filter((t) => t.status === "DONE").length;
  return { month, kpi: { total: tasks.length, done, inProgress: tasks.length - done - tasks.filter(isOverdue).length, overdue: tasks.filter(isOverdue).length }, rankings };
});

// API-18 — Danh sách Task của 1 nhân sự hoặc 1 dự án (03A cột phải)
route("GET", "/tasks", "full", (c) => {
  const a = c.actor, q = c.query;
  const assigneeId = q.get("assigneeId"), projectId = q.get("projectId");
  if (!assigneeId && !projectId) fail(400, "VALIDATION", "Cần assigneeId hoặc projectId.");
  if (assigneeId) { const e = empById(assigneeId); if (!e || !canSeeTasksOf(a, e)) fail(403, "FORBIDDEN_SCOPE", "Không xem được Task của nhân sự này."); }
  if (projectId && !assigneeId) {
    const p = db.projects.find((x) => x.id === projectId);
    if (!p || !(isPm(a, p) || (a.role !== "EMPLOYEE" && canSeeProject(a, p)))) fail(403, "FORBIDDEN_SCOPE", "Không xem được Task của dự án này.");
  }
  const month = q.get("month");
  const base = live().filter((t) => (!assigneeId || t.assigneeId === assigneeId) && (!projectId || t.projectId === projectId) && inMonth(t, month));
  const status = (q.get("status") || "ALL").toUpperCase();
  const pick = base.filter((t) => status === "ALL" || (status === "OVERDUE" ? isOverdue(t) : status === "IN_PROGRESS" ? t.status === "IN_PROGRESS" && !isOverdue(t) : t.status === status));
  pick.sort((x, y) => (x.status === "DONE" ? 1 : 0) - (y.status === "DONE" ? 1 : 0) || x.dueDate.localeCompare(y.dueDate));
  return {
    counts: { all: base.length, inProgress: base.filter((t) => t.status === "IN_PROGRESS" && !isOverdue(t)).length,
              overdue: base.filter(isOverdue).length, done: base.filter((t) => t.status === "DONE").length },
    items: pick.map((t) => taskView(c, t)),
  };
});

// API-19 — Giao Task (03B)
route("POST", "/tasks", "full", (c) => {
  const a = c.actor, b = c.body;
  const p = db.projects.find((x) => x.id === need(b, "projectId"));
  if (!p || !canSeeProject(a, p)) fail(404, "NOT_FOUND", "Không tìm thấy dự án.");
  if (projectClosed(p!)) fail(409, "PROJECT_CLOSED", "Dự án đã đóng, không giao thêm Task.");
  const assigneeId = need(b, "assigneeId"), title = need(b, "title"), dueDate = need(b, "dueDate");
  if (!db.members.some((m) => m.projectId === p!.id && m.employeeId === assigneeId)) fail(409, "NOT_MEMBER", "Người nhận chưa là thành viên dự án.");
  if (!canAssign(a, p!, assigneeId)) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền giao việc cho nhân sự này.");
  if (!isDate(dueDate) || dueDate < vnToday()) fail(400, "VALIDATION", "Hạn hoàn thành phải từ hôm nay trở đi.");
  const t: Task = { id: crypto.randomUUID(), projectId: p!.id, assigneeId, createdBy: a.emp.id, title, description: b.description || "",
    priority: ["LOW", "MEDIUM", "HIGH"].includes(b.priority) ? b.priority : "MEDIUM", status: "IN_PROGRESS", dueDate,
    completedAt: null, completedBy: null, createdAt: isoVN(), deletedAt: null };
  db.tasks.push(t);
  c.status = 201;
  return { task: { id: t.id, status: t.status } };
});

// API-20 — Nút "Hoàn thành" / Down-Tab trạng thái
route("PATCH", "/tasks/:id/status", "full", (c) => {
  const a = c.actor, t = getTask(c), p = proj(t.projectId);
  const status = need(c.body, "status");
  if (!["IN_PROGRESS", "DONE"].includes(status)) fail(400, "VALIDATION", "Trạng thái không hợp lệ.");
  if (projectClosed(p)) fail(409, "PROJECT_CLOSED", "Dự án đã đóng.");
  if (!canSetTaskStatus(a, t, p)) fail(403, "FORBIDDEN_SCOPE", "Không được đổi trạng thái Task ngoài phạm vi.");
  if (t.status !== status) {
    t.status = status as Task["status"];
    t.completedAt = status === "DONE" ? isoVN() : null;
    t.completedBy = status === "DONE" ? a.emp.id : null;
    if (t.assigneeId !== a.emp.id) audit(c, "TASK_STATUS", "task", t.id, { status });
  }
  return { taskId: t.id, status: t.status, completedAt: t.completedAt, completedBy: t.completedBy, ...completion(t.assigneeId, p.id) };
});

// API-34 — Sửa Task
route("PATCH", "/tasks/:id", "full", (c) => {
  const a = c.actor, b = c.body, t = getTask(c), p = proj(t.projectId);
  if (projectClosed(p)) fail(409, "PROJECT_CLOSED", "Dự án đã đóng.");
  if (!canEditTask(a, t, p)) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền sửa Task này.");
  const targetAssignee = b.assigneeId ?? t.assigneeId;
  if (!db.members.some((m) => m.projectId === p.id && m.employeeId === targetAssignee))
    fail(409, "NOT_MEMBER", "Người nhận chưa là thành viên dự án.");
  if (!canAssign(a, p, targetAssignee))
    fail(403, "FORBIDDEN_SCOPE", "Không giao được cho nhân sự này.");
  if (b.dueDate !== undefined && (!isDate(b.dueDate) || b.dueDate < vnToday())) fail(400, "VALIDATION", "Hạn hoàn thành phải từ hôm nay trở đi.");
  const before = { dueDate: t.dueDate, assigneeId: t.assigneeId };
  Object.assign(t, { title: b.title ?? t.title, description: b.description ?? t.description, priority: b.priority ?? t.priority,
                     dueDate: b.dueDate ?? t.dueDate, assigneeId: b.assigneeId ?? t.assigneeId });
  if (before.dueDate !== t.dueDate || before.assigneeId !== t.assigneeId) audit(c, "UPDATE_TASK", "task", t.id, { before });
  return { task: { id: t.id, dueDate: t.dueDate, assigneeId: t.assigneeId } };
});

// API-35 — Xóa mềm Task giao nhầm
route("DELETE", "/tasks/:id", "full", (c) => {
  const a = c.actor, t = getTask(c), p = proj(t.projectId);
  if (projectClosed(p)) fail(409, "PROJECT_CLOSED", "Dự án đã đóng.");
  if (!canEditTask(a, t, p)) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền xóa Task này.");
  if (t.status === "DONE") fail(409, "TASK_DONE", "Không xóa Task đã hoàn thành.");
  t.deletedAt = isoVN();
  audit(c, "DELETE_TASK", "task", t.id, { title: t.title });
  return { message: "Đã xóa Task" };
});

