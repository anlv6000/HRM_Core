# DESIGN.md — Giao diện HRM Core

Toàn bộ style trong **1 file**: `src/styles/app.css`. Không dùng thư viện UI, không CSS-in-JS.

## Màu (biến CSS ở `:root`)

| Biến | Dùng cho |
|---|---|
| `--navy-900/800/700` | Thanh bên, nền màn đăng nhập |
| `--blue-600` | Nút chính, mục đang chọn, liên kết |
| `--green` / `--green-bg` | Đã nộp báo cáo, hoàn thành, hoạt động |
| `--red` / `--red-bg` | Chưa nộp, quá hạn, rủi ro, đã khóa, lỗi |
| `--amber` / `--amber-bg` | Chờ kích hoạt, cảnh báo, mật khẩu tạm |
| `--gray` / `--gray-bg` | Nghỉ phép, lưu trữ, trung tính |

Quy ước báo cáo ngày: **xanh = đã nộp, đỏ = chưa nộp, xám = nghỉ phép**. Không dùng màu khác cho ý nghĩa này.

Nhãn & màu của mọi trạng thái nằm ở `src/lib/enums.ts` — muốn đổi chữ hiển thị, sửa ở đó.

## Chữ

Font Be Vietnam Pro, đóng gói kèm app qua `@fontsource/be-vietnam-pro` (không gọi Google Fonts — server nội bộ có thể không ra Internet). Cỡ chữ gốc 14px; tiêu đề trang 20px; nhãn phụ 12px.

## Thành phần có sẵn (`components/ui.tsx`, `components/widgets.tsx`)

`Button`, `Field`, `Segmented`, `Tabs`, `Badge`, `Dot`, `Avatar`, `ProgressBar`, `KpiCard`, `LoadState`, `Pagination`, `Modal`, `Drawer`, `ConfirmDialog`, `Icon`;
`ReportBadge`, `EmpStatusBadge`, `AccStatusBadge`, `RoleBadge`, `ProjectStatusBadge`, `TaskStatusBadge`, `PriorityBadge`, `ReportLegend`, `DateFilterVN`, `TaskStatusMenu`, `TempPasswordBox`, `TurnstileBox`.

Cần cái mới: thêm vào 2 file trên, giữ nguyên tắc "chỉ nhận props".

## Mẫu màn hình

- Đầu trang: `.page-head` (tiêu đề + mô tả + nút chính bên phải).
- Hàng KPI: `.kpis` gồm các `KpiCard`.
- Bộ lọc: 1 `.card.card-pad.row` ngay trên nội dung.
- Danh sách/bảng: trong `.card`; bọc bằng `LoadState` để có sẵn loading / lỗi / rỗng.
- Chi tiết 1 đối tượng: `Drawer` bên phải. Tạo mới / thao tác nhanh: `Modal`.
- Thao tác nguy hiểm (xóa, cấp lại MK, gỡ thành viên): luôn qua `ConfirmDialog`.

## Responsive

≤ 1100px: bố cục 2 cột thành 1 cột. ≤ 860px: thanh bên thành thanh ngang, màn đăng nhập bỏ cột trái.

## Phần lấy từ Figma (chỉ những chỗ này)

Figma dùng làm tham khảo, không bám toàn bộ. Chỉ 2 chỗ lấy theo Figma:

- **Tháp OSA (02A)**: thẻ người có hộp message bên dưới (vàng = message báo cáo, đỏ = chưa nộp / đã nghỉ, xám = nghỉ phép), chấm trạng thái + chip số cấp dưới ở góc, đường nối Tầng 1 → Tầng 2.
- **03A**: cột trái là danh sách thẻ khối lượng (tên, "N trễ", "N task", thanh tiến độ); cột phải là thẻ task với nhãn trạng thái bấm-để-đổi (`TaskStatusMenu`). Hai cột tự cuộn, không kéo dài trang.

Phần còn lại giữ thiết kế hiện tại. Không thêm các nút/chức năng trùng lặp có trong Figma (ví dụ "+ Thêm Task" thứ hai, ô nhập mật khẩu tạm, nút Google).
