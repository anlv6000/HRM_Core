// Danh sách 36 API — mỗi hàm 1 dòng, ghi số API theo file Excel.
// Trang KHÔNG import file này. Trang dùng useData() / useAuth(). Chỉ DataContext và AuthContext gọi vào đây.
import { api } from "./client";
import type * as T from "@/types/api";

export type Q = Record<string, string | number | boolean | null | undefined>;
const id = encodeURIComponent;

export const authApi = {
  login: (b: { email: string; password: string; turnstileToken: string }) => api.post<T.LoginResult>("/auth/login", b), // API-01
  activate: (token: string, b: { tempPassword: string; newPassword: string; confirmPassword: string }) =>
    api.post<T.LoginResult>("/auth/activate-password", b, token),                                                   // API-03
  logout: () => api.post<{ message: string }>("/auth/logout"),                                                      // API-05
  me: () => api.get<T.Me>("/me"),                                                                                     // API-31
};

export const employeeApi = {
  departments: () => api.get<{ items: T.Department[] }>("/departments", { includeCounts: true }),                    // API-06
  search: (q: Q) => api.get<{ items: T.EmployeeLite[] }>("/employees/search", q),                                     // API-32
  osa: (q: Q) => api.get<T.OsaPyramid>("/employees/osa-pyramid", q),                                                   // API-07
  detail: (empId: string, date?: string) => api.get<T.EmployeeDetail>(`/employees/${id(empId)}`, { date }),           // API-08
  nextCode: () => api.get<{ empCode: string }>("/employees/next-code"),                                                // Xem trước mã NV cho 02D
  create: (b: object) => api.post<T.TempPasswordResult & { employeeId: string; empCode?: string }>("/employees", b),  // API-09
  update: (empId: string, b: object) => api.patch<{ message: string; revokedSessions: number }>(`/employees/${id(empId)}`, b),                 // API-10
  resetPassword: (empId: string) => api.post<T.TempPasswordResult>(`/employees/${id(empId)}/reset-password`),         // API-11
};

export const projectApi = {
  list: (q: Q) => api.get<{ items: T.Project[] }>("/projects", q),                                                   // API-12
  nextCode: () => api.get<{ code: string }>("/projects/next-code"),                                                  // Xem trước mã DA cho 05C
  create: (b: object) => api.post<{ project: { id: string; code: string } }>("/projects", b),                         // API-13
  detail: (pid: string) => api.get<T.ProjectDetail>(`/projects/${id(pid)}`),                                          // API-14
  update: (pid: string, b: object) => api.patch<{ message: string }>(`/projects/${id(pid)}`, b),                     // API-15
  addMember: (pid: string, employeeId: string) => api.post<{ message: string }>(`/projects/${id(pid)}/members`, { employeeId }), // API-16
  removeMember: (pid: string, employeeId: string) =>
    api.del<{ message: string; openTasksToReassign: number }>(`/projects/${id(pid)}/members/${id(employeeId)}`),       // API-33
};

export const taskApi = {
  summary: (q: Q) => api.get<T.PerformanceSummary>("/performance/summary", q),                                        // API-17
  list: (q: Q) => api.get<T.TaskList>("/tasks", q),                                                                   // API-18
  create: (b: object) => api.post<{ task: { id: string } }>("/tasks", b),                                             // API-19
  setStatus: (tid: string, status: T.TaskStatus) => api.patch<{ status: T.TaskStatus }>(`/tasks/${id(tid)}/status`, { status }), // API-20
  update: (tid: string, b: object) => api.patch<{ task: { id: string } }>(`/tasks/${id(tid)}`, b),                   // API-34
  remove: (tid: string) => api.del<{ message: string }>(`/tasks/${id(tid)}`),                                         // API-35
};

export const reportApi = {
  feed: (q: Q) => api.get<T.DailyReportFeed>("/daily-reports", q),                                                     // API-21
  mine: (date?: string) => api.get<T.MyReport>("/daily-reports/me", { date }),                                         // API-36
  submit: (b: object) => api.post<{ reportId: string }>("/daily-reports", b),                                          // API-22
};

export const accountApi = {
  list: (q: Q) => api.getPage<T.AccountList>("/accounts", q),                                                          // API-23
  create: (b: object) => api.post<T.TempPasswordResult & { accountId: string }>("/accounts", b),                       // API-24
  update: (aid: string, b: object) => api.patch<{ message: string }>(`/accounts/${id(aid)}`, b),                      // API-25
  audit: (q: Q) => api.getPage<{ items: T.AuditLog[] }>("/admin/audit-logs", q),                                       // API-26
};

export const profileApi = {
  get: () => api.get<T.MyProfile>("/me/profile"),                                                                      // API-27
  update: (b: { phone?: string; todayShortMsg?: string }) => api.patch<{ message: string }>("/me/profile", b),        // API-28
  changePassword: (b: object) => api.post<{ message: string; revokedSessionsCount: number }>("/me/change-password", b), // API-29
  revokeSession: (sid: string) => api.del<{ message: string }>(`/me/sessions/${id(sid)}`),                           // API-30
  search: (q: string) => api.get<T.SearchResult>("/search", { q }),                                                    // API-37
};
