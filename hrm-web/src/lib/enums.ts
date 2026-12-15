// Nhãn tiếng Việt + màu cho mọi giá trị enum. Muốn đổi chữ hiển thị: sửa ở đây.
import type { AccStatus, EmpStatus, Priority, ProjectDisplayStatus, ReportStatus, Role, ScopeType, TaskDisplayStatus } from "@/types/api";

export type Tone = "green" | "red" | "amber" | "blue" | "gray" | "navy";

export const ROLE: Record<Role, { label: string; tone: Tone }> = {
  DEV: { label: "DEV · Quản trị hệ thống", tone: "navy" },
  HR_ADMIN: { label: "HR Admin", tone: "blue" },
  MANAGER: { label: "Quản lý", tone: "amber" },
  EMPLOYEE: { label: "Nhân viên", tone: "gray" },
};
export const SCOPE: Record<ScopeType, string> = {
  ALL_SYSTEM: "Toàn hệ thống", COMPANY: "Toàn công ty", SUBTREE: "Nhánh phòng ban", DEPARTMENT: "Một phòng ban",
};
/** Phạm vi hợp lệ cho từng vai trò (khớp luật backend). */
export const SCOPES_OF_ROLE: Record<Role, ScopeType[]> = {
  DEV: ["ALL_SYSTEM"], HR_ADMIN: ["COMPANY"], MANAGER: ["SUBTREE", "DEPARTMENT"], EMPLOYEE: ["DEPARTMENT"],
};
export const EMP_STATUS: Record<EmpStatus, { label: string; tone: Tone }> = {
  ONBOARDING: { label: "Thử việc", tone: "blue" },
  ACTIVE: { label: "Đang làm", tone: "green" },
  ON_LEAVE: { label: "Nghỉ phép", tone: "gray" },
  INACTIVE: { label: "Đã nghỉ việc", tone: "red" },
};
export const ACC_STATUS: Record<AccStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Hoạt động", tone: "green" },
  PENDING: { label: "Chờ kích hoạt", tone: "amber" },
  LOCKED: { label: "Đã khóa", tone: "red" },
};
export const REPORT_STATUS: Record<ReportStatus, { label: string; tone: Tone }> = {
  SUBMITTED: { label: "Đã nộp", tone: "green" },
  MISSING: { label: "Chưa nộp", tone: "red" },
  ON_LEAVE: { label: "Nghỉ phép", tone: "gray" },
  INACTIVE: { label: "Đã nghỉ việc", tone: "gray" },
};
export const PROJECT_STATUS: Record<ProjectDisplayStatus, { label: string; tone: Tone }> = {
  ACTIVE: { label: "Đang chạy", tone: "blue" },
  AT_RISK: { label: "Có rủi ro", tone: "red" },
  COMPLETED: { label: "Hoàn thành", tone: "green" },
  ARCHIVED: { label: "Lưu trữ", tone: "gray" },
};
export const TASK_STATUS: Record<TaskDisplayStatus, { label: string; tone: Tone }> = {
  IN_PROGRESS: { label: "Đang làm", tone: "blue" },
  OVERDUE: { label: "Quá hạn", tone: "red" },
  DONE: { label: "Hoàn thành", tone: "green" },
};
export const PRIORITY: Record<Priority, { label: string; tone: Tone }> = {
  HIGH: { label: "Cao", tone: "red" }, MEDIUM: { label: "Trung bình", tone: "amber" }, LOW: { label: "Thấp", tone: "gray" },
};
export const OSA_TIER: Record<number, string> = { 1: "Tầng 1 · Lãnh đạo", 2: "Tầng 2 · Trưởng nhóm", 3: "Tầng 3 · Nhân viên" };
