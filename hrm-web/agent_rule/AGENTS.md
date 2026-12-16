# AGENTS.md — Luật làm việc với hrm-web

Đọc file này TRƯỚC khi sửa code (người hay AI đều vậy). Mục tiêu: người không chuyên web vẫn bảo trì được.

## 1. Dữ liệu chỉ đi 1 đường

```
config/index.ts → api/client.ts → api/services.ts → contexts/DataContext.tsx → pages/* → components/*
                                                   ↘ contexts/AuthContext.tsx (đăng nhập)
```

| Lớp | Được làm | Không được làm |
|---|---|---|
| `api/client.ts` | fetch, token, refresh, chuẩn hóa lỗi | biết gì về màn hình |
| `api/services.ts` | 1 dòng / 1 API, ghi số API theo Excel | cache, xử lý dữ liệu |
| `contexts/DataContext.tsx` | **cửa ngõ duy nhất**: cache, làm mới sau khi ghi | gọi `fetch` trực tiếp |
| `pages/*` | `useData()`, `useAuth()`, state của form, bộ lọc | import `api/*` |
| `components/*` | nhận props, vẽ | `useData()` (ngoại lệ duy nhất: `AppShell.tsx`) |

## 2. Thêm 1 API mới (4 bước)

1. `types/api.ts`: thêm kiểu response.
2. `api/services.ts`: thêm 1 dòng, ghi `// API-xx`.
3. `contexts/DataContext.tsx`: đọc → bọc `cached("nhóm", tham_số, ...)`; ghi → bọc `ghi("sựKiện", ...)`.
4. Ghi xong mà màn khác phải đổi theo → thêm nhóm vào bảng `LAM_MOI_SAU_KHI`.

## 3. Cache — nhớ 3 điều

- Đọc dữ liệu trong trang luôn kèm `data.ver.<nhóm>` vào deps của `useAsync`, để khi cache bị xóa trang tự tải lại:
  `useAsync(() => data.projects.list(q), [q.status, data.ver.projects])`
- Không cache: tìm kiếm, nhật ký kiểm toán, xác thực.
- Đổi người dùng / đăng xuất → cache tự xóa sạch. Quay lại tab sau > 60 giây → tháp OSA, báo cáo, task tự làm mới.

## 4. Quyền

- Ẩn/hiện nút theo `can(me, "quyền")` (lấy từ `GET /me`) hoặc theo cờ server trả về (`canEdit`, `canSetStatus`, `isPm`…).
- **Không** tự suy luật quyền ở FE (ví dụ so rank). Backend là nơi quyết định; FE chỉ phản ánh.
- Không hiển thị mật khẩu tạm ở đâu ngoài `TempPasswordModal`, và chỉ 1 lần.

## 5. Luật nghiệp vụ đã chốt (đừng "sửa giúp")

- Không có tự đăng ký, không có đăng nhập Google. Quên mật khẩu → HR/DEV cấp lại.
- Chỉ DEV/HR_ADMIN thấy & cấp mật khẩu tạm. MANAGER tạo nhân sự → tài khoản PENDING.
- Báo cáo ngày chỉ nộp/sửa **trong ngày hôm nay**. Ngày cũ chỉ xem.
- Nhân viên không thấy bảng xếp hạng hiệu suất.
- Nhân sự tuyến dưới (`EMPLOYEE` tầng 3) không thấy menu và không có quyền truy cập trang Nhân sự & báo cáo (`02A/02B`, quyền `employee.view`); đăng nhập mặc định vào `/performance`.
- Phân quyền xem dự án: `EMPLOYEE` chỉ xem dự án mình tham gia (thành viên/PM); `MANAGER` xem dự án thuộc nhánh quản lý (và dự án mình tham gia); `DEV`/`HR_ADMIN` xem toàn bộ.
- Phân quyền xem báo cáo ngày (`06A`): nhân viên thường chỉ xem/nộp báo cáo của chính mình; quản lý trực tiếp (Team Lead có cấp dưới theo `managerId`) xem bản thân + nhân sự dưới quyền (kèm tab **Nhân sự quản lý** & lọc theo tên nhân sự); `MANAGER` xem toàn bộ nhánh quản lý + tuyến dưới (kéo quyền lên trên); `DEV`/`HR_ADMIN` xem toàn bộ.
- Task chỉ có IN_PROGRESS / DONE (OVERDUE do server tính). Dự án ACTIVE / COMPLETED / ARCHIVED (AT_RISK do server tính).

## 6. Bộ lọc nằm trên URL

Dùng `useUrlFilters({...mặcĐịnh})` — F5 không mất bộ lọc, gửi link cho đồng nghiệp thấy đúng màn.

## 7. Trước khi gửi code

```bash
npm run typecheck   # phải sạch
npm run build
```
Chạy cùng `hrm-mock`, đăng nhập thử ít nhất 1 tài khoản MANAGER và 1 EMPLOYEE.

## 8. Khi có backend thật

Xóa thư mục `../hrm-mock`. Dev: tạo `.env.local` với `VITE_PROXY_TARGET=...`. Prod: sửa `public/config.js` trên server. Không sửa `src/`.
Nếu backend đổi hình dạng response: sửa `types/api.ts` trước, `npm run typecheck` sẽ chỉ ra mọi chỗ cần sửa.
