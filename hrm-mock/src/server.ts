// Điểm vào server giả. Chạy: npm start  →  http://localhost:4010/api/v1/...
import { createServer } from "node:http";
import { seed } from "./db.ts";
import { handle, listRoutes } from "./http.ts";
import "./routes/auth.ts";
import "./routes/common.ts";
import "./routes/employees.ts";
import "./routes/projects.ts";
import "./routes/tasks.ts";
import "./routes/reports.ts";
import "./routes/accounts.ts";
import "./routes/profile.ts";

const PORT = Number(process.env.PORT) || 4010;
seed();
createServer(handle).listen(PORT, () => {
  console.log(`HRM mock API (đặc tả v1.4) chạy tại http://localhost:${PORT}/api/v1 — ${listRoutes().length} route`);
  console.log("Tài khoản mẫu: GET /api/v1/__mock/accounts  •  Nạp lại dữ liệu: POST /api/v1/__mock/reset");
});
