// Cấu hình lúc chạy, đọc từ public/config.js (window.__HRM_CONFIG__). Thiếu thì dùng mặc định.
declare global {
  interface Window { __HRM_CONFIG__?: Partial<{ API_BASE: string; TURNSTILE_SITEKEY: string }> }
}
const raw = window.__HRM_CONFIG__ ?? {};

export const config = {
  API_BASE: (raw.API_BASE || "/api/v1").replace(/\/$/, ""),
  TURNSTILE_SITEKEY: raw.TURNSTILE_SITEKEY || "",
  /** true khi chưa có site key Turnstile → bỏ qua captcha (chỉ dùng khi chạy cùng hrm-mock). */
  get DEV_BYPASS_TURNSTILE() { return !this.TURNSTILE_SITEKEY; },
  TIMEZONE: "Asia/Ho_Chi_Minh",
  CACHE_TTL_MS: 60_000,
};
