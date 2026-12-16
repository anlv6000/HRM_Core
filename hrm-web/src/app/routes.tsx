// Bản đồ màn hình. Mã màn (01A, 02A…) khớp Figma và file Excel API.
import type { ReactNode } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/contexts/AuthContext";
import { can, type Permission } from "@/lib/permissions";
import { AccountsPage } from "@/pages/AccountsPage";
import { ActivatePage, LoginPage } from "@/pages/AuthPages";
import { EmployeesPage } from "@/pages/EmployeesPage";
import { PerformancePage } from "@/pages/PerformancePage";
import { ProfilePage } from "@/pages/ProfilePage";
import { ProjectsPage } from "@/pages/ProjectsPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { ForbiddenPage, NotFoundPage, SplashPage } from "@/pages/SystemPages";

function RequireAuth({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const loc = useLocation();
  if (status === "loading") return <SplashPage />;
  if (status === "guest") return <Navigate to="/login" replace state={{ from: loc.pathname + loc.search }} />;
  return <>{children}</>;
}
function RequirePerm({ perm, children }: { perm: Permission; children: ReactNode }) {
  const { me } = useAuth();
  return can(me, perm) ? <>{children}</> : <ForbiddenPage />;
}
function HomeRedirect() {
  const { me } = useAuth();
  return <Navigate to={can(me, "employee.view") ? "/employees" : "/performance"} replace />;
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />               {/* 01A */}
      <Route path="/activate" element={<ActivatePage />} />         {/* 07B */}
      <Route element={<RequireAuth><AppShell /></RequireAuth>}>
        <Route index element={<HomeRedirect />} />
        <Route path="/employees" element={<RequirePerm perm="employee.view"><EmployeesPage /></RequirePerm>} /> {/* 02A + 02B/02C/02D */}
        <Route path="/performance" element={<PerformancePage />} /> {/* 03A + 03B */}
        <Route path="/projects" element={<ProjectsPage />} />       {/* 05A + 05B/05C */}
        <Route path="/reports" element={<ReportsPage />} />         {/* 06A + 06B */}
        <Route path="/accounts" element={<RequirePerm perm="account.manage"><AccountsPage /></RequirePerm>} /> {/* 04A + 04B */}
        <Route path="/profile" element={<ProfilePage />} />         {/* 07A */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
