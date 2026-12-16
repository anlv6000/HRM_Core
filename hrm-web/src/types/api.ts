// Kiểu dữ liệu API — viết tay theo "HRM_Core_API_Specification_v1.4.xlsx".
// Khi backend đổi hình dạng response: sửa ở ĐÂY trước, TypeScript sẽ chỉ ra mọi chỗ cần sửa theo.

export type Role = "DEV" | "HR_ADMIN" | "MANAGER" | "EMPLOYEE";
export type ScopeType = "ALL_SYSTEM" | "COMPANY" | "SUBTREE" | "DEPARTMENT";
export type EmpStatus = "ONBOARDING" | "ACTIVE" | "ON_LEAVE" | "INACTIVE";
export type AccStatus = "ACTIVE" | "PENDING" | "LOCKED";
export type ReportStatus = "SUBMITTED" | "MISSING" | "ON_LEAVE" | "INACTIVE";
export type ProjectStatus = "ACTIVE" | "COMPLETED" | "ARCHIVED";
export type ProjectDisplayStatus = ProjectStatus | "AT_RISK";
export type TaskStatus = "IN_PROGRESS" | "DONE";
export type TaskDisplayStatus = TaskStatus | "OVERDUE";
export type Priority = "LOW" | "MEDIUM" | "HIGH";

export interface PageMeta { page: number; limit: number; total: number; totalPages: number }

// ---------- Luồng 1: Xác thực ----------
export interface LoginResult {
  accessToken?: string;
  expiresIn: number;
  requirePasswordChange: boolean;
  activationToken?: string; // chỉ có khi tài khoản PENDING
}
export interface Me {
  userId: string; employeeId: string; fullName: string; email: string; jobTitle: string;
  deptId: string; deptName: string; role: Role; rank: number;
  scope: { type: ScopeType; deptPath: string | null };
  permissions: string[];
}

// ---------- Luồng 2: Nhân sự ----------
export interface Department {
  id: string; code: string; name: string; parentId: string | null;
  headEmployeeId: string | null; headName: string | null; totalEmployees: number;
}
export interface PersonCard {
  id: string; empCode: string; fullName: string; jobTitle: string; status: EmpStatus;
  reportStatus: ReportStatus; submittedAt: string | null; shortMsg: string | null;
}
export interface OsaPyramid {
  date: string;
  dept: { id: string; name: string; path: string; totalEmployees: number };
  kpi: { required: number; submitted: number; missing: number; onLeave: number };
  tier1Leader: (PersonCard & { subCount: number; dimmed: boolean }) | null;
  tier2Leads: (PersonCard & { teamId: string; teamName: string; memberCount: number; dimmed: boolean })[];
  tier3Summary: {
    teamId: string; team: string; total: number; submitted: number; missing: number; onLeave: number;
    preview: { id: string; fullName: string; reportStatus: ReportStatus }[];
  }[];
  tier3Employees: { items: (PersonCard & { teamId: string | null; teamName: string | null })[]; page: number; totalPages: number; total: number };
}
export interface EmployeeLite {
  id: string; empCode: string; fullName: string; jobTitle: string; deptId: string; deptName: string; osaTier: number; status: EmpStatus;
}
export interface EmployeeDetail {
  employee: {
    id: string; code: string; fullName: string; jobTitle: string; deptId: string; deptName: string; deptPath: string;
    osaTier: number; managerId: string | null; managerName: string | null; status: EmpStatus;
    shortMsg: string | null; version: number; phone: string | null;
  };
  chainOfCommand: string[];
  chainNames?: string[]; // trường đề xuất thêm — có thể không có
  dailyReport: {
    date: string; status: ReportStatus; submittedAt: string | null; shortSummary: string | null;
    completedWork: string | null; nextPlan: string | null; blocker: string | null;
  };
  account: { userId: string; email: string; role: Role; status: AccStatus } | null;
  canEdit: boolean;
  canResetPassword: boolean;
}
export interface TempPasswordResult { tempPassword: string | null; tempPasswordExpiresAt: string | null; accountStatus: AccStatus }

// ---------- Luồng 3: Dự án ----------
export interface Project {
  id: string; code: string; name: string; deptId: string; deptName: string; pmId: string; pmName: string | null;
  startDate: string; endDate: string; status: ProjectStatus; displayStatus: ProjectDisplayStatus; description: string;
  memberCount: number; totalTasks: number; doneTasks: number; overdueTasks: number; progressPct: number;
  isPm: boolean; canAdmin: boolean;
}
export interface ProjectMember { employeeId: string; fullName: string; jobTitle: string; projectRole: "LEAD" | "MEMBER"; doneTasks: number; totalTasks: number }
export interface ProjectDetail {
  project: Project;
  members: ProjectMember[];
  tasks: { id: string; title: string; dueDate: string; assigneeName: string; status: TaskDisplayStatus }[];
}

// ---------- Luồng 4: Hiệu suất & Task ----------
export interface PerformanceSummary {
  month: string;
  kpi: { total: number; done: number; inProgress: number; overdue: number };
  rankings: { employeeId: string; fullName: string; jobTitle: string; total: number; done: number; inProgress: number; overdue: number; completionPct: number }[];
}
export interface Task {
  id: string; title: string; description: string; priority: Priority; status: TaskStatus; displayStatus: TaskDisplayStatus;
  dueDate: string; projectId: string; projectCode: string; projectName: string; projectStatus: ProjectStatus;
  assigneeId: string; assigneeName: string; completedAt: string | null; canEdit: boolean; canSetStatus: boolean;
}
export interface TaskList { counts: { all: number; inProgress: number; overdue: number; done: number }; items: Task[] }

// ---------- Luồng 5: Báo cáo ----------
export interface DailyReportItem {
  id: string; employeeId: string; employeeName: string; jobTitle: string; deptName: string; submittedAt: string;
  shortSummary: string; completedWork: string; nextPlan: string; blocker: string | null; hasBlocker: boolean;
}
export interface DailyReportFeed {
  date: string;
  kpi: { submittedCount: number; totalActive: number; missingCount: number; blockerCount: number };
  missingEmployees: { id: string; fullName: string; jobTitle: string }[];
  managedEmployees?: { id: string; fullName: string; jobTitle: string; deptName: string }[];
  items: DailyReportItem[];
}
export interface MyReport {
  report: { id: string; reportDate: string; shortSummary: string; completedWork: string; nextPlan: string; blocker: string; submittedAt: string } | null;
  editable: boolean;
}

// ---------- Luồng 6: Tài khoản ----------
export interface Account {
  id: string; email: string; employeeId: string; empCode: string; fullName: string; deptName: string;
  role: Role; rank: number; scopeType: ScopeType; scopeDeptPath: string | null; scopeLabel: string;
  status: AccStatus; lastLoginAt: string | null; canEdit: boolean;
}
export interface AccountList { kpi: { total: number; active: number; pending: number; locked: number }; items: Account[] }
export interface AuditLog { id: number; action: string; targetType: string; targetId: string | null; actorEmail: string | null; ip: string; createdAt: string; detail: Record<string, unknown> }

// ---------- Luồng 7: Cá nhân ----------
export interface Session { id: string; device: string; ip: string; createdAt: string; lastActiveAt: string; isCurrent: boolean }
export interface MyProfile {
  profile: {
    empCode: string; fullName: string; email: string; phone: string; jobTitle: string; deptName: string;
    role: Role; rank: number; status: AccStatus; scopeLabel: string; managerName: string | null;
  };
  todayShortMsg: string;
  sessions: Session[];
}
export interface SearchResult {
  employees: { id: string; fullName: string; empCode: string; deptName: string }[];
  projects: { id: string; code: string; name: string }[];
  reports: { id: string; date: string; employeeName: string; shortSummary: string }[];
}
