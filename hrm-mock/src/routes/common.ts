// Dùng chung — API-06 (cây phòng ban), API-37 (tìm kiếm Topbar)
import { db } from "../db.ts";
import { route } from "../http.ts";
import { canSeeDept, canSeeEmployee, canSeeProject, canSeeReportsOf, canViewOsa, deptById, empById } from "../rules.ts";
import { fail, fold } from "../util.ts";

// API-06 — Dropdown "Phòng ban"
route("GET", "/departments", "full", (c) => {
  const a = c.actor;
  const withCounts = c.query.get("includeCounts") === "true";
  return {
    items: db.depts.filter((d) => canSeeDept(a, d)).map((d) => {
      const head = d.headEmployeeId ? empById(d.headEmployeeId) : null;
      const count = withCounts
        ? db.employees.filter((e) => !e.deletedAt && e.status !== "INACTIVE" && canSeeEmployee(a, e) &&
            (deptById(e.deptId)!.path === d.path || deptById(e.deptId)!.path.startsWith(d.path + "."))).length
        : undefined;
      return { id: d.id, code: d.path, name: d.name, parentId: d.parentId, headEmployeeId: d.headEmployeeId,
               headName: head?.fullName ?? null, totalEmployees: count };
    }),
  };
});

// API-37 — Tìm nhanh nhân sự / dự án / báo cáo
route("GET", "/search", "full", (c) => {
  const a = c.actor;
  const q = fold(c.query.get("q") || "");
  if (q.trim().length < 2) fail(400, "VALIDATION", "Nhập ít nhất 2 ký tự.");
  const limit = Math.min(10, Number(c.query.get("limit")) || 5);
  const employees = canViewOsa(a)
    ? db.employees
        .filter((e) => !e.deletedAt && canSeeEmployee(a, e) && fold(e.fullName + " " + e.empCode).includes(q))
        .slice(0, limit).map((e) => ({ id: e.id, fullName: e.fullName, empCode: e.empCode, deptName: deptById(e.deptId)!.name }))
    : [];
  const projects = db.projects.filter((p) => canSeeProject(a, p) && fold(p.name + " " + p.code).includes(q))
    .slice(0, limit).map((p) => ({ id: p.id, code: p.code, name: p.name }));
  const reports = db.reports
    .filter((r) => { const e = empById(r.employeeId); return !!e && canSeeReportsOf(a, e) && fold(r.shortSummary + " " + e.fullName).includes(q); })
    .sort((x, y) => y.reportDate.localeCompare(x.reportDate)).slice(0, limit)
    .map((r) => ({ id: r.id, date: r.reportDate, employeeName: empById(r.employeeId)!.fullName, shortSummary: r.shortSummary }));
  return { employees, projects, reports };
});
