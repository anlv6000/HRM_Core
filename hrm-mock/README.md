# hrm-mock — Server API giả cho HRM Core (đặc tả v1.4)

Server giả, chạy độc lập, trả dữ liệu đúng hình dạng trong `HRM_Core_API_Specification_v1.4.xlsx`.
Dùng cho 2 việc:

1. **Frontend dev**: `hrm-web` gọi `/api/v1/...` như backend thật (Vite proxy sang cổng 4010). FE không chứa dòng mock nào.
2. **Backend dev**: tài liệu chạy được — mở `src/routes/*.ts` để thấy chính xác luật phân quyền, mã lỗi, hình dạng JSON mà FE đang dựa vào.

Khi backend thật xong: **xóa nguyên thư mục `hrm-mock/`**, đổi `VITE_PROXY_TARGET` (dev) hoặc `API_BASE` trong `config.js` (prod). Không phải sửa gì trong `hrm-web/src`.

## Chạy

```bash
npm install
npm start            # http://localhost:4010/api/v1
npm run dev          # tự khởi động lại khi sửa code
npm run typecheck
```

Yêu cầu Node ≥ 20. Dữ liệu nằm trong RAM, sinh cố định (seed) mỗi lần khởi động; ngày "hôm nay" theo giờ Việt Nam.

## Tài khoản mẫu

| Email | Mật khẩu | Vai trò | Ghi chú |
|---|---|---|---|
| an.lv@congty.vn | HrmDemo@2026 | DEV (999) | Toàn hệ thống |
| huong.nt@congty.vn | HrmDemo@2026 | HR_ADMIN (85) | Toàn công ty |
| quan.tm@congty.vn | HrmDemo@2026 | MANAGER (50) | Nhánh `cty.kd` (Khối Kinh doanh) |
| thang.vd@congty.vn | HrmDemo@2026 | MANAGER (50) | Nhánh `cty.kt` |
| ha.nt@congty.vn | HrmDemo@2026 | EMPLOYEE (10) | PM dự án PRJ-01 |
| nam.dh@congty.vn | HrmDemo@2026 | EMPLOYEE (10) | Nhân viên B2B |
| huy.tg@congty.vn | TempHrm@2026x | PENDING | Mật khẩu tạm → luồng kích hoạt 07B |
| khanh.nv@congty.vn | HrmDemo@2026 | LOCKED | Đăng nhập đúng MK → 423 |

Turnstile: mock chấp nhận mọi `turnstileToken` khác rỗng.

## Endpoint riêng của mock (backend thật KHÔNG cần làm)

- `POST /api/v1/__mock/reset` — nạp lại dữ liệu ban đầu.
- `GET  /api/v1/__mock/accounts` — danh sách tài khoản mẫu (tiện khi test bằng curl/Postman).

## Danh sách 36 API đã giả lập

| Luồng | API |
|---|---|
| 1 Xác thực | 01 `POST /auth/login` · 03 `POST /auth/activate-password` · 04 `POST /auth/refresh` · 05 `POST /auth/logout` · 31 `GET /me` |
| 2 Nhân sự | 06 `GET /departments` · 32 `GET /employees/search` · 07 `GET /employees/osa-pyramid` · 08 `GET /employees/:id` · 09 `POST /employees` · 10 `PATCH /employees/:id` · 11 `POST /employees/:id/reset-password` |
| 3 Dự án | 12 `GET /projects` · 13 `POST /projects` · 14 `GET /projects/:id` · 15 `PATCH /projects/:id` · 16 `POST /projects/:id/members` · 33 `DELETE /projects/:id/members/:employeeId` |
| 4 Hiệu suất | 17 `GET /performance/summary` · 18 `GET /tasks` · 19 `POST /tasks` · 20 `PATCH /tasks/:id/status` · 34 `PATCH /tasks/:id` · 35 `DELETE /tasks/:id` |
| 5 Báo cáo | 21 `GET /daily-reports` · 36 `GET /daily-reports/me` · 22 `POST /daily-reports` |
| 6 Tài khoản | 23 `GET /accounts` · 24 `POST /accounts` · 25 `PATCH /accounts/:id` · 26 `GET /admin/audit-logs` |
| 7 Cá nhân | 27 `GET /me/profile` · 28 `PATCH /me/profile` · 29 `POST /me/change-password` · 30 `DELETE /me/sessions/:sessionId` · 37 `GET /search` |

Mỗi file trong `src/routes/` ghi số API ở đầu từng handler.

## Bố cục mã

```
src/
  server.ts        # node:http, cổng 4010
  http.ts          # router tí hon, wrapper {success,data,meta}, xác thực Bearer, ghi audit
  db.ts            # kiểu dữ liệu + seed (7 phòng ban, ~45 nhân sự, 5 dự án, task, báo cáo 10 ngày)
  rules.ts         # TOÀN BỘ luật phân quyền (scope, rank, PM, ...) — backend nên đối chiếu file này
  util.ts          # ngày giờ VN, sinh mật khẩu tạm, phân trang
  routes/*.ts      # handler theo luồng
```

## Điểm backend cần lưu ý (mock làm đơn giản hơn thật)

- **Mật khẩu**: mock lưu plain text. Backend thật: Argon2id; mật khẩu tạm chỉ trả 1 lần trong response của DEV/HR_ADMIN.
- **Cookie refresh `hrm_rt`**: mock bỏ `Secure` để chạy http://localhost. Thật: `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`.
- **Refresh rotation + phát hiện dùng lại**: mock có làm (dùng lại refresh cũ → thu hồi cả phiên). Backend nên giữ hành vi này.
- **Audit log**: mock chỉ lưu mảng; thật cần hash chain chống sửa.
- **Rate limit**: mock chỉ đếm 5 lần sai MK/tài khoản. Thật cần thêm giới hạn theo IP ở Cloudflare/backend.
- **Trường đề xuất thêm**: API-08 trả thêm `chainNames` (tên tương ứng `chainOfCommand`) để FE vẽ breadcrumb cấp quản lý mà không gọi thêm API. Nếu backend không muốn thêm, FE vẫn chạy (chỉ ẩn breadcrumb).
- **Trường tính toán** (không lưu DB): `displayStatus` (AT_RISK của dự án, OVERDUE của task), `progressPct`, `canEdit`, `canSetStatus`, `canAdmin`, `isPm`, `editable`. FE dựa vào các cờ này để ẩn/hiện nút, nhưng **backend vẫn phải tự kiểm tra quyền** ở mỗi request ghi.
- Độ trễ giả 120–300 ms mỗi request để FE thấy trạng thái loading.
