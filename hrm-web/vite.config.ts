import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath, URL } from "node:url";

// Dev: mọi request /api được chuyển sang backend (mặc định là hrm-mock ở cổng 4010).
// Khi có backend thật: tạo file .env.local với VITE_PROXY_TARGET=http://<máy-backend>:<cổng>
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    plugins: [react()],
    resolve: { alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) } },
    server: {
      port: 8089,
      proxy: { "/api": { target: env.VITE_PROXY_TARGET || "http://localhost:4010", changeOrigin: true } },
    },
  };
});
