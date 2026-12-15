// Mẫu cấu hình lúc chạy của HRM Core. Copy thành config.js trên server khi triển khai — KHÔNG commit config.js.
//   API_BASE           : đường dẫn API. Cùng domain qua Cloudflare Tunnel thì giữ "/api/v1".
//   TURNSTILE_SITEKEY  : site key Cloudflare Turnstile. Để trống = chế độ dev (bỏ qua captcha, chỉ dùng với hrm-mock).
window.__HRM_CONFIG__ = {
  API_BASE: "/api/v1",
  TURNSTILE_SITEKEY: "",
};
