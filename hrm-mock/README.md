# hrm-mock — Server API giả cho HRM Core (đặc tả v1.4 — 38 API)

Server giả, chạy độc lập, trả dữ liệu đúng hình dạng trong `../docs/HRM_Core_API_Specification_v1.4.xlsx`.
Dùng cho 2 việc:

1. **Frontend dev**: `hrm-web` (:8089) gọi `/api/v1/...` như backend thật (Vite proxy sang cổng 4010). FE không chứa dòng mock nào.
2. **Backend dev**: tài liệu chạy được — mở `src/rules.ts` và `src/routes/*.ts` để thấy chính xác luật phân quyền, mã lỗi, hình dạng JSON mà FE đang dựa vào.

Khi backend thật xong: **xóa nguyên thư mục `hrm-mock/`**, đổi `VITE_PROXY_TARGET` (dev) hoặc `API_BASE` trong `dist/config.js` (prod). Không phải sửa gì trong `hrm-web/src`.

## Chạy

```bash
npm install
npm start            # http://localhost:4010/api/v1
npm run dev          # tự khởi động lại khi sửa code
npm run typecheck
```

Yêu cầu Node ≥ 20. Dữ liệu nằm trong RAM, sinh cố định (seed) mỗi lần khởi động; ngày "hôm nay" theo giờ Việt Nam (`Asia/Ho_Chi_Minh`).

## Tài khoản mẫu

| Email | Mật khẩu | Vai trò | Tầng OSA / Phạm vi | Ghi chú |
|---|---|---|---|---|
| an.lv@congty.vn | HrmDemo@2026 | DEV (999) | Toàn hệ thống (`cty`) | Xem Audit Log & mọi phân hệ |
| huong.nt@congty.vn | HrmDemo@2026 | HR_ADMIN (85) | Tầng 1 · Toàn công ty (`cty`) | Quản trị (trừ sửa/cấp MK `DEV`) |
| quan.tm@congty.vn | HrmDemo@2026 | MANAGER (50) | Tầng 1 · Nhánh `cty.kd` | Khối Kinh doanh |
| thang.vd@congty.vn | HrmDemo@2026 | MANAGER (50) | Tầng 1 · Nhánh `cty.kt` | Phòng Kỹ thuật |
| ha.nt@congty.vn | HrmDemo@2026 | EMPLOYEE (10) | Tầng 2 · `cty.kd.b2b` | Team Lead B2B (`employee.view`, `report.viewTeam`), PM `PRJ-01` |
| nam.dh@congty.vn | HrmDemo@2026 | EMPLOYEE (10) | Tầng 3 · `cty.kd.b2b` | NV tuyến dưới (ẩn `/employees`, chỉ xem dự án tham gia & BC cá nhân) |
| huy.tg@congty.vn | TempHrm@2026x | PENDING | Tầng 3 · `cty.kd.b2b` | Mật khẩu tạm → luồng kích hoạt `07B` |
| khanh.nv@congty.vn | HrmDemo@2026 | LOCKED | Tầng 3 · `cty.kd.b2b` | Đăng nhập đúng MK → `423` |

Turnstile: mock chấp nhận mọi `turnstileToken` khác rỗng.

## Endpoint riêng của mock (backend thật KHÔNG cần làm)

- `POST /api/v1/__mock/reset` — nạp lại dữ liệu ban đầu.
- `GET  /api/v1/__mock/accounts` — danh sách tài khoản mẫu (tiện khi test bằng curl/Postman).

## Danh sách 38 API đã giả lập

| Luồng | API |
|---|---|
| 1 Xác thực | 01 `POST /auth/login` · 03 `POST /auth/activate-password` · 04 `POST /auth/refresh` · 05 `POST /auth/logout` · 31 `GET /me` |
| 2 Nhân sự | 06 `GET /departments` · 32 `GET /employees/search` · 07 `GET /employees/osa-pyramid` · 08 `GET /employees/:id` · **38** `GET /employees/next-code` · 09 `POST /employees` · 10 `PATCH /employees/:id` · 11 `POST /employees/:id/reset-password` |
| 3 Dự án | 12 `GET /projects` · **39** `GET /projects/next-code` · 13 `POST /projects` · 14 `GET /projects/:id` · 15 `PATCH /projects/:id` · 16 `POST /projects/:id/members` · 33 `DELETE /projects/:id/members/:employeeId` |
| 4 Hiệu suất | 17 `GET /performance/summary` · 18 `GET /tasks` · 19 `POST /tasks` · 20 `PATCH /tasks/:id/status` · 34 `PATCH /tasks/:id` · 35 `DELETE /tasks/:id` |
| 5 Báo cáo | 21 `GET /daily-reports` · 36 `GET /daily-reports/me` · 22 `POST /daily-reports` |
| 6 Tài khoản | 23 `GET /accounts` · 24 `POST /accounts` · 25 `PATCH /accounts/:id` · 26 `GET /admin/audit-logs` |
| 7 Cá nhân | 27 `GET /me/profile` · 28 `PATCH /me/profile` · 29 `POST /me/change-password` · 30 `DELETE /me/sessions/:sessionId` · 37 `GET /search` |

Mỗi file trong `src/routes/` ghi số API ở đầu từng handler (tổng 40 route gồm 38 API đặc tả + 2 route `/__mock/*`).

## Bố cục mã

```text
src/
  server.ts        # node:http, cổng 4010
  http.ts          # router tí hon, wrapper {success,data,meta}, xác thực Bearer, ghi audit
  db.ts            # kiểu dữ liệu + seed (7 phòng ban, ~45 nhân sự, 5 dự án, task, báo cáo 10 ngày)
  rules.ts         # TOÀN BỘ luật phân quyền (scope, rank, PM, tầng OSA, tuyến quản lý) — backend đối chiếu file này
  util.ts          # ngày giờ VN, sinh mật khẩu tạm, phân trang
  routes/*.ts      # handler theo luồng
```

## Điểm backend cần lưu ý (mock làm đơn giản hơn thật)

- **Mật khẩu**: mock lưu plain text. Backend thật: Argon2id; mật khẩu tạm chỉ trả 1 lần trong response của DEV/HR_ADMIN.
- **Cookie refresh `hrm_rt`**: mock bỏ `Secure` để chạy `http://localhost`. Thật: `HttpOnly; Secure; SameSite=Lax; Path=/api/v1/auth`.
- **Refresh rotation + phát hiện dùng lại**: mock có làm (dùng lại refresh cũ → thu hồi cả phiên). Backend giữ đúng hành vi này.
- **Audit log**: mock chỉ lưu mảng; thật cần append-only + chuỗi hash SHA-256 + `pg_advisory_xact_lock`.
- **Rate limit**: mock chỉ đếm 5 lần sai MK/tài khoản (tách riêng login và đổi MK). Thật cần thêm giới hạn theo IP ở Cloudflare/backend.
- **Sinh mã tự tăng (API-38, API-39, API-09, API-13)**: API-38/39 chỉ để xem trước trên modal; server thật phải tự sinh mã chính thức trong transaction (kèm sequence/lock) ở `POST /employees` và `POST /projects`.
- **Phân quyền tầng OSA & tuyến quản lý**:
  - `employee.view`: ẩn `/employees` và chặn `403` ở `API-07`/`API-08` (trừ chính mình) với `EMPLOYEE` tầng 3.
  - `report.viewTeam`: cấp cho `DEV`/`HR_ADMIN`/`MANAGER` và `EMPLOYEE` có cấp dưới trực tiếp (`manager_id`); `API-21` hỗ trợ `?scope=SUBORDINATES&employeeId=` và trả thêm `managedEmployees`.
  - Dự án (`API-12`/`API-14`): `EMPLOYEE` chỉ xem dự án mình tham gia (`project_members`); `API-16` cho phép `MANAGER` thêm mọi nhân sự thuộc `scope_dept_path` vào dự án con.
  - Giao lại Task sau `API-33`: `canEditTask` không ràng buộc `isMember` vào người nhận cũ, nhưng `API-34` luôn bắt người nhận sau khi sửa (`b.assigneeId ?? t.assigneeId`) phải thuộc `project_members` (`409 NOT_MEMBER`).
- **Quy ước số liệu & trường tùy chọn**:
  - `API-17`: `total = done + inProgress + overdue` (`inProgress` KHÔNG gồm task quá hạn, khớp `API-18`).
  - `API-08`: trả thêm `chainNames?: string[]` (tên tương ứng `chainOfCommand`) để vẽ breadcrumb; nếu backend không trả thì FE tự ẩn.
  - **Trường tính toán** (không lưu DB): `displayStatus` (`AT_RISK`, `OVERDUE`), `progressPct`, `canEdit`, `canSetStatus`, `canAdmin`, `isPm`, `editable`. Backend vẫn phải tự kiểm tra quyền ở mỗi request ghi.
- **Cảnh báo thêm cho BE thật**: nên gọi `canSeeDept` trả `403` ở `API-12/17/21` khi truyền `deptId` ngoài scope, và chặn vòng lặp gián tiếp `manager_id` (`A → B → A`) ở `API-10`.
- Độ trễ giả 120–300 ms mỗi request để FE thấy trạng thái loading.
