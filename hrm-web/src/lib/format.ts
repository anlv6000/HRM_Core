// Định dạng ngày giờ theo giờ Việt Nam. Server luôn trả ISO 8601 (+07:00) hoặc YYYY-MM-DD.
const TZ = "Asia/Ho_Chi_Minh";

/** Ngày hôm nay theo giờ VN, dạng YYYY-MM-DD (dùng cho bộ lọc, gửi API). */
export const todayVN = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date());
export const monthVN = () => todayVN().slice(0, 7);

export function addDays(date: string, n: number) {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "2026-12-15" → "15/12/2026" */
export const fmtDate = (d?: string | null) => (d ? `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : "—");

/** ISO → "08:42 15/12" (ngày khác năm thì kèm năm) */
export function fmtDateTime(iso?: string | null) {
  if (!iso) return "—";
  const p = new Intl.DateTimeFormat("vi-VN", { timeZone: TZ, hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit", year: "numeric", hour12: false })
    .formatToParts(new Date(iso)).reduce<Record<string, string>>((a, x) => ({ ...a, [x.type]: x.value }), {});
  return `${p.hour}:${p.minute} ${p.day}/${p.month}${p.year !== todayVN().slice(0, 4) ? "/" + p.year : ""}`;
}
export const fmtTime = (iso?: string | null) => (iso ? fmtDateTime(iso).split(" ")[0] : "—");

const WD = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"];
export const weekdayVN = (d: string) => WD[new Date(d + "T00:00:00Z").getUTCDay()];

/** "2026-12" → "Tháng 12/2026" */
export const fmtMonth = (m: string) => `Tháng ${Number(m.slice(5, 7))}/${m.slice(0, 4)}`;

/** Chữ cái đầu cho avatar: "Nguyễn Thu Hà" → "NH" */
export function initials(name: string) {
  const w = name.trim().split(/\s+/);
  return ((w[0]?.[0] ?? "") + (w.length > 1 ? w[w.length - 1][0] : "")).toUpperCase();
}

/** User-Agent → "Chrome trên Windows". Server lưu nguyên chuỗi; FE chỉ rút gọn để hiển thị. */
export function deviceLabel(ua: string) {
  const b = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Trình duyệt";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "";
  return os ? `${b} trên ${os}` : (ua.length > 40 ? b : ua || b);
}
