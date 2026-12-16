// Luật phân quyền & nghiệp vụ — bám sheet Phan_Quyen_RBAC_DEV999 và các cột "Quyền truy cập" của Excel v1.4.
// Người làm backend: đây là bản tham chiếu dễ đọc, nhưng Excel mới là chuẩn.
import { db, ROLE_RANK, type Dept, type Employee, type Project, type Role, type Task, type User } from "./db.ts";
import { fail } from "./util.ts";

export interface Actor { user: User; emp: Employee; role: Role; rank: number; dept: Dept }

export const deptById = (id: string) => db.depts.find((d) => d.id === id);
export const empById = (id: string) => db.employees.find((e) => e.id === id && !e.deletedAt);
export const userOfEmp = (empId: string) => db.users.find((u) => u.employeeId === empId);
export const pathOf = (e: Employee) => deptById(e.deptId)!.path;
const under = (path: string, root: string) => path === root || path.startsWith(root + ".");

/** Rank của một nhân sự = rank theo role tài khoản; chưa có tài khoản coi như EMPLOYEE (10). */
export const rankOf = (e: Employee) => { const u = userOfEmp(e.id); return u ? ROLE_RANK[u.role] : 10; };
export const roleOf = (e: Employee): Role | null => userOfEmp(e.id)?.role ?? null;

/** Kiểm tra nhân sự `e` có nằm dưới tuyến quản lý (trực tiếp hoặc gián tiếp) của `managerEmpId` hay không (chống vòng lặp bằng visited). */
export function isSubordinateOf(managerEmpId: string, e: Employee): boolean {
  const visited = new Set<string>([e.id]);
  let cur = e.managerId;
  while (cur && !visited.has(cur) && visited.size < 20) {
    if (cur === managerEmpId) return true;
    visited.add(cur);
    cur = empById(cur)?.managerId ?? null;
  }
  return false;
}

/** Có nhân sự dưới quyền trực tiếp (quản lý trực tiếp / Team Lead) hay không. */
export function hasDirectReports(empId: string): boolean {
  return db.employees.some((e) => !e.deletedAt && e.status !== "INACTIVE" && e.managerId === empId);
}

/** Được xem trang Nhân sự & Tháp OSA (02A/02B): mọi vai trò quản trị/quản lý, hoặc EMPLOYEE tầng 1–2 (trừ tầng 3). */
export const canViewOsa = (a: Actor) => a.role !== "EMPLOYEE" || a.emp.osaTier < 3;

/** Quyền bật/tắt menu & nút ở FE (trả trong GET /me). Server vẫn kiểm tra lại từng API. */
export function permissionsOf(role: Role, osaTier = 3, empId?: string): string[] {
  const view = role !== "EMPLOYEE" || osaTier < 3 ? ["employee.view"] : [];
  const reportTeam = role !== "EMPLOYEE" || (!!empId && hasDirectReports(empId)) ? ["report.viewTeam"] : [];
  const all = ["employee.create", "employee.edit", "project.create", "task.assign", "performance.viewTeam"];
  const admin = ["employee.resetPassword", "employee.viewInactive", "account.manage", "audit.read"];
  if (role === "DEV" || role === "HR_ADMIN") return [...view, ...reportTeam, ...all, ...admin];
  if (role === "MANAGER") return [...view, ...reportTeam, ...all];
  return [...view, ...reportTeam];
}

/** Phòng ban được xem: DEV/HR toàn bộ; MANAGER nhánh scope; EMPLOYEE phòng mình. */
export function canSeeDept(a: Actor, d: Dept): boolean {
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  if (a.role === "MANAGER") return under(d.path, a.user.scopeDeptPath!);
  return d.id === a.emp.deptId;
}

/** Kiểm tra deptId từ query: không tồn tại → 404, ngoài phạm vi → 403 FORBIDDEN_SCOPE. */
export function resolveScopedDept(a: Actor, deptId: string | null | undefined): Dept | undefined {
  if (!deptId || deptId === "ALL") return undefined;
  const d = deptById(deptId);
  if (!d) fail(404, "NOT_FOUND", "Không tìm thấy phòng ban.");
  if (!canSeeDept(a, d!)) fail(403, "FORBIDDEN_SCOPE", "Bạn không có quyền truy cập dữ liệu phòng ban này.");
  return d!;
}

/** Nhân sự nằm trong phạm vi xem của actor (EMPLOYEE không thấy người INACTIVE). */
export function canSeeEmployee(a: Actor, e: Employee): boolean {
  if (e.id === a.emp.id) return true;
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  if (a.role === "MANAGER") return under(pathOf(e), a.user.scopeDeptPath!);
  return e.deptId === a.emp.deptId && e.status !== "INACTIVE";
}

/** Được sửa / đổi trạng thái nhân sự khác: không tự sửa; DEV mọi người; HR trừ DEV; MANAGER cấp dưới trong nhánh. */
export function canManageEmployee(a: Actor, e: Employee): boolean {
  if (e.id === a.emp.id) return false;
  if (a.role === "DEV") return true;
  if (a.role === "HR_ADMIN") return roleOf(e) !== "DEV";
  if (a.role === "MANAGER") return under(pathOf(e), a.user.scopeDeptPath!) && rankOf(e) < a.rank;
  return false;
}

/** Tầng OSA của chính actor trong cây (dùng cho luật "MANAGER không đặt tầng ≤ tầng mình"). */
export const tierOf = (e: Employee) => e.osaTier;

// ---------- Dự án ----------
export const isPm = (a: Actor, p: Project) => p.pmId === a.emp.id;
export const isMember = (p: Project, empId: string) =>
  db.members.some((m) => m.projectId === p.id && m.employeeId === empId);

export function canSeeProject(a: Actor, p: Project): boolean {
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  const d = deptById(p.deptId)!;
  if (a.role === "MANAGER" && under(d.path, a.user.scopeDeptPath!)) return true;
  return isPm(a, p) || isMember(p, a.emp.id);
}
/** Quản trị dự án (đổi PM, đổi trạng thái, tạo dự án): DEV, HR, MANAGER trong nhánh. */
export function canAdminProject(a: Actor, p: Project): boolean {
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  return a.role === "MANAGER" && under(deptById(p.deptId)!.path, a.user.scopeDeptPath!);
}
export const projectClosed = (p: Project) => p.status !== "ACTIVE";

// ---------- Task ----------
/** Được giao / sửa Task cho assignee trong dự án p (API-19, 34). */
export function canAssign(a: Actor, p: Project, assigneeId: string): boolean {
  if (!isMember(p, assigneeId)) return false;
  if (isPm(a, p)) return true;                                   // PM: chỉ cần người nhận là thành viên
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  const e = empById(assigneeId);
  return a.role === "MANAGER" && !!e && under(pathOf(e), a.user.scopeDeptPath!);
}
/** Được sửa / xóa Task đã có (không ràng buộc isMember vào người nhận cũ để còn giao lại sau API-33). */
export function canEditTask(a: Actor, t: Task, p: Project): boolean {
  if (a.role === "DEV" || a.role === "HR_ADMIN" || isPm(a, p)) return true;
  if (canAdminProject(a, p)) return true;
  const e = empById(t.assigneeId);
  return a.role === "MANAGER" && !!e && under(pathOf(e), a.user.scopeDeptPath!);
}
/** Được đổi trạng thái Task (API-20). */
export function canSetTaskStatus(a: Actor, t: Task, p: Project): boolean {
  if (a.role === "DEV" || a.role === "HR_ADMIN" || isPm(a, p)) return true;
  if (t.assigneeId === a.emp.id) return true;
  const e = empById(t.assigneeId);
  return a.role === "MANAGER" && !!e && under(pathOf(e), a.user.scopeDeptPath!) && rankOf(e) < a.rank;
}

/** Nhân sự trong phạm vi xem Task/hiệu suất: EMPLOYEE chỉ bản thân (đã chốt). */
export function canSeeTasksOf(a: Actor, e: Employee): boolean {
  if (a.role === "EMPLOYEE") return e.id === a.emp.id;
  return canSeeEmployee(a, e);
}

/** Nhân sự trong phạm vi xem Báo cáo ngày (API-21/08/37):
 * DEV/HR toàn bộ; MANAGER nhánh quản lý + tuyến dưới; quản lý trực tiếp xem bản thân + tuyến dưới; nhân viên thường chỉ bản thân. */
export function canSeeReportsOf(a: Actor, e: Employee): boolean {
  if (e.id === a.emp.id) return true;
  if (a.role === "DEV" || a.role === "HR_ADMIN") return true;
  if (a.role === "MANAGER") return under(pathOf(e), a.user.scopeDeptPath!) || isSubordinateOf(a.emp.id, e);
  return isSubordinateOf(a.emp.id, e);
}

// ---------- Tài khoản ----------
export function assertScopeMatchesRole(role: Role, scopeType: string, scopePath: string | null, emp: Employee) {
  const ok = { DEV: "ALL_SYSTEM", HR_ADMIN: "COMPANY", MANAGER: "SUBTREE", EMPLOYEE: "DEPARTMENT" }[role] === scopeType;
  if (!ok) fail(400, "SCOPE_MISMATCH", "Phạm vi dữ liệu không khớp với vai trò.");
  if (role === "MANAGER") {
    if (!scopePath || !db.depts.some((d) => d.path === scopePath)) fail(400, "SCOPE_REQUIRED", "MANAGER bắt buộc chọn nhánh phòng ban.");
    if (!under(pathOf(emp), scopePath!)) fail(400, "SCOPE_MISMATCH", "Nhánh quản lý phải chứa phòng ban của chính nhân sự.");
  }
}
export function scopePathFor(role: Role, scopePath: string | null, emp: Employee): string {
  if (role === "DEV" || role === "HR_ADMIN") return "cty";
  if (role === "MANAGER") return scopePath!;
  return pathOf(emp);
}
