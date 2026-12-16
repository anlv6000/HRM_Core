// Luồng 5: Báo cáo công việc ngày — API-21, 22, 36
import { db, type Employee } from "../db.ts";
import { need, route } from "../http.ts";
import { canSeeReportsOf, deptById, empById, isSubordinateOf, pathOf } from "../rules.ts";
import { fail, isDate, isoVN, vnToday } from "../util.ts";

const under = (path: string, root: string) => path === root || path.startsWith(root + ".");
const required = (e: Employee) => e.status === "ACTIVE" || e.status === "ONBOARDING";

// API-21 — KPI + luồng báo cáo theo ngày (06A). DEV/HR: toàn bộ; MANAGER: nhánh + tuyến dưới; Quản lý trực tiếp: bản thân + tuyến dưới; NV thường: chỉ bản thân.
route("GET", "/daily-reports", "full", (c) => {
  const a = c.actor, q = c.query;
  const date = q.get("date") || vnToday();
  if (!isDate(date)) fail(400, "VALIDATION", "Ngày không hợp lệ.");
  const d = q.get("deptId") ? deptById(q.get("deptId")!) : undefined;
  const scope = (q.get("scope") || "ALL").toUpperCase();
  const employeeId = q.get("employeeId") || "";

  const inScope = db.employees.filter((e) => !e.deletedAt && e.status !== "INACTIVE" && canSeeReportsOf(a, e) && (!d || under(pathOf(e), d.path)));
  // Danh sách nhân sự dưới quyền (trực tiếp hoặc gián tiếp); với DEV/HR không có cấp dưới trực tiếp thì lấy toàn bộ nhân sự trong phạm vi trừ bản thân.
  const subs = inScope.filter((e) => isSubordinateOf(a.emp.id, e));
  const managedPool = subs.length > 0 ? subs : (a.role === "DEV" || a.role === "HR_ADMIN" || a.role === "MANAGER" ? inScope.filter((e) => e.id !== a.emp.id) : []);
  const basePeople = scope === "SUBORDINATES" ? managedPool : inScope;
  const people = employeeId ? basePeople.filter((e) => e.id === employeeId) : basePeople;

  const reqd = people.filter(required);
  const reports = db.reports.filter((r) => r.reportDate === date && people.some((e) => e.id === r.employeeId));
  const status = (q.get("status") || "ALL").toUpperCase();
  const missing = reqd.filter((e) => !reports.some((r) => r.employeeId === e.id));
  const items = reports.filter((r) => status === "ALL" || status === "SUBMITTED" || (status === "BLOCKER" && !!r.blocker))
    .sort((x, y) => y.updatedAt.localeCompare(x.updatedAt))
    .map((r) => {
      const e = empById(r.employeeId)!;
      return { id: r.id, employeeId: e.id, employeeName: e.fullName, jobTitle: e.jobTitle, deptName: deptById(e.deptId)!.name,
               submittedAt: r.updatedAt, shortSummary: r.shortSummary, completedWork: r.completedWork, nextPlan: r.nextPlan,
               blocker: r.blocker || null, hasBlocker: !!r.blocker };
    });
  return {
    date,
    kpi: { submittedCount: reqd.length - missing.length, totalActive: reqd.length, missingCount: missing.length,
           blockerCount: reports.filter((r) => r.blocker).length },
    missingEmployees: missing.map((e) => ({ id: e.id, fullName: e.fullName, jobTitle: e.jobTitle })),
    managedEmployees: managedPool
      .slice().sort((x, y) => x.fullName.localeCompare(y.fullName, "vi"))
      .map((e) => ({ id: e.id, fullName: e.fullName, jobTitle: e.jobTitle, deptName: deptById(e.deptId)!.name })),
    items: status === "MISSING" ? [] : items,
  };
});

// API-36 — Báo cáo của tôi theo ngày (điền sẵn 06B). Chỉ hôm nay mới sửa được.
route("GET", "/daily-reports/me", "full", (c) => {
  const date = c.query.get("date") || vnToday();
  if (!isDate(date)) fail(400, "VALIDATION", "Ngày không hợp lệ.");
  const r = db.reports.find((x) => x.employeeId === c.actor.emp.id && x.reportDate === date);
  return {
    report: r ? { id: r.id, reportDate: r.reportDate, shortSummary: r.shortSummary, completedWork: r.completedWork,
                  nextPlan: r.nextPlan, blocker: r.blocker, submittedAt: r.updatedAt } : null,
    editable: date === vnToday(),
  };
});

// API-22 — Nộp / sửa báo cáo trong ngày (06B)
route("POST", "/daily-reports", "full", (c) => {
  const a = c.actor, b = c.body;
  const date = need(b, "reportDate");
  if (date !== vnToday()) fail(409, "REPORT_EDIT_WINDOW_CLOSED", "Chỉ nộp hoặc sửa báo cáo của ngày hôm nay.");
  if (!required(a.emp)) fail(403, "FORBIDDEN_SCOPE", "Trạng thái nhân sự hiện tại không cần nộp báo cáo.");
  const shortSummary = need(b, "shortSummary"), completedWork = need(b, "completedWork");
  if (shortSummary.length > 120) fail(400, "VALIDATION", "Message tóm tắt tối đa 120 ký tự.");
  const now = isoVN();
  let r = db.reports.find((x) => x.employeeId === a.emp.id && x.reportDate === date);
  const created = !r;
  if (!r) { r = { id: crypto.randomUUID(), employeeId: a.emp.id, reportDate: date, shortSummary, completedWork, nextPlan: "", blocker: "", createdAt: now, updatedAt: now }; db.reports.push(r); }
  Object.assign(r, { shortSummary, completedWork, nextPlan: b.nextPlan || "", blocker: b.blocker || "", updatedAt: now });
  a.emp.shortMsg = shortSummary; a.emp.shortMsgUpdatedAt = now;    // đồng bộ lên Tháp OSA
  c.status = created ? 201 : 200;
  return { reportId: r.id, syncedToOsaPyramid: true };
});
