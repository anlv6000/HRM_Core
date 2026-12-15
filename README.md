# HRM Core — Frontend + Mock API

Hệ thống quản lý nhân sự, dự án, hiệu suất & báo cáo công việc hàng ngày theo đặc tả **HRM Core API v1.4** (36 API, 7 luồng nghiệp vụ).

![HRM Core UI Preview](docs/preview.jpg)

## Cấu trúc thư mục

```text
HRM_Core/
├─ docs/
│  ├─ HRM_Core_API_Specification_v1.4.xlsx  Đặc tả API v1.4 (36 API, RBAC, Schema, Mã lỗi)
│  └─ preview.jpg             Ảnh tổng quan 6 màn hình chính
├─ hrm-web/                   Frontend (React 18 + TypeScript + Vite). Không chứa code mock.
│  ├─ agent_rule/             AGENTS.md (luật kiến trúc) · DESIGN.md (quy ước giao diện)
│  ├─ public/
│  │  └─ config.example.js    Mẫu cấu hình runtime (copy thành config.js khi triển khai — không commit)
│  ├─ index.html  package.json  tsconfig.json  vite.config.ts  .env.example
│  └─ src/
│     ├─ main.tsx             Điểm vào ứng dụng
│     ├─ app/
│     │  ├─ App.tsx           Thứ tự Provider: Router → Toast → Auth → Data
│     │  └─ routes.tsx        Toàn bộ route + chặn đăng nhập + chặn quyền
│     ├─ config/index.ts      Đọc cấu hình runtime từ window.__HRM_CONFIG__
│     ├─ api/
│     │  ├─ client.ts         HTTP + access token trong RAM + tự refresh khi 401
│     │  └─ services.ts       36 API thô, chia theo 7 luồng, ghi mã API-xx
│     ├─ contexts/
│     │  ├─ AuthContext.tsx   login / activate / logout, /me
│     │  ├─ DataContext.tsx   Cửa ngõ dữ liệu duy nhất + bảng LAM_MOI_SAU_KHI
│     │  ├─ dataCache.ts      cached(), xoaNhom(), TTL, thế hệ, chống gọi trùng
│     │  └─ ToastContext.tsx  Thông báo lỗi / thành công
│     ├─ components/
│     │  ├─ AppShell.tsx      Sidebar + Topbar + tìm kiếm toàn cục
│     │  ├─ OsaPyramid.tsx    Tháp cơ cấu OSA 3 tầng (thu gọn theo nhóm / mở rộng lưới)
│     │  ├─ ui.tsx            Button, Field, FilterChip, Pills, Modal, Drawer, Tabs, Badge, AvatarStack…
│     │  └─ widgets.tsx       ReportBadge, DateFilterVN, TaskStatusMenu, TempPasswordBox, TurnstileBox
│     ├─ pages/
│     │  ├─ AuthPages.tsx     01A Đăng nhập · 07B Kích hoạt tài khoản
│     │  ├─ EmployeesPage.tsx 02A Tháp OSA · 02B Drawer chi tiết · 02C Cấp lại MK · 02D Thêm nhân sự
│     │  ├─ PerformancePage.tsx 03A Hiệu suất & Task · 03B Giao / sửa Task
│     │  ├─ ProjectsPage.tsx  05A–05C Quản lý dự án & thành viên
│     │  ├─ ReportsPage.tsx   06A–06B Báo cáo công việc hàng ngày
│     │  ├─ AccountsPage.tsx  04A–04B Quản lý tài khoản & Nhật ký kiểm toán
│     │  ├─ ProfilePage.tsx   07A Hồ sơ cá nhân & quản lý phiên đăng nhập
│     │  ├─ shared.tsx        EmployeePicker, DeptOptions, TempPasswordModal
│     │  └─ SystemPages.tsx   Splash / 403 / 404
│     ├─ lib/
│     │  ├─ hooks.ts          useAsync (giữ dữ liệu cũ khi tải lại), useDebounce, useAction, useUrlFilters
│     │  ├─ permissions.ts    can(), isAdmin() dựa theo permissions từ GET /me
│     │  ├─ format.ts         Định dạng ngày/giờ VN (Asia/Ho_Chi_Minh)
│     │  └─ enums.ts          Nhãn tiếng Việt + màu trạng thái
│     ├─ types/api.ts         Kiểu dữ liệu response theo đặc tả v1.4
│     └─ styles/app.css       Toàn bộ CSS (không dùng thư viện UI ngoài)
└─ hrm-mock/                  Server API giả chạy độc lập (:4010) — XÓA khi ghép backend thật
   ├─ package.json  tsconfig.json  README.md
   └─ src/
      ├─ server.ts            Node HTTP server (:4010)
      ├─ http.ts              Router, wrapper {success, data, meta}, Bearer auth, audit log
      ├─ db.ts                Dữ liệu seed (7 phòng ban, ~45 nhân sự, 5 dự án, task, báo cáo 10 ngày)
      ├─ rules.ts             Toàn bộ luật phân quyền RBAC (DEV/HR_ADMIN/MANAGER/EMPLOYEE) & scope
      ├─ util.ts              Ngày giờ VN, sinh mật khẩu tạm, phân trang
      └─ routes/              auth · common · employees · projects · tasks · reports · accounts · profile
```

## Chạy thử cục bộ

Yêu cầu **Node.js ≥ 20**. Mở 2 cửa sổ terminal:

```bash
# Cửa sổ 1 — chạy Mock API server (http://localhost:4010)
cd hrm-mock && npm install && npm start

# Cửa sổ 2 — chạy Frontend (http://localhost:5173)
cd hrm-web && npm install && npm run dev
```

Mở trình duyệt tại `http://localhost:5173`.

## Tài khoản mẫu

Tất cả tài khoản đang hoạt động dùng chung mật khẩu **`HrmDemo@2026`**:

| Email | Vai trò | Ghi chú |
|---|---|---|
| `an.lv@congty.vn` | `DEV` (999) | Toàn hệ thống |
| `huong.nt@congty.vn` | `HR_ADMIN` (85) | Toàn công ty |
| `quan.tm@congty.vn` | `MANAGER` (50) | Nhánh `cty.kd` (Khối Kinh doanh) |
| `thang.vd@congty.vn` | `MANAGER` (50) | Nhánh `cty.kt` (Phòng Kỹ thuật) |
| `ha.nt@congty.vn` | `EMPLOYEE` (10) | PM dự án `PRJ-01` |
| `nam.dh@congty.vn` | `EMPLOYEE` (10) | Nhân viên Nhóm B2B |
| `huy.tg@congty.vn` | `PENDING` | Mật khẩu tạm: `TempHrm@2026x` (test luồng kích hoạt 07B) |
| `khanh.nv@congty.vn` | `LOCKED` | Test trạng thái khóa tài khoản (423) |

## Chuyển sang Backend thật

1. Xóa thư mục `hrm-mock/`.
2. **Dev**: tạo `hrm-web/.env.local` với `VITE_PROXY_TARGET=http://<backend>:<port>`.
3. **Production**: build `npm run build` trong `hrm-web/`, copy `public/config.example.js` thành `dist/config.js` rồi điền `API_BASE` & `TURNSTILE_SITEKEY` trên server — không cần sửa `src/`.

Đọc thêm [hrm-web/agent_rule/AGENTS.md](hrm-web/agent_rule/AGENTS.md) trước khi chỉnh sửa code.
