# HRM Core — Frontend + Mock API

Hệ thống quản lý nhân sự, dự án, hiệu suất & báo cáo công việc hàng ngày theo đặc tả **HRM Core API v1.4** (đã đồng bộ **38 API**, 7 luồng nghiệp vụ).

![HRM Core UI Preview](docs/preview.jpg)

## Cấu trúc thư mục

```text
HRM_Core/
├─ docs/
│  ├─ HRM_Core_API_Specification_v1.4.xlsx    Đặc tả API v1.4 (38 API, RBAC, Schema, Mã lỗi)
│  ├─ HRM_Core_Integration_Test_Plan_v1.4.docx Kế hoạch & 44 kịch bản Integration Test (cổng 8089)
│  └─ preview.jpg                             Ảnh tổng quan 6 màn hình chính
├─ hrm-web/                   Frontend (React 18 + TypeScript + Vite). Không chứa code mock.
│  ├─ agent_rule/             AGENTS.md (luật kiến trúc) · DESIGN.md (quy ước giao diện)
│  ├─ public/
│  │  └─ config.example.js    Mẫu cấu hình runtime (copy thành config.js khi triển khai — không commit)
│  ├─ index.html  package.json  tsconfig.json  vite.config.ts  .env.example
│  └─ src/
│     ├─ main.tsx             Điểm vào ứng dụng (nhúng sẵn font Be Vietnam Pro offline)
│     ├─ app/
│     │  ├─ App.tsx           Thứ tự Provider: Router → Toast → Auth → Data
│     │  └─ routes.tsx        Toàn bộ route + chặn đăng nhập + chặn quyền (employee.view, account.manage)
│     ├─ config/index.ts      Đọc cấu hình runtime từ window.__HRM_CONFIG__
│     ├─ api/
│     │  ├─ client.ts         HTTP + access token trong RAM + tự refresh khi 401 (loại trừ /me/change-password)
│     │  └─ services.ts       38 API thô, chia theo 7 luồng, ghi mã API-xx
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
│     │  ├─ EmployeesPage.tsx 02A Tháp OSA · 02B Drawer chi tiết · 02C Cấp lại MK · 02D Thêm nhân sự (mã tự tăng)
│     │  ├─ PerformancePage.tsx 03A Hiệu suất & Task · 03B Giao / sửa Task (hỗ trợ giao lại Task mồ côi)
│     │  ├─ ProjectsPage.tsx  05A–05C Quản lý dự án & thành viên (mã tự tăng)
│     │  ├─ ReportsPage.tsx   06A–06B Báo cáo công việc hàng ngày (+ tab Nhân sự quản lý)
│     │  ├─ AccountsPage.tsx  04A–04B Quản lý tài khoản & Nhật ký kiểm toán
│     │  ├─ ProfilePage.tsx   07A Hồ sơ cá nhân & quản lý phiên đăng nhập
│     │  ├─ shared.tsx        EmployeePicker, DeptOptions, TempPasswordModal
│     │  └─ SystemPages.tsx   Splash / 403 / 404
│     ├─ lib/
│     │  ├─ hooks.ts          useAsync (giữ dữ liệu cũ khi tải lại), useDebounce, useAction, useUrlFilters
│     │  ├─ permissions.ts    can(), isAdmin() dựa theo permissions từ GET /me
│     │  ├─ format.ts         Định dạng ngày/giờ VN (Asia/Ho_Chi_Minh), deviceLabel()
│     │  └─ enums.ts          Nhãn tiếng Việt + màu trạng thái
│     ├─ types/api.ts         Kiểu dữ liệu response theo đặc tả v1.4 (38 API)
│     └─ styles/app.css       Toàn bộ CSS (không dùng thư viện UI ngoài)
└─ hrm-mock/                  Server API giả chạy độc lập (:4010) — XÓA khi ghép backend thật
   ├─ package.json  tsconfig.json  README.md
   └─ src/
      ├─ server.ts            Node HTTP server (:4010)
      ├─ http.ts              Router, wrapper {success, data, meta}, Bearer auth, audit log
      ├─ db.ts                Dữ liệu seed (7 phòng ban, ~45 nhân sự, 5 dự án, task, báo cáo 10 ngày)
      ├─ rules.ts             Toàn bộ luật phân quyền RBAC (DEV/HR_ADMIN/MANAGER/EMPLOYEE), tầng OSA & tuyến quản lý
      ├─ util.ts              Ngày giờ VN, sinh mật khẩu tạm, phân trang
      └─ routes/              auth · common · employees · projects · tasks · reports · accounts · profile
```

## Chạy thử cục bộ

Yêu cầu **Node.js ≥ 20**. Mở 2 cửa sổ terminal:

```bash
# Cửa sổ 1 — chạy Mock API server (http://localhost:4010)
cd hrm-mock && npm install && npm start

# Cửa sổ 2 — chạy Frontend (http://localhost:8089)
cd hrm-web && npm install && npm run dev
```

Mở trình duyệt tại `http://localhost:8089`.

## Tài khoản mẫu

Tất cả tài khoản đang hoạt động dùng chung mật khẩu **`HrmDemo@2026`**:

| Email | Vai trò | Tầng OSA / Phạm vi | Ghi chú |
|---|---|---|---|
| `an.lv@congty.vn` | `DEV` (999) | Toàn hệ thống (`cty`) | Quyền cao nhất & xem Audit Log |
| `huong.nt@congty.vn` | `HR_ADMIN` (85) | Toàn công ty (`cty`) | Quản trị nhân sự/tài khoản (trừ `DEV`) |
| `quan.tm@congty.vn` | `MANAGER` (50) | Tầng 1 · Nhánh `cty.kd` | Khối Kinh doanh (B2B, SME, CSKH) |
| `thang.vd@congty.vn` | `MANAGER` (50) | Tầng 1 · Nhánh `cty.kt` | Phòng Kỹ thuật |
| `ha.nt@congty.vn` | `EMPLOYEE` (10) | Tầng 2 · `cty.kd.b2b` | Team Lead B2B (`employee.view`, `report.viewTeam`), PM `PRJ-01` |
| `nam.dh@congty.vn` | `EMPLOYEE` (10) | Tầng 3 · `cty.kd.b2b` | NV tuyến dưới (ẩn `/employees`, mặc định vào `/performance`) |
| `huy.tg@congty.vn` | `PENDING` | Tầng 3 · `cty.kd.b2b` | Mật khẩu tạm: `TempHrm@2026x` (test kích hoạt `07B` → `/performance`) |
| `khanh.nv@congty.vn` | `LOCKED` | Tầng 3 · `cty.kd.b2b` | Test trạng thái khóa tài khoản (`423`) |

## Chuyển sang Backend thật

1. Xóa thư mục `hrm-mock/`.
2. **Dev**: tạo `hrm-web/.env.local` với `VITE_PROXY_TARGET=http://<backend>:<port>`.
3. **Production**: build `npm run build` trong `hrm-web/`, copy `public/config.example.js` thành `dist/config.js` rồi điền `API_BASE` & `TURNSTILE_SITEKEY` trên server — không cần sửa `src/`.

Đọc thêm [hrm-web/agent_rule/AGENTS.md](hrm-web/agent_rule/AGENTS.md) trước khi chỉnh sửa code.
