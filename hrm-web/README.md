# hrm-web — Frontend HRM Core

React 18 + TypeScript + Vite. Không thư viện UI, không state manager: mọi dữ liệu đi qua `DataContext` (có cache).
Làm theo đặc tả `HRM_Core_API_Specification_v1.4.xlsx` (36 API, 7 luồng).

## Chạy thử (cùng server giả)

```bash
# cửa sổ 1
cd ../hrm-mock && npm install && npm start      # http://localhost:4010
# cửa sổ 2
npm install && npm run dev                       # http://localhost:5173
```

Đăng nhập: `quan.tm@congty.vn` / `HrmDemo@2026` (Quản lý). Các tài khoản khác: xem `../hrm-mock/README.md`.

## Cây thư mục

```
hrm-web/
├─ agent_rule/          AGENTS.md (luật code) · DESIGN.md (giao diện)  ← đọc trước khi sửa
├─ public/config.js     cấu hình lúc chạy (API_BASE, TURNSTILE_SITEKEY) — IT sửa khi triển khai
├─ index.html
├─ vite.config.ts       proxy /api → VITE_PROXY_TARGET (mặc định hrm-mock :4010)
└─ src/
   ├─ main.tsx
   ├─ app/              App.tsx (thứ tự Provider) · routes.tsx (bản đồ màn 01A…07B)
   ├─ config/           đọc window.__HRM_CONFIG__
   ├─ api/              client.ts (fetch + token + refresh) · services.ts (36 API, 1 dòng/API)
   ├─ types/api.ts      kiểu response, viết tay theo Excel
   ├─ contexts/         AuthContext · DataContext (cửa ngõ dữ liệu + cache) · dataCache · ToastContext
   ├─ lib/              hooks (useAsync, useUrlFilters…) · permissions · format (ngày VN) · enums (nhãn + màu)
   ├─ components/       ui.tsx · widgets.tsx · OsaPyramid.tsx · AppShell.tsx  (chỉ vẽ)
   ├─ pages/            1 file / 1 nhóm màn: Auth, Employees, Performance, Projects, Reports, Accounts, Profile
   └─ styles/app.css    toàn bộ CSS
```

## Màn hình ↔ API

| Màn | Route | API |
|---|---|---|
| 01A Đăng nhập | `/login` | 01, 31 |
| 07B Kích hoạt | `/activate` | 03 |
| 02A–02D Nhân sự & báo cáo | `/employees` | 06, 07, 08, 09, 10, 11, 32 |
| 03A–03B Hiệu suất & Task | `/performance` | 12, 14, 17, 18, 19, 20, 34, 35 |
| 05A–05C Dự án | `/projects` | 12–16, 33 |
| 06A–06B Báo cáo ngày | `/reports` | 21, 22, 36 |
| 04A–04B Tài khoản | `/accounts` | 11, 23–26 |
| 07A Hồ sơ | `/profile` | 27–30 |
| Tìm kiếm toàn cục | thanh trên | 37 |

## Bảo mật phía FE

- Access token chỉ ở RAM; refresh token là cookie HttpOnly do server đặt. F5 → tự refresh để giữ phiên.
- 401 → refresh 1 lần (gộp request đồng thời), hỏng tiếp → về màn đăng nhập.
- Turnstile: điền `TURNSTILE_SITEKEY` trong `public/config.js`. Để trống = chế độ dev (chỉ dùng với hrm-mock; backend thật phải từ chối token giả).
- Mật khẩu tạm chỉ hiện 1 lần trong hộp riêng, không lưu ở đâu.

## Triển khai

```bash
npm run build     # → dist/
```
Copy `dist/` lên máy chủ (cùng domain với API qua Cloudflare Tunnel), sửa `dist/config.js`. Web server cần trả `index.html` cho mọi đường dẫn không phải file (SPA fallback).

## Chuyển sang backend thật

1. Xóa `../hrm-mock`.
2. Dev: tạo `.env.local` → `VITE_PROXY_TARGET=http://<backend>:<cổng>`.
3. Backend khác hình dạng response → sửa `src/types/api.ts`, chạy `npm run typecheck`, sửa các chỗ báo lỗi.
