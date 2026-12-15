// 07A Hồ sơ cá nhân: thông tin, SĐT + message nhanh, đổi mật khẩu, phiên đăng nhập
import { useEffect, useState } from "react";
import { Avatar, Button, Field, LoadState, PasswordInput } from "@/components/ui";
import { AccStatusBadge, RoleBadge } from "@/components/widgets";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { deviceLabel, fmtDateTime } from "@/lib/format";
import { useAction, useAsync } from "@/lib/hooks";
import { PasswordRules, PW_RULES } from "./AuthPages";

export function ProfilePage() {
  const data = useData();
  const toast = useToast();
  const p = useAsync(() => data.profile.get(), [data.ver.profile]);
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const save = useAction();

  useEffect(() => { if (p.data) { setPhone(p.data.profile.phone ?? ""); setMsg(p.data.todayShortMsg ?? ""); } }, [p.data]);
  const pr = p.data?.profile;
  const dirty = !!p.data && (phone !== (pr?.phone ?? "") || msg !== p.data.todayShortMsg);

  const onSave = () => save.run(async () => {
    try { await data.profile.update({ phone: phone.trim(), todayShortMsg: msg.trim() }); toast.ok("Đã lưu."); } catch (e) { toast.err(e); }
  });
  const revoke = (id: string) => save.run(async () => {
    try { await data.profile.revokeSession(id); toast.ok("Đã thu hồi phiên."); } catch (e) { toast.err(e); }
  });

  return (
    <>
      <div className="page-head"><div><h1>Hồ sơ cá nhân</h1><div className="sub">Thông tin do HR quản lý; bạn sửa được số điện thoại, message nhanh và mật khẩu.</div></div></div>
      <LoadState loading={p.loading} error={p.error} empty={!p.data} onRetry={p.reload}>
        {pr && p.data && (
          <div className="split-wide">
            <div className="stack">
              <div className="card card-pad">
                <div className="row" style={{ gap: 12, marginBottom: 14 }}>
                  <Avatar name={pr.fullName} lg />
                  <div><h2>{pr.fullName}</h2><div className="muted small">{pr.jobTitle} · {pr.deptName}</div><div className="row" style={{ marginTop: 6 }}><RoleBadge r={pr.role} /><AccStatusBadge s={pr.status} /></div></div>
                </div>
                <dl className="kv">
                  <dt>Mã nhân viên</dt><dd>{pr.empCode}</dd>
                  <dt>Email</dt><dd>{pr.email}</dd>
                  <dt>Quản lý trực tiếp</dt><dd>{pr.managerName ?? "—"}</dd>
                  <dt>Phạm vi quyền</dt><dd>{pr.scopeLabel}</dd>
                </dl>
              </div>
              <div className="card card-pad stack">
                <h3>Liên hệ & message nhanh</h3>
                <Field label="Số điện thoại" hint="10–11 số, bắt đầu bằng 0"><input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" /></Field>
                <Field label="Message hôm nay" hint={`${msg.length}/120 · hiện dưới tên bạn trên Tháp OSA`} error={msg.length > 120 ? "Tối đa 120 ký tự." : null}>
                  <input className="input" value={msg} onChange={(e) => setMsg(e.target.value)} />
                </Field>
                <div><Button variant="primary" busy={save.busy} disabled={!dirty || msg.length > 120} onClick={onSave}>Lưu</Button></div>
              </div>
            </div>
            <div className="stack">
              <ChangePasswordCard />
              <div className="card">
                <div className="card-head"><h3>Phiên đăng nhập</h3></div>
                {p.data.sessions.map((s) => (
                  <div key={s.id} className="row" style={{ padding: "10px 16px", borderBottom: "1px solid var(--line)" }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div className="ellipsis small" title={s.device}><b>{deviceLabel(s.device)}</b></div>
                      <div className="small muted">{s.ip} · hoạt động {fmtDateTime(s.lastActiveAt)}</div>
                    </div>
                    {s.isCurrent ? <span className="badge tone-green">Phiên này</span> : <Button size="sm" variant="ghost" onClick={() => revoke(s.id)} disabled={save.busy}>Thu hồi</Button>}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </LoadState>
    </>
  );
}

function ChangePasswordCard() {
  const data = useData();
  const toast = useToast();
  const [v, setV] = useState({ currentPassword: "", newPassword: "", confirm: "", revokeOtherSessions: true });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const ok = v.currentPassword && PW_RULES.every((r) => r.test(v.newPassword)) && v.newPassword === v.confirm;

  const submit = () => run(async () => {
    setError(null);
    try {
      const r = await data.profile.changePassword({ currentPassword: v.currentPassword, newPassword: v.newPassword, revokeOtherSessions: v.revokeOtherSessions });
      toast.ok(r.revokedSessionsCount ? `Đã đổi mật khẩu, đăng xuất ${r.revokedSessionsCount} phiên khác.` : "Đã đổi mật khẩu.");
      setV({ currentPassword: "", newPassword: "", confirm: "", revokeOtherSessions: true });
    } catch (e) { setError(errorText(e)); }
  });

  return (
    <div className="card card-pad stack">
      <h3>Đổi mật khẩu</h3>
      {error && <div className="note err">{error}</div>}
      <Field label="Mật khẩu hiện tại"><PasswordInput autoComplete="current-password" value={v.currentPassword} onChange={(x) => setV({ ...v, currentPassword: x })} /></Field>
      <Field label="Mật khẩu mới"><PasswordInput autoComplete="new-password" value={v.newPassword} onChange={(x) => setV({ ...v, newPassword: x })} /></Field>
      <PasswordRules value={v.newPassword} />
      <Field label="Nhập lại mật khẩu mới" error={v.confirm && v.confirm !== v.newPassword ? "Chưa khớp." : null}>
        <PasswordInput autoComplete="new-password" value={v.confirm} onChange={(x) => setV({ ...v, confirm: x })} />
      </Field>
      <label className="check small"><input type="checkbox" checked={v.revokeOtherSessions} onChange={(e) => setV({ ...v, revokeOtherSessions: e.target.checked })} /> Đăng xuất khỏi các thiết bị khác</label>
      <div><Button variant="primary" busy={busy} disabled={!ok} onClick={submit}>Đổi mật khẩu</Button></div>
    </div>
  );
}
