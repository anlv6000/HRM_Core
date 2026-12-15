// Cơ sở dữ liệu trong bộ nhớ + dữ liệu mẫu (persona theo mockup Figma).
// Khởi động lại server hoặc gọi POST /api/v1/__mock/reset là về trạng thái ban đầu.
// Kiểu dữ liệu bám theo sheet Schema_Database_SQL của Excel v1.4.
import { addDays, isoVN, uuid, vnToday } from "./util.ts";

export type Role = "DEV" | "HR_ADMIN" | "MANAGER" | "EMPLOYEE";
export type ScopeType = "ALL_SYSTEM" | "COMPANY" | "SUBTREE" | "DEPARTMENT";
export type EmpStatus = "ONBOARDING" | "ACTIVE" | "ON_LEAVE" | "INACTIVE";
export type AccStatus = "ACTIVE" | "PENDING" | "LOCKED";

export interface Dept { id: string; path: string; name: string; parentId: string | null; headEmployeeId: string | null }
export interface Employee {
  id: string; empCode: string; fullName: string; jobTitle: string; phone: string;
  deptId: string; osaTier: number; managerId: string | null; status: EmpStatus;
  shortMsg: string | null; shortMsgUpdatedAt: string | null; version: number; deletedAt: string | null;
}
export interface User {
  id: string; employeeId: string; email: string;
  password: string | null;              // mock lưu thẳng; BE thật lưu password_hash Argon2id (cho phép NULL)
  tempPassword: string | null; tempPasswordExpiresAt: number | null;
  role: Role; scopeType: ScopeType; scopeDeptPath: string | null; status: AccStatus;
  lastLoginAt: string | null; failedLoginCount: number; lockedUntil: number;
  pwdChangeFailCount: number; pwdChangeLockedUntil: number; createdAt: string;
}
export interface Session {
  id: string; userId: string; familyId: string; refreshToken: string; refreshExp: number;
  device: string; ip: string; createdAt: string; lastActiveAt: string; revokedAt: string | null;
}
export interface AccessToken { userId: string; sessionId: string | null; exp: number; scope: "FULL" | "ACTIVATE" }
export interface Project {
  id: string; code: string; name: string; deptId: string; pmId: string; startDate: string; endDate: string;
  status: "ACTIVE" | "COMPLETED" | "ARCHIVED"; description: string; createdAt: string;
}
export interface Member { projectId: string; employeeId: string; projectRole: "LEAD" | "MEMBER"; joinedAt: string }
export interface Task {
  id: string; projectId: string; assigneeId: string; createdBy: string; title: string; description: string;
  priority: "LOW" | "MEDIUM" | "HIGH"; status: "IN_PROGRESS" | "DONE"; dueDate: string;
  completedAt: string | null; completedBy: string | null; createdAt: string; deletedAt: string | null;
}
export interface Report {
  id: string; employeeId: string; reportDate: string; shortSummary: string; completedWork: string;
  nextPlan: string; blocker: string; createdAt: string; updatedAt: string;
}
export interface Audit {
  id: number; actorUserId: string | null; action: string; targetType: string; targetId: string | null;
  detail: Record<string, unknown>; ip: string; createdAt: string;
}

export const ROLE_RANK: Record<Role, number> = { DEV: 999, HR_ADMIN: 85, MANAGER: 50, EMPLOYEE: 10 };
export const DEMO_PASSWORD = "HrmDemo@2026";
export const DEMO_TEMP_PASSWORD = "TempHrm@2026x";

export const db = {
  depts: [] as Dept[], employees: [] as Employee[], users: [] as User[], sessions: [] as Session[],
  tokens: new Map<string, AccessToken>(), projects: [] as Project[], members: [] as Member[],
  tasks: [] as Task[], reports: [] as Report[], audits: [] as Audit[],
};

// Sinh số giả ngẫu nhiên có hạt giống cố định → lần nào reset cũng ra cùng dữ liệu.
function rng(seed: number) {
  return () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
}

export function seed() {
  const r = rng(20261215);
  Object.assign(db, {
    depts: [], employees: [], users: [], sessions: [], tokens: new Map(),
    projects: [], members: [], tasks: [], reports: [], audits: [],
  });
  const today = vnToday();
  const now = isoVN();

  const dept = (path: string, name: string, parent: Dept | null) => {
    const d: Dept = { id: uuid(), path, name, parentId: parent?.id ?? null, headEmployeeId: null };
    db.depts.push(d);
    return d;
  };
  const cty = dept("cty", "Công ty", null);
  const kd = dept("cty.kd", "Khối Kinh doanh", cty);
  const b2b = dept("cty.kd.b2b", "Nhóm B2B", kd);
  const sme = dept("cty.kd.sme", "Nhóm SME", kd);
  const cskh = dept("cty.kd.cskh", "Nhóm CSKH", kd);
  const hcns = dept("cty.hcns", "Phòng Hành chính Nhân sự", cty);
  const kt = dept("cty.kt", "Phòng Kỹ thuật", cty);

  const emp = (code: string, fullName: string, jobTitle: string, d: Dept, manager: Employee | null,
               status: EmpStatus = "ACTIVE", head = false): Employee => {
    const e: Employee = {
      id: uuid(), empCode: code, fullName, jobTitle, phone: "09" + Math.floor(10000000 + r() * 89999999),
      deptId: d.id, osaTier: head ? 2 : 3, managerId: manager?.id ?? null, status,
      shortMsg: null, shortMsgUpdatedAt: null, version: 1, deletedAt: null,
    };
    db.employees.push(e);
    if (head) d.headEmployeeId = e.id;
    return e;
  };

  const ceo = emp("NV100", "Phạm Quốc Bảo", "Tổng Giám đốc", cty, null, "ACTIVE", true);
  const quan = emp("NV002", "Trần Minh Quân", "Giám đốc Khối Kinh doanh", kd, ceo, "ACTIVE", true);
  const ha = emp("NV005", "Nguyễn Thu Hà", "Team Lead B2B", b2b, quan, "ACTIVE", true);
  const long = emp("NV006", "Phạm Hoàng Long", "Team Lead SME", sme, quan, "ACTIVE", true);
  const maianh = emp("NV007", "Lê Thị Mai Anh", "Team Lead CSKH", cskh, quan, "ACTIVE", true);
  const huong = emp("NV001", "Nguyễn Thu Hương", "Trưởng phòng HCNS", hcns, ceo, "ACTIVE", true);
  const thang = emp("NV008", "Vũ Đức Thắng", "Trưởng phòng Kỹ thuật", kt, ceo, "ACTIVE", true);
  const an = emp("NV000", "Lê Văn An", "Quản trị hệ thống", kt, thang);

  const nam = emp("NV014", "Đỗ Hoàng Nam", "Chuyên viên B2B", b2b, ha);
  const b2bMembers = [
    nam, emp("NV015", "Vũ Ngọc Linh", "Chuyên viên B2B", b2b, ha),
    emp("NV016", "Trịnh Thanh Tâm", "Chuyên viên B2B", b2b, ha),
    emp("NV017", "Hoàng Minh Tuấn", "Chuyên viên B2B", b2b, ha),
    emp("NV018", "Đặng Hải Yến", "Chuyên viên B2B", b2b, ha),
    emp("NV019", "Bùi Quốc Bảo", "Chuyên viên B2B", b2b, ha),
    emp("NV026", "Nguyễn Minh Khoa", "Chuyên viên B2B", b2b, ha),
  ];
  const khanh = emp("NV021", "Ngô Văn Khánh", "Chuyên viên B2B", b2b, ha, "INACTIVE");
  const huy = emp("NV039", "Trần Gia Huy", "Chuyên viên B2B", b2b, ha, "ONBOARDING");
  const smeMembers = [
    emp("NV030", "Lê Hoàng Cường", "Chuyên viên SME", sme, long),
    emp("NV031", "Phạm Minh Dũng", "Chuyên viên SME", sme, long),
    emp("NV032", "Đinh Thu Trang", "Chuyên viên SME", sme, long),
    emp("NV033", "Mai Anh Tuấn", "Chuyên viên SME", sme, long, "ON_LEAVE"),
    emp("NV034", "Cao Thị Hằng", "Chuyên viên SME", sme, long),
  ];
  const cskhMembers = [
    emp("NV040", "Ngô Thị Khánh", "Chuyên viên CSKH", cskh, maianh),
    emp("NV041", "Phan Thảo Vy", "Chuyên viên CSKH", cskh, maianh),
    emp("NV042", "Lý Gia Bảo", "Chuyên viên CSKH", cskh, maianh),
    emp("NV043", "Tô Ngọc Ánh", "Chuyên viên CSKH", cskh, maianh, "ONBOARDING"),
  ];
  const hcnsMembers = [
    emp("NV050", "Trần Thị Bích", "Chuyên viên C&B", hcns, huong),
    emp("NV051", "Hồ Văn Phúc", "Chuyên viên Tuyển dụng", hcns, huong),
  ];
  const ktMembers = [
    an,
    emp("NV060", "Đặng Tuấn Kiệt", "Kỹ sư Backend", kt, thang),
    emp("NV061", "Quách Minh Nhật", "Kỹ sư Frontend", kt, thang),
    emp("NV062", "Lâm Bảo Ngọc", "Kỹ sư QA", kt, thang),
  ];
  ceo.osaTier = 1; quan.osaTier = 1; huong.osaTier = 1; thang.osaTier = 1;

  // Tài khoản đăng nhập (mật khẩu chung DEMO_PASSWORD)
  const acc = (e: Employee, email: string, role: Role, scopeType: ScopeType, scopeDeptPath: string | null,
               status: AccStatus = "ACTIVE") => {
    db.users.push({
      id: uuid(), employeeId: e.id, email, password: status === "PENDING" ? null : DEMO_PASSWORD,
      tempPassword: status === "PENDING" ? DEMO_TEMP_PASSWORD : null,
      tempPasswordExpiresAt: status === "PENDING" ? Date.now() + 72 * 3600_000 : null,
      role, scopeType, scopeDeptPath, status, lastLoginAt: null, failedLoginCount: 0, lockedUntil: 0,
      pwdChangeFailCount: 0, pwdChangeLockedUntil: 0, createdAt: now,
    });
  };
  acc(an, "an.lv@congty.vn", "DEV", "ALL_SYSTEM", "cty");
  acc(huong, "huong.nt@congty.vn", "HR_ADMIN", "COMPANY", "cty");
  acc(quan, "quan.tm@congty.vn", "MANAGER", "SUBTREE", "cty.kd");
  acc(thang, "thang.vd@congty.vn", "MANAGER", "SUBTREE", "cty.kt");
  acc(ha, "ha.nt@congty.vn", "EMPLOYEE", "DEPARTMENT", "cty.kd.b2b");
  acc(nam, "nam.dh@congty.vn", "EMPLOYEE", "DEPARTMENT", "cty.kd.b2b");
  acc(huy, "huy.tg@congty.vn", "EMPLOYEE", "DEPARTMENT", "cty.kd.b2b", "PENDING");
  acc(khanh, "khanh.nv@congty.vn", "EMPLOYEE", "DEPARTMENT", "cty.kd.b2b", "LOCKED");

  // Dự án + thành viên
  const project = (code: string, name: string, d: Dept, pm: Employee, members: Employee[],
                   status: Project["status"] = "ACTIVE", startOffset = -60, endOffset = 45) => {
    const p: Project = {
      id: uuid(), code, name, deptId: d.id, pmId: pm.id, startDate: addDays(today, startOffset),
      endDate: addDays(today, endOffset), status, description: "Mục tiêu và phạm vi của " + name.toLowerCase() + ".",
      createdAt: now,
    };
    db.projects.push(p);
    db.members.push({ projectId: p.id, employeeId: pm.id, projectRole: "LEAD", joinedAt: now });
    for (const m of members) db.members.push({ projectId: p.id, employeeId: m.id, projectRole: "MEMBER", joinedAt: now });
    return p;
  };
  const p1 = project("PRJ-01", "Triển khai gói giải pháp B2B Q4/2026", b2b, ha, b2bMembers.slice(0, 5));
  const p2 = project("PRJ-02", "Mở rộng tệp khách hàng Enterprise 2026", kd, long, [nam, ...smeMembers.slice(0, 3)]);
  const p3 = project("PRJ-03", "Chuyển đổi & triển khai khách hàng Alpha", cskh, maianh, cskhMembers.slice(0, 2), "COMPLETED", -120, -10);
  const p4 = project("PRJ-04", "Chuẩn hóa quy trình chăm sóc khách hàng SME", sme, long, [smeMembers[4], ...cskhMembers.slice(2)], "ACTIVE", -30, 20);
  const p5 = project("PRJ-05", "Nâng cấp hạ tầng nội bộ", kt, thang, ktMembers);

  const TITLES = [
    "Chốt phụ lục hợp đồng", "Gửi báo giá chính thức", "Khảo sát yêu cầu khách hàng", "Demo giải pháp",
    "Cập nhật CRM", "Tổng hợp báo cáo tuần", "Họp chốt kỹ thuật", "Soạn proposal", "Chăm sóc lead mới",
    "Rà soát điều khoản thanh toán", "Chuẩn bị tài liệu onboarding", "Kiểm thử bản phát hành",
  ];
  const CLIENTS = ["ABC Corp", "VietLog", "TechCorp", "Tập đoàn XYZ", "Alpha", "DEF", "Minh Phát", "Sao Việt"];
  for (const p of [p1, p2, p3, p4, p5]) {
    const mem = db.members.filter((m) => m.projectId === p.id);
    for (const m of mem) {
      const n = 2 + Math.floor(r() * 4);
      for (let i = 0; i < n; i++) {
        const due = addDays(today, Math.floor(r() * 24) - 12);
        const done = p.status === "COMPLETED" || r() < (due < today ? 0.75 : 0.3);
        db.tasks.push({
          id: uuid(), projectId: p.id, assigneeId: m.employeeId, createdBy: p.pmId,
          title: `${TITLES[Math.floor(r() * TITLES.length)]} ${CLIENTS[Math.floor(r() * CLIENTS.length)]}`,
          description: "", priority: (["LOW", "MEDIUM", "HIGH"] as const)[Math.floor(r() * 3)],
          status: done ? "DONE" : "IN_PROGRESS", dueDate: due,
          completedAt: done ? isoVN(Date.parse(due + "T10:00:00+07:00")) : null,
          completedBy: done ? m.employeeId : null, createdAt: now, deletedAt: null,
        });
      }
    }
  }

  // Báo cáo ngày 10 ngày gần nhất (bỏ Chủ nhật), hôm nay khoảng 75% đã nộp
  const SUMMARY = [
    "Gửi báo giá gói Enterprise cho khách hàng.", "Demo hệ thống cho khách hàng mới.", "Chăm sóc lead mới từ chiến dịch.",
    "Hoàn thiện hợp đồng mẫu và phụ lục.", "Rà soát định biên nhân sự quý.", "Sửa lỗi và kiểm thử bản phát hành.",
  ];
  const reporters = db.employees.filter((e) => e.status === "ACTIVE" || e.status === "ONBOARDING");
  for (let back = 9; back >= 0; back--) {
    const date = addDays(today, -back);
    if (new Date(date + "T00:00:00Z").getUTCDay() === 0) continue;
    for (const e of reporters) {
      if (r() > (back === 0 ? 0.75 : 0.9)) continue;
      const s = SUMMARY[Math.floor(r() * SUMMARY.length)];
      const blocker = r() < 0.2 ? "Chờ phê duyệt điều khoản thanh toán từ khách hàng." : "";
      const at = back === 0 ? isoVN(Date.now() - Math.floor(r() * 3 * 3600_000))
        : isoVN(Date.parse(date + "T17:00:00+07:00") + Math.floor(r() * 7200_000));
      db.reports.push({
        id: uuid(), employeeId: e.id, reportDate: date, shortSummary: s,
        completedWork: "1. " + s + "\n2. Cập nhật tiến độ trên hệ thống.", nextPlan: "Tiếp tục theo kế hoạch tuần.",
        blocker, createdAt: at, updatedAt: at,
      });
      e.shortMsg = s; e.shortMsgUpdatedAt = at;
    }
  }
}
