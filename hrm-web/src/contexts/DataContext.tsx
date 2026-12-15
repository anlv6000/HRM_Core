// CỬA NGÕ DỮ LIỆU DUY NHẤT của app. Mọi trang lấy/ghi dữ liệu qua: const data = useData();
//
// Cách dùng trong trang:
//   const data = useData();
//   const ds = useAsync(() => data.projects.list({ status }), [status, data.ver.projects]);
//   await data.tasks.setStatus(task.id, "DONE");   // tự xóa cache liên quan + các trang tự tải lại
//
// Thêm API mới:
//   1. Thêm hàm vào api/services.ts
//   2. Thêm vào nhóm tương ứng bên dưới: đọc → bọc cached(); ghi → bọc ghi("<sựKiện>", ...)
//   3. Nếu thao tác ghi ảnh hưởng màn khác → sửa bảng LAM_MOI_SAU_KHI
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { accountApi, employeeApi, profileApi, projectApi, reportApi, taskApi, type Q } from "@/api/services";
import type { TaskStatus } from "@/types/api";
import { useAuth } from "./AuthContext";
import { ALL_GROUPS, createCache, type Group } from "./dataCache";

/** Sau mỗi loại thao tác ghi, những nhóm dữ liệu nào phải tải lại. */
const LAM_MOI_SAU_KHI = {
  doiTask: ["tasks", "performance", "projects"],                       // API-19, 20, 34, 35
  nopBaoCao: ["reports", "osa", "employee", "profile"],                // API-22, 28
  suaNhanSu: ["osa", "employee", "departments", "accounts", "reports"], // API-09, 10, 11
  suaDuAn: ["projects", "tasks", "performance"],                      // API-13, 15, 16, 33
  suaTaiKhoan: ["accounts", "osa", "employee"],                        // API-24, 25
  suaHoSo: ["profile"],                                                // API-29, 30
} satisfies Record<string, Group[]>;
export type SuKien = keyof typeof LAM_MOI_SAU_KHI;

/** Quay lại tab sau bao lâu thì tự làm mới các màn hay thay đổi. */
const FOCUS_REFRESH_MS = 60_000;
const NHOM_LAM_MOI_KHI_QUAY_LAI: Group[] = ["osa", "reports", "tasks", "performance"];

const zeroVer = () => Object.fromEntries(ALL_GROUPS.map((g) => [g, 0])) as Record<Group, number>;

function useDataValue() {
  const { me } = useAuth();
  const cache = useRef(createCache()).current;
  const [ver, setVer] = useState(zeroVer);

  const lamMoi = useCallback((groups: Group[]) => {
    cache.xoaNhom(groups);
    setVer((v) => ({ ...v, ...Object.fromEntries(groups.map((g) => [g, v[g] + 1])) }));
  }, [cache]);

  /** Bọc 1 thao tác ghi: chạy xong thì làm mới các nhóm theo bảng LAM_MOI_SAU_KHI. */
  const ghi = useCallback(<R,>(suKien: SuKien, fn: () => Promise<R>) => fn().then((r) => { lamMoi(LAM_MOI_SAU_KHI[suKien]); return r; }), [lamMoi]);

  // Đổi người dùng / đăng xuất → xóa sạch cache (không để lộ dữ liệu người trước).
  useEffect(() => { cache.xoaHet(); setVer(zeroVer()); }, [me?.userId, me?.role, cache]);

  // Quay lại tab sau > 60 giây → làm mới báo cáo, tháp OSA, task.
  useEffect(() => {
    let hiddenAt = 0;
    const onVis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > FOCUS_REFRESH_MS) lamMoi(NHOM_LAM_MOI_KHI_QUAY_LAI);
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [lamMoi]);

  const { cached } = cache;

  return useMemo(() => ({
    ver,
    lamMoi: (suKien: SuKien) => lamMoi(LAM_MOI_SAU_KHI[suKien]),

    departments: () => cached("departments", null, () => employeeApi.departments().then((r) => r.items), 5 * 60_000),

    employees: {
      osa: (q: Q) => cached("osa", q, () => employeeApi.osa(q)),
      detail: (id: string, date?: string) => cached("employee", [id, date], () => employeeApi.detail(id, date)),
      search: (q: Q) => employeeApi.search(q).then((r) => r.items), // tìm kiếm: không cache
      nextCode: () => employeeApi.nextCode().then((r) => r.empCode),
      create: (b: object) => ghi("suaNhanSu", () => employeeApi.create(b)),
      update: (id: string, b: object) => ghi("suaNhanSu", () => employeeApi.update(id, b)),
      resetPassword: (id: string) => ghi("suaNhanSu", () => employeeApi.resetPassword(id)),
    },

    projects: {
      list: (q: Q) => cached("projects", q, () => projectApi.list(q).then((r) => r.items)),
      detail: (id: string) => cached("projects", ["detail", id], () => projectApi.detail(id)),
      nextCode: () => projectApi.nextCode().then((r) => r.code),
      create: (b: object) => ghi("suaDuAn", () => projectApi.create(b)),
      update: (id: string, b: object) => ghi("suaDuAn", () => projectApi.update(id, b)),
      addMember: (id: string, empId: string) => ghi("suaDuAn", () => projectApi.addMember(id, empId)),
      removeMember: (id: string, empId: string) => ghi("suaDuAn", () => projectApi.removeMember(id, empId)),
    },

    tasks: {
      summary: (q: Q) => cached("performance", q, () => taskApi.summary(q)),
      list: (q: Q) => cached("tasks", q, () => taskApi.list(q)),
      create: (b: object) => ghi("doiTask", () => taskApi.create(b)),
      setStatus: (id: string, s: TaskStatus) => ghi("doiTask", () => taskApi.setStatus(id, s)),
      update: (id: string, b: object) => ghi("doiTask", () => taskApi.update(id, b)),
      remove: (id: string) => ghi("doiTask", () => taskApi.remove(id)),
    },

    reports: {
      feed: (q: Q) => cached("reports", q, () => reportApi.feed(q)),
      mine: (date?: string) => cached("reports", ["me", date], () => reportApi.mine(date)),
      submit: (b: object) => ghi("nopBaoCao", () => reportApi.submit(b)),
    },

    accounts: {
      list: (q: Q) => cached("accounts", q, () => accountApi.list(q)),
      create: (b: object) => ghi("suaTaiKhoan", () => accountApi.create(b)),
      update: (id: string, b: object) => ghi("suaTaiKhoan", () => accountApi.update(id, b)),
      audit: (q: Q) => accountApi.audit(q), // nhật ký: luôn lấy mới
    },

    profile: {
      get: () => cached("profile", null, () => profileApi.get()),
      update: (b: { phone?: string; todayShortMsg?: string }) => ghi("nopBaoCao", () => profileApi.update(b)),
      changePassword: (b: object) => ghi("suaHoSo", () => profileApi.changePassword(b)),
      revokeSession: (id: string) => ghi("suaHoSo", () => profileApi.revokeSession(id)),
    },

    search: (q: string) => profileApi.search(q), // API-37: không cache
  }), [ver, cached, ghi, lamMoi]);
}

export type DataApi = ReturnType<typeof useDataValue>;
const Ctx = createContext<DataApi | null>(null);

export function DataProvider({ children }: { children: ReactNode }) {
  return <Ctx.Provider value={useDataValue()}>{children}</Ctx.Provider>;
}

export function useData() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useData phải nằm trong <DataProvider>");
  return v;
}
