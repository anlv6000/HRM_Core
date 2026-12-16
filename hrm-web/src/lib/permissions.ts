// Quyền lấy từ GET /me (API-31) → me.permissions. FE chỉ dùng để ẨN/HIỆN nút; backend vẫn kiểm tra lại.
import type { Me } from "@/types/api";

export type Permission =
  | "employee.view" | "employee.create" | "employee.edit" | "employee.resetPassword" | "employee.viewInactive"
  | "project.create" | "task.assign" | "performance.viewTeam" | "report.viewTeam" | "account.manage" | "audit.read";

export const can = (me: Me | null | undefined, p: Permission) => !!me?.permissions.includes(p);
export const isAdmin = (me: Me | null | undefined) => me?.role === "DEV" || me?.role === "HR_ADMIN";
