// 04A Quản lý tài khoản (chỉ DEV, HR_ADMIN) · 04B Cấp / sửa tài khoản · Nhật ký kiểm toán
import { useEffect, useState } from "react";
import { Button, ConfirmDialog, Field, KpiCard, LoadState, Modal, Pagination, Tabs } from "@/components/ui";
import { AccStatusBadge, RoleBadge } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { ROLE, SCOPE, SCOPES_OF_ROLE } from "@/lib/enums";
import { fmtDateTime } from "@/lib/format";
import { useAction, useAsync, useDebounce, useUrlFilters } from "@/lib/hooks";
import type { Account, AccStatus, Department, Role, ScopeType } from "@/types/api";
import { EmployeePicker, TempPasswordModal } from "./shared";

type TempPw = { who: string; password: string; expiresAt: string | null };

export function AccountsPage() {
  const data = useData();
  const toast = useToast();
  const [f, setF] = useUrlFilters({ tab: "accounts", role: "ALL", status: "ALL", search: "", page: "1" });
  const [q, setQ] = useState(f.search);
  const dq = useDebounce(q, 350);
  useEffect(() => { if (dq !== f.search) setF({ search: dq, page: null }); }, [dq]); // eslint-disable-line react-hooks/exhaustive-deps
  const [editing, setEditing] = useState<Account | "new" | null>(null);
  const [resetting, setResetting] = useState<Account | null>(null);
  const [tempPw, setTempPw] = useState<TempPw | null>(null);
  const { busy, run } = useAction();
  const depts = useAsync(() => data.departments(), [data.ver.departments]);
  const list = useAsync(() => data.accounts.list({ role: f.role, status: f.status, search: f.search, page: f.page, limit: 20 }), [f.role, f.status, f.search, f.page, data.ver.accounts]);
  const k = list.data?.data.kpi;

  const reset = () => run(async () => {
    try {
      const r = await data.employees.resetPassword(resetting!.employeeId);
      setResetting(null);
      if (r.tempPassword) setTempPw({ who: resetting!.fullName, password: r.tempPassword, expiresAt: r.tempPasswordExpiresAt });
    } catch (e) { toast.err(e); }
  });

  return (
    <>
      <div className="page-head">
        <div><h1>Quản lý tài khoản</h1><div className="sub">Cấp tài khoản, phân quyền, khóa/mở. Không có tự đăng ký.</div></div>
        <span className="spacer" />
        {f.tab === "accounts" && <Button variant="primary" icon="plus" onClick={() => setEditing("new")}>Cấp tài khoản</Button>}
      </div>

      <div className="kpis">
        <KpiCard label="Tổng tài khoản" value={k?.total ?? "—"} />
        <KpiCard label="Hoạt động" value={k?.active ?? "—"} tone="green" />
        <KpiCard label="Chờ kích hoạt" value={k?.pending ?? "—"} tone="amber" />
        <KpiCard label="Đã khóa" value={k?.locked ?? "—"} tone="red" />
      </div>

      <div className="card">
        <Tabs value={f.tab} onChange={(t) => setF({ tab: t, page: null })} tabs={[{ value: "accounts", label: "Tài khoản" }, { value: "audit", label: "Nhật ký kiểm toán" }]} />
        {f.tab === "audit" ? <AuditLogTab /> : (
          <>
            <div className="row wrap" style={{ padding: 12 }}>
              <input className="input input-sm" style={{ width: 260 }} placeholder="Tìm email, tên, mã NV…" value={q} onChange={(e) => setQ(e.target.value)} />
              <select className="input input-sm" style={{ width: 170 }} value={f.role} onChange={(e) => setF({ role: e.target.value, page: null })}>
                <option value="ALL">Mọi vai trò</option>{(Object.keys(ROLE) as Role[]).map((r) => <option key={r} value={r}>{ROLE[r].label}</option>)}
              </select>
              <select className="input input-sm" style={{ width: 160 }} value={f.status} onChange={(e) => setF({ status: e.target.value, page: null })}>
                <option value="ALL">Mọi trạng thái</option><option value="ACTIVE">Hoạt động</option><option value="PENDING">Chờ kích hoạt</option><option value="LOCKED">Đã khóa</option>
              </select>
            </div>
            <LoadState loading={list.loading} error={list.error} empty={!list.data?.data.items.length} onRetry={list.reload} emptyText="Không có tài khoản khớp bộ lọc.">
              <div className="table-wrap">
                <table className="table">
                  <thead><tr><th>Nhân sự</th><th>Email</th><th>Vai trò</th><th>Phạm vi</th><th>Trạng thái</th><th>Đăng nhập gần nhất</th><th /></tr></thead>
                  <tbody>
                    {list.data?.data.items.map((a) => (
                      <tr key={a.id}>
                        <td><b>{a.fullName}</b><div className="small muted">{a.empCode} · {a.deptName}</div></td>
                        <td className="small">{a.email}</td>
                        <td><RoleBadge r={a.role} /></td>
                        <td className="small">{a.scopeLabel}</td>
                        <td><AccStatusBadge s={a.status} /></td>
                        <td className="small muted">{fmtDateTime(a.lastLoginAt)}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          {a.canEdit && <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(a)}>Sửa</Button>}
                          {a.canEdit && <Button size="sm" variant="ghost" icon="key" onClick={() => setResetting(a)}>Cấp MK</Button>}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={list.data?.meta?.page ?? 1} totalPages={list.data?.meta?.totalPages ?? 1} onChange={(p) => setF({ page: String(p) })} />
            </LoadState>
          </>
        )}
      </div>

      {editing && <AccountModal account={editing === "new" ? null : editing} depts={depts.data ?? []} onClose={() => setEditing(null)}
        onCreated={(t) => { setEditing(null); setTempPw(t); }} />}
      {resetting && <ConfirmDialog title="Cấp lại mật khẩu" busy={busy} confirmText="Cấp mật khẩu tạm" onClose={() => setResetting(null)} onConfirm={reset}
        message={<>Tạo mật khẩu tạm mới cho <b>{resetting.fullName}</b> ({resetting.email}). Mọi phiên đăng nhập hiện tại sẽ bị đăng xuất.</>} />}
      {tempPw && <TempPasswordModal title="Mật khẩu tạm" who={tempPw.who} password={tempPw.password} expiresAt={tempPw.expiresAt} onClose={() => setTempPw(null)} />}
    </>
  );
}

/** 04B — account = null: cấp mới; có account: sửa role/phạm vi/khóa. Mật khẩu luôn do server sinh. */
function AccountModal({ account, depts, onClose, onCreated }: { account: Account | null; depts: Department[]; onClose: () => void; onCreated: (t: TempPw) => void }) {
  const data = useData();
  const toast = useToast();
  const { me } = useAuth();
  const [emp, setEmp] = useState<{ id: string; fullName: string } | null>(null);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>(account?.role ?? "EMPLOYEE");
  const [scopeType, setScopeType] = useState<ScopeType>(account?.scopeType ?? "DEPARTMENT");
  const [scopeDeptPath, setScopeDeptPath] = useState(account?.scopeDeptPath ?? "");
  const [status, setStatus] = useState<AccStatus>(account?.status ?? "PENDING");
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  const roles = (Object.keys(ROLE) as Role[]).filter((r) => r !== "DEV" || me?.role === "DEV");
  const scopes = SCOPES_OF_ROLE[role];
  const needPath = scopeType === "SUBTREE" || scopeType === "DEPARTMENT";
  const pickRole = (r: Role) => { setRole(r); setScopeType(SCOPES_OF_ROLE[r][0]); };
  const ok = (account || (emp && /^\S+@\S+\.\S+$/.test(email))) && (!needPath || role === "EMPLOYEE" || scopeDeptPath);

  const submit = () => run(async () => {
    setError(null);
    const scope = { role, scopeType, scopeDeptPath: needPath && role !== "EMPLOYEE" ? scopeDeptPath : null };
    try {
      if (account) {
        await data.accounts.update(account.id, { ...scope, ...(status !== account.status ? { status } : {}) });
        toast.ok("Đã cập nhật tài khoản. Người dùng sẽ phải đăng nhập lại.");
        onClose();
      } else {
        const r = await data.accounts.create({ employeeId: emp!.id, email: email.trim(), ...scope });
        if (r.tempPassword) onCreated({ who: emp!.fullName, password: r.tempPassword, expiresAt: r.tempPasswordExpiresAt });
        else onClose();
      }
    } catch (e) { setError(errorText(e)); }
  });

  return (
    <Modal title={account ? `Sửa tài khoản · ${account.fullName}` : "Cấp tài khoản"} onClose={onClose} width={560}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!ok} onClick={submit}>{account ? "Lưu" : "Cấp tài khoản"}</Button></>}>
      <div className="stack">
        {error && <div className="note err">{error}</div>}
        {account ? (
          <dl className="kv"><dt>Email</dt><dd>{account.email}</dd><dt>Nhân sự</dt><dd>{account.fullName} · {account.deptName}</dd></dl>
        ) : (
          <>
            <Field label="Nhân sự (chưa có tài khoản)" required><EmployeePicker value={emp} onChange={setEmp} filter={{ hasAccount: false }} /></Field>
            <Field label="Email đăng nhập" required><input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ten@congty.vn" /></Field>
          </>
        )}
        <div className="grid2">
          <Field label="Vai trò"><select className="input" value={role} onChange={(e) => pickRole(e.target.value as Role)}>{roles.map((r) => <option key={r} value={r}>{ROLE[r].label}</option>)}</select></Field>
          <Field label="Phạm vi"><select className="input" value={scopeType} onChange={(e) => setScopeType(e.target.value as ScopeType)}>{scopes.map((s) => <option key={s} value={s}>{SCOPE[s]}</option>)}</select></Field>
        </div>
        {needPath && role !== "EMPLOYEE" && (
          <Field label={scopeType === "SUBTREE" ? "Nhánh quản lý" : "Phòng ban quản lý"} required hint="Phải chứa phòng ban của nhân sự.">
            <select className="input" value={scopeDeptPath} onChange={(e) => setScopeDeptPath(e.target.value)}>
              <option value="">— Chọn —</option>
              {[...depts].sort((a, b) => a.code.localeCompare(b.code)).map((d) => <option key={d.id} value={d.code}>{"  ".repeat(d.code.split(".").length - 1)}{d.name} ({d.code})</option>)}
            </select>
          </Field>
        )}
        {role === "EMPLOYEE" && <div className="small muted">Nhân viên tự động có phạm vi là phòng ban của mình.</div>}
        {account && account.status !== "PENDING" && (
          <Field label="Trạng thái"><select className="input" value={status} onChange={(e) => setStatus(e.target.value as AccStatus)}><option value="ACTIVE">Hoạt động</option><option value="LOCKED">Khóa</option></select></Field>
        )}
        {!account && <div className="note">Hệ thống sinh mật khẩu tạm và chỉ hiển thị 1 lần sau khi cấp.</div>}
      </div>
    </Modal>
  );
}

function AuditLogTab() {
  const data = useData();
  const [page, setPage] = useState(1);
  const logs = useAsync(() => data.accounts.audit({ page, limit: 30 }), [page]);
  return (
    <LoadState loading={logs.loading} error={logs.error} empty={!logs.data?.data.items.length} onRetry={logs.reload} emptyText="Chưa có nhật ký.">
      <div className="table-wrap">
        <table className="table">
          <thead><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Đối tượng</th><th>IP</th></tr></thead>
          <tbody>
            {logs.data?.data.items.map((l) => (
              <tr key={l.id}><td className="small" style={{ whiteSpace: "nowrap" }}>{fmtDateTime(l.createdAt)}</td><td className="small">{l.actorEmail ?? "—"}</td>
                <td><span className="mono small">{l.action}</span></td><td className="small muted">{l.targetType}</td><td className="small muted mono">{l.ip}</td></tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination page={logs.data?.meta?.page ?? 1} totalPages={logs.data?.meta?.totalPages ?? 1} onChange={setPage} />
    </LoadState>
  );
}
