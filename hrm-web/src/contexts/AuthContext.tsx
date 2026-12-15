// Trạng thái đăng nhập. Trang dùng: const { me, login, logout } = useAuth();
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { refreshAccessToken, setAccessToken, setSessionExpiredHandler } from "@/api/client";
import { authApi } from "@/api/services";
import type { Me } from "@/types/api";
import { useToast } from "./ToastContext";

type Status = "loading" | "guest" | "authed";
type LoginOutcome = { kind: "ok" } | { kind: "activate"; activationToken: string };

interface AuthApi {
  status: Status;
  me: Me | null;
  login: (email: string, password: string, turnstileToken: string) => Promise<LoginOutcome>;
  activate: (activationToken: string, tempPassword: string, newPassword: string, confirmPassword: string) => Promise<void>;
  logout: () => Promise<void>;
  reloadMe: () => Promise<void>;
}
const Ctx = createContext<AuthApi | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>("loading");
  const [me, setMe] = useState<Me | null>(null);

  const loadMe = useCallback(async () => {
    const m = await authApi.me();
    setMe(m);
    setStatus("authed");
  }, []);

  // Mở trang: thử lấy access token mới từ cookie refresh (người dùng F5 vẫn còn đăng nhập).
  useEffect(() => {
    setSessionExpiredHandler(() => {
      setMe(null);
      setStatus("guest");
      toast.info("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    });
    refreshAccessToken().then((ok) => (ok ? loadMe().catch(() => setStatus("guest")) : setStatus("guest")));
  }, [loadMe, toast]);

  const login = useCallback<AuthApi["login"]>(async (email, password, turnstileToken) => {
    const r = await authApi.login({ email, password, turnstileToken });
    if (r.requirePasswordChange && r.activationToken) return { kind: "activate", activationToken: r.activationToken };
    setAccessToken(r.accessToken ?? null);
    await loadMe();
    return { kind: "ok" };
  }, [loadMe]);

  const activate = useCallback<AuthApi["activate"]>(async (token, tempPassword, newPassword, confirmPassword) => {
    const r = await authApi.activate(token, { tempPassword, newPassword, confirmPassword });
    setAccessToken(r.accessToken ?? null);
    await loadMe();
  }, [loadMe]);

  const logout = useCallback(async () => {
    await authApi.logout().catch(() => undefined);
    setAccessToken(null);
    setMe(null);
    setStatus("guest");
  }, []);

  const value = useMemo(() => ({ status, me, login, activate, logout, reloadMe: loadMe }), [status, me, login, activate, logout, loadMe]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth phải nằm trong <AuthProvider>");
  return v;
}
