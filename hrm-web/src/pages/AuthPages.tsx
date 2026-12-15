// 01A Đăng nhập · 07B Kích hoạt tài khoản (đổi mật khẩu tạm lần đầu).
// Không có đăng ký, không có đăng nhập Google: tài khoản do DEV/HR_ADMIN cấp.
import { useCallback, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ApiError } from "@/api/client";
import { Button, Field, Icon, PasswordInput } from "@/components/ui";
import { TurnstileBox } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { errorText } from "@/contexts/ToastContext";
import { useAction } from "@/lib/hooks";

function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="auth-wrap">
      <div className="auth-side">
        <div className="brand" style={{ padding: 0 }}><span className="brand-logo">HR</span> HRM Core</div>
        <div>
          <h2>Quản lý nhân sự, dự án và báo cáo ngày trong một nơi.</h2>
          <p style={{ color: "#94a3b8", maxWidth: 420 }}>Tài khoản do bộ phận Nhân sự cấp. Quên mật khẩu, vui lòng liên hệ HR hoặc quản trị hệ thống.</p>
        </div>
        <div className="small" style={{ color: "#64748b" }}>Bảo vệ bởi Cloudflare Tunnel & Turnstile</div>
      </div>
      <div className="auth-form"><div className="auth-card">{children}</div></div>
    </div>
  );
}

const LOGIN_MSG: Record<string, string> = {
  INVALID_CREDENTIALS: "Email hoặc mật khẩu không đúng.",
  ACCOUNT_LOCKED: "Tài khoản đã bị khóa. Liên hệ HR hoặc quản trị hệ thống.",
  TEMP_PASSWORD_EXPIRED: "Mật khẩu tạm đã hết hạn. Liên hệ HR để được cấp lại.",
};

export function LoginPage() {
  const { status, login } = useAuth();
  const nav = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/employees";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const onToken = useCallback((t: string | null) => setToken(t), []);

  if (status === "authed") return <Navigate to={from} replace />;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    run(async () => {
      try {
        const r = await login(email.trim(), password, token ?? "");
        if (r.kind === "activate") nav("/activate", { replace: true, state: { activationToken: r.activationToken, email: email.trim() } });
        else nav(from, { replace: true });
      } catch (err) {
        setError(err instanceof ApiError ? LOGIN_MSG[err.errorCode] ?? err.message : errorText(err));
        setResetKey((k) => k + 1); // token Turnstile chỉ dùng 1 lần
      }
    });
  };

  return (
    <AuthLayout>
      <form className="stack" onSubmit={submit}>
        <div><h1>Đăng nhập</h1><div className="muted">Dùng email công ty được cấp.</div></div>
        {error && <div className="note err">{error}</div>}
        <Field label="Email" required>
          <input className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@congty.vn" required autoFocus />
        </Field>
        <Field label="Mật khẩu" required>
          <PasswordInput autoComplete="current-password" value={password} onChange={setPassword} />
        </Field>
        <TurnstileBox onToken={onToken} resetKey={resetKey} />
        <Button variant="primary" type="submit" busy={busy} disabled={!token || !email || !password}>Đăng nhập</Button>
        <div className="small muted row"><Icon name="key" size={14} /> Quên mật khẩu? Liên hệ HR để được cấp lại mật khẩu tạm.</div>
      </form>
    </AuthLayout>
  );
}

/** Luật mật khẩu mạnh — khớp backend: ≥12 ký tự, có chữ hoa, chữ số, ký tự đặc biệt. */
export const PW_RULES: { label: string; test: (s: string) => boolean }[] = [
  { label: "Ít nhất 12 ký tự", test: (s) => s.length >= 12 },
  { label: "Có chữ in hoa", test: (s) => /[A-Z]/.test(s) },
  { label: "Có chữ số", test: (s) => /\d/.test(s) },
  { label: "Có ký tự đặc biệt", test: (s) => /[^A-Za-z0-9]/.test(s) },
];
export function PasswordRules({ value }: { value: string }) {
  return (
    <div className="pw-rules">
      {PW_RULES.map((r) => <span key={r.label} className={r.test(value) ? "ok" : "no"}>{r.test(value) ? "✓" : "○"} {r.label}</span>)}
    </div>
  );
}

export function ActivatePage() {
  const { activate } = useAuth();
  const nav = useNavigate();
  const st = useLocation().state as { activationToken?: string; email?: string } | null;
  const [temp, setTemp] = useState("");
  const [pw, setPw] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  // activationToken chỉ nằm trong RAM (state điều hướng), sống 10 phút. F5 mất → đăng nhập lại.
  if (!st?.activationToken) return <Navigate to="/login" replace />;
  const valid = PW_RULES.every((r) => r.test(pw)) && pw === confirm && !!temp;

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    run(async () => {
      try {
        await activate(st.activationToken!, temp, pw, confirm);
        nav("/employees", { replace: true });
      } catch (err) {
        if (err instanceof ApiError && err.status === 401 && err.errorCode === "UNAUTHENTICATED") { nav("/login", { replace: true }); return; }
        setError(errorText(err));
      }
    });
  };

  return (
    <AuthLayout>
      <form className="stack" onSubmit={submit}>
        <div><h1>Kích hoạt tài khoản</h1><div className="muted">{st.email} · Đặt mật khẩu mới để bắt đầu sử dụng.</div></div>
        <div className="note">Phiên kích hoạt có hiệu lực 10 phút. Nhập lại mật khẩu tạm HR đã gửi cho bạn.</div>
        {error && <div className="note err">{error}</div>}
        <Field label="Mật khẩu tạm" required><PasswordInput autoComplete="current-password" value={temp} onChange={setTemp} /></Field>
        <Field label="Mật khẩu mới" required><PasswordInput autoComplete="new-password" value={pw} onChange={setPw} /></Field>
        <PasswordRules value={pw} />
        <Field label="Nhập lại mật khẩu mới" required error={confirm && confirm !== pw ? "Mật khẩu nhập lại chưa khớp." : null}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={setConfirm} />
        </Field>
        <Button variant="primary" type="submit" busy={busy} disabled={!valid}>Kích hoạt & đăng nhập</Button>
        <Button variant="ghost" onClick={() => nav("/login", { replace: true })}>Quay lại đăng nhập</Button>
      </form>
    </AuthLayout>
  );
}
