// Tiện ích dùng chung cho server giả: lỗi chuẩn, ngày giờ VN, sinh ID/token.
import { randomBytes, randomUUID, createHash } from "node:crypto";

/** Lỗi nghiệp vụ → trả { success:false, errorCode, message } với HTTP status tương ứng. */
export class HttpError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}
export const fail = (status: number, code: string, message: string): never => {
  throw new HttpError(status, code, message);
};

export const uuid = () => randomUUID();
export const newToken = () => randomBytes(24).toString("base64url");
export const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Giờ hiện tại theo Asia/Ho_Chi_Minh (UTC+7, không có giờ mùa hè). */
const VN_OFFSET = 7 * 3600_000;
export const vnToday = () => new Date(Date.now() + VN_OFFSET).toISOString().slice(0, 10);
export const vnHour = () => new Date(Date.now() + VN_OFFSET).getUTCHours();
/** Thời điểm ISO 8601 có offset +07:00 — đúng quy ước sheet Quy_Uoc mục 6. */
export const isoVN = (ms = Date.now()) => new Date(ms + VN_OFFSET).toISOString().slice(0, 19) + "+07:00";

export function addDays(date: string, n: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
export const isDate = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

/** Luật mật khẩu: ≥ 12 ký tự, có chữ hoa, chữ số, ký tự đặc biệt. */
export const strongPassword = (p: unknown) =>
  typeof p === "string" && p.length >= 12 && /[A-Z]/.test(p) && /\d/.test(p) && /[^A-Za-z0-9]/.test(p);

/** Sinh mật khẩu tạm 16 ký tự đủ chuẩn. */
export function genTempPassword(): string {
  const pool = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
  const b = randomBytes(13);
  let s = "";
  for (const x of b) s += pool[x % pool.length];
  return "T" + s.slice(0, 11) + "@" + (b[0] % 10) + "x!";
}

/** Bỏ dấu tiếng Việt để tìm kiếm không phân biệt dấu. */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export function paginate<T>(items: T[], page = 1, limit = 20) {
  const p = Math.max(1, page), l = Math.min(100, Math.max(1, limit));
  const total = items.length;
  return {
    items: items.slice((p - 1) * l, p * l),
    meta: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) },
  };
}
