// 02A Danh sách nhân sự (Tháp OSA + lọc báo cáo theo ngày)
// 02B Drawer chi tiết · 02C Cấp lại mật khẩu · 02D Thêm nhân sự
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ApiError } from "@/api/client";
import { OsaPyramid, type OsaView } from "@/components/OsaPyramid";
import { Avatar, Badge, Button, ConfirmDialog, Drawer, Field, FilterChip, LoadState, Modal } from "@/components/ui";
import { AccStatusBadge, DateFilterVN, ReportLegend } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { EMP_STATUS, OSA_TIER } from "@/lib/enums";
import { fmtDate, fmtTime, todayVN } from "@/lib/format";
import { useAction, useAsync, useUrlFilters } from "@/lib/hooks";
import { can, isAdmin } from "@/lib/permissions";
import type { Department, EmpStatus } from "@/types/api";
import { DeptOptions, EmployeePicker, TempPasswordModal } from "./shared";

type TempPw = { who: string; password: string; expiresAt: string | null };
const indent = (d: Department) => "\u00A0\u00A0".repeat(d.code.split(".").length - 1);

export function EmployeesPage() {
  const data = useData();
  const { me } = useAuth();
  const [f, setF] = useUrlFilters({ date: todayVN(), reportStatus: "ALL", deptId: "", group: "", page: "1", inactive: "", emp: "", view: "" });
  const [creating, setCreating] = useState(false);
  const [tempPw, setTempPw] = useState<TempPw | null>(null);

  const depts = useAsync(() => data.departments(), [data.ver.departments]);
  const osa = useAsync(
    () => data.employees.osa({ date: f.date, reportStatus: f.reportStatus, deptId: f.deptId, group: f.group, page: f.page, includeInactive: f.inactive === "1" || undefined }),
    [f.date, f.reportStatus, f.deptId, f.group, f.page, f.inactive, data.ver.osa],
  );
  const o = osa.data;
  const selectedDept = f.deptId || o?.dept.id || "";
  // Mặc định thu gọn theo nhóm; đang lọc báo cáo hoặc chọn nhóm thì mở rộng để thấy từng người.
  const view: OsaView = (f.view as OsaView) || (f.reportStatus !== "ALL" || f.group ? "expanded" : "collapsed");
  const sortedDepts = [...(depts.data ?? [])].sort((a, b) => a.code.localeCompare(b.code));
  const filtered = f.reportStatus !== "ALL" || !!f.group || f.inactive === "1" || f.date !== todayVN() || !!f.deptId;

  return (
    <>
      <div className="page-head">
        <h1>Danh sách Nhân sự</h1>
        {o && <span className="head-chip">{o.dept.name} • {o.dept.totalEmployees} nhân sự</span>}
        <span className="spacer" />
        {can(me, "employee.create") && <Button variant="primary" size="lg" onClick={() => setCreating(true)}>+ Thêm nhân sự</Button>}
      </div>

      <div className="card filters">
        <span className="flabel">Phòng ban:</span>
        <FilterChip value={selectedDept} onChange={(id) => setF({ deptId: id, group: null, page: null })}
          options={sortedDepts.map((d) => ({ value: d.id, label: `${indent(d)}${d.name} (${d.code})` }))} />
        <span className="flabel">Nhánh nhóm:</span>
        <FilterChip value={f.group} active={!!f.group} onChange={(g) => setF({ group: g, page: null, view: g ? "expanded" : null })}
          options={[{ value: "", label: `Tất cả ${o?.tier3Summary.length ?? ""} nhóm` }, ...(o?.tier3Summary.map((s) => ({ value: s.teamId, label: `${s.team} (${s.total})` })) ?? [])]} />
        <span className="flabel">Báo cáo:</span>
        <FilterChip value={f.reportStatus} active={f.reportStatus !== "ALL"} onChange={(v) => setF({ reportStatus: v, page: null })}
          options={[{ value: "ALL", label: "Tất cả" }, { value: "SUBMITTED", label: "Đã nộp" }, { value: "MISSING", label: "Chưa nộp" }]} />
        {can(me, "employee.viewInactive") && (
          <label className="check small"><input type="checkbox" checked={f.inactive === "1"} onChange={(e) => setF({ inactive: e.target.checked ? "1" : null })} /> Gồm người đã nghỉ</label>
        )}
        <ReportLegend counts={o?.kpi} />
        <span className="spacer" />
        {filtered && <button className="link-btn" onClick={() => setF({ date: null, reportStatus: null, deptId: null, group: null, page: null, inactive: null, view: null })}>Xóa bộ lọc</button>}
      </div>

      <LoadState loading={osa.loading} error={osa.error} empty={!o} onRetry={osa.reload}>
        {o && (
          <OsaPyramid osa={o} view={view} group={f.group || null}
            dateSlot={<DateFilterVN value={f.date} onChange={(d) => setF({ date: d, page: null })} />}
            onView={(v) => setF({ view: v, ...(v === "collapsed" ? { group: null, page: null } : {}) })}
            onGroup={(g) => setF({ group: g, page: null })} onSelect={(id) => setF({ emp: id })} onPage={(p) => setF({ page: String(p) })} />
        )}
      </LoadState>

      {f.emp && <EmployeeDrawer id={f.emp} date={f.date} depts={depts.data ?? []} onClose={() => setF({ emp: null })} onTempPassword={setTempPw} />}
      {creating && <CreateEmployeeModal depts={depts.data ?? []} defaultDept={selectedDept} onClose={() => setCreating(false)} onTempPassword={setTempPw} />}
      {tempPw && <TempPasswordModal title="Cấp lại mật khẩu nhân sự" who={tempPw.who} password={tempPw.password} expiresAt={tempPw.expiresAt} onClose={() => setTempPw(null)} />}
    </>
  );
}

// ---------- 02B Drawer chi tiết nhân sự ----------
function EmployeeDrawer({ id, date, depts, onClose, onTempPassword }: { id: string; date: string; depts: Department[]; onClose: () => void; onTempPassword: (t: TempPw) => void }) {
  const data = useData();
  const toast = useToast();
  const nav = useNavigate();
  const { me } = useAuth();
  const d = useAsync(() => data.employees.detail(id, date), [id, date, data.ver.employee]);
  const [form, setForm] = useState<{ jobTitle: string; deptId: string; osaTier: number; status: EmpStatus; manager: { id: string; fullName: string } | null; newScopeDeptPath: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const { busy, run } = useAction();

  const e = d.data?.employee;
  useEffect(() => {
    if (e) setForm({ jobTitle: e.jobTitle, deptId: e.deptId, osaTier: e.osaTier, status: e.status, manager: e.managerId ? { id: e.managerId, fullName: e.managerName ?? "" } : null, newScopeDeptPath: "" });
  }, [e?.id, e?.version]); // eslint-disable-line react-hooks/exhaustive-deps

  const det = d.data;
  const ro = !det?.canEdit;
  const isManagerMove = !!det && !!form && det.account?.role === "MANAGER" && form.deptId !== det.employee.deptId;
  const dirty = !!e && !!form && (form.jobTitle !== e.jobTitle || form.deptId !== e.deptId || form.osaTier !== e.osaTier || form.status !== e.status || (form.manager?.id ?? null) !== e.managerId);

  const save = () => run(async () => {
    if (!e || !form) return;
    try {
      const r = await data.employees.update(e.id, {
        version: e.version, jobTitle: form.jobTitle.trim(), deptId: form.deptId, osaTier: form.osaTier, status: form.status,
        managerId: form.manager?.id ?? null, ...(isManagerMove ? { newScopeDeptPath: form.newScopeDeptPath } : {}),
      });
      toast.ok(r.revokedSessions ? `Đã lưu. Đã đăng xuất ${r.revokedSessions} phiên của nhân sự.` : "Đã lưu thay đổi.");
    } catch (err) {
      if (err instanceof ApiError && err.errorCode === "CONFLICT_STALE") { toast.err("Hồ sơ vừa được người khác sửa. Đã tải bản mới nhất."); data.lamMoi("suaNhanSu"); }
      else toast.err(err);
    }
  });

  const resetPw = () => run(async () => {
    try {
      const r = await data.employees.resetPassword(id);
      setConfirmReset(false);
      if (r.tempPassword) onTempPassword({ who: det!.employee.fullName, password: r.tempPassword, expiresAt: r.tempPasswordExpiresAt });
    } catch (err) { toast.err(err); }
  });

  const rep = det?.dailyReport;
  return (
    <Drawer className="emp-drawer" title={det ? `Chi tiết Nhân sự (Tầng ${det.employee.osaTier})` : "Chi tiết nhân sự"} onClose={onClose}
      footer={det?.canEdit
        ? <><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!dirty || (isManagerMove && !form?.newScopeDeptPath)} onClick={save}>Lưu thay đổi</Button></>
        : <Button onClick={onClose} style={{ gridColumn: "1 / -1" }}>Đóng</Button>}>
      <LoadState loading={d.loading} error={d.error} empty={!det} onRetry={d.reload}>
        {det && form && (
          <div className="stack" style={{ gap: 14 }}>
            {det.chainNames && det.chainNames.length > 1 && (
              <div className="crumb">{det.chainNames.map((n, i) => `Tầng ${i + 1}: ${n}`).join(" › ")}</div>
            )}
            <div className="row" style={{ gap: 12 }}>
              <Avatar name={det.employee.fullName} lg blue />
              <div style={{ minWidth: 0 }}>
                <div className="row"><h2>{det.employee.fullName}</h2><Badge tone="blue">{det.employee.code}</Badge></div>
                <div className="muted small">{det.employee.jobTitle} • {det.employee.deptName}</div>
              </div>
            </div>

            <Field label="Trạng thái làm việc" hint={form.status === "INACTIVE" && det.employee.status !== "INACTIVE" ? "Chuyển sang Inactive sẽ khóa tài khoản và đăng xuất mọi phiên." : undefined}>
              <div className="seg4">
                {(["ACTIVE", "ONBOARDING", "ON_LEAVE", "INACTIVE"] as EmpStatus[]).map((s) => (
                  <button key={s} type="button" disabled={ro} className={form.status === s ? "on" : ""} onClick={() => setForm({ ...form, status: s })}>{EMP_STATUS[s].label}</button>
                ))}
              </div>
            </Field>
            <Field label="Phòng ban trực thuộc">
              <select className="input" disabled={ro} value={form.deptId} onChange={(x) => setForm({ ...form, deptId: x.target.value })}><DeptOptions depts={depts} /></select>
            </Field>
            {isManagerMove && (
              isAdmin(me)
                ? <Field label="Nhánh quản lý mới" required hint="Nhân sự này là MANAGER: chọn nhánh họ sẽ quản lý sau khi chuyển. Mọi phiên đăng nhập của họ sẽ bị đăng xuất.">
                    <select className="input" value={form.newScopeDeptPath} onChange={(x) => setForm({ ...form, newScopeDeptPath: x.target.value })}>
                      <option value="">— Chọn nhánh —</option>
                      {depts.filter((dp) => { const to = depts.find((z) => z.id === form.deptId)?.code ?? ""; return to === dp.code || to.startsWith(dp.code + "."); })
                        .map((dp) => <option key={dp.id} value={dp.code}>{dp.name} ({dp.code})</option>)}
                    </select>
                  </Field>
                : <div className="note warn">Chỉ HR_ADMIN/DEV được chuyển phòng cho nhân sự có vai trò Quản lý.</div>
            )}
            <div className="grid2">
              <Field label="Tầng">
                <select className="input" disabled={ro} value={form.osaTier} onChange={(x) => setForm({ ...form, osaTier: Number(x.target.value) })}>{[1, 2, 3].map((t) => <option key={t} value={t}>{OSA_TIER[t]}</option>)}</select>
              </Field>
              <Field label="Quản lý trực tiếp">
                {ro ? <input className="input" readOnly value={det.employee.managerName ?? "—"} />
                  : <EmployeePicker value={form.manager} onChange={(m) => setForm({ ...form, manager: m })} exclude={[det.employee.id]} />}
              </Field>
            </div>
            <Field label="Chức vụ hiển thị"><input className="input" readOnly={ro} value={form.jobTitle} onChange={(x) => setForm({ ...form, jobTitle: x.target.value })} /></Field>
            {det.employee.phone && <Field label="Số điện thoại"><input className="input" readOnly value={det.employee.phone} /></Field>}

            <Field label={`Message báo cáo ngày ${fmtDate(rep!.date)}`}>
              {rep!.status === "SUBMITTED" ? (
                <div className="msgbox" style={{ padding: "10px 12px", whiteSpace: "pre-wrap" }}>
                  <b>{rep!.shortSummary}</b>
                  {rep!.completedWork && <div style={{ marginTop: 6 }}>{rep!.completedWork}</div>}
                  {rep!.nextPlan && <div style={{ marginTop: 6 }}>Kế hoạch: {rep!.nextPlan}</div>}
                  {rep!.blocker && <div style={{ marginTop: 6, color: "var(--red-ink)" }}>Vướng mắc: {rep!.blocker}</div>}
                  <div className="small" style={{ marginTop: 6, opacity: .8 }}>Nộp lúc {fmtTime(rep!.submittedAt)}</div>
                </div>
              ) : rep!.status === "MISSING"
                ? <div className="msgbox red" style={{ padding: "10px 12px" }}>Chưa nộp báo cáo ngày này.</div>
                : <div className="msgbox gray" style={{ padding: "10px 12px" }}>Nghỉ phép / không cần nộp báo cáo.</div>}
            </Field>

            {det.account && (
              <div className="subcard stack" style={{ gap: 8 }}>
                <div className="row"><b>Tài khoản đăng nhập nội bộ</b><span className="spacer" /><AccStatusBadge s={det.account.status} /></div>
                <div className="small muted">{det.account.email} • Vai trò: {det.account.role}</div>
                {det.canResetPassword && <div><Button variant="warn" size="sm" onClick={() => setConfirmReset(true)}>Cấp lại mật khẩu</Button></div>}
              </div>
            )}
            <Button variant="soft" block onClick={() => nav(`/performance?who=${det.employee.id}`)}>Xem hiệu suất & danh sách Task của nhân sự →</Button>
          </div>
        )}
      </LoadState>
      {confirmReset && det && (
        <ConfirmDialog title="Cấp lại mật khẩu nhân sự" busy={busy} onClose={() => setConfirmReset(false)} onConfirm={resetPw} confirmText="Xác nhận cấp lại"
          message={<div className="stack">
            <div>Nhân sự: <b>{det.employee.fullName}</b>{det.account && <> — {det.account.email}</>}</div>
            <div className="note">Hệ thống tự sinh mật khẩu tạm (hiện 1 lần), yêu cầu đổi mật khẩu ở lần đăng nhập tiếp theo và đăng xuất khỏi tất cả thiết bị hiện tại.</div>
          </div>} />
      )}
    </Drawer>
  );
}

// ---------- 02D Thêm nhân sự ----------
function CreateEmployeeModal({ depts, defaultDept, onClose, onTempPassword }: { depts: Department[]; defaultDept: string; onClose: () => void; onTempPassword: (t: TempPw) => void }) {
  const data = useData();
  const toast = useToast();
  const { me } = useAuth();
  const [v, setV] = useState({ deptId: defaultDept, fullName: "", jobTitle: "", email: "", osaTier: 3, status: "ONBOARDING" });
  const [manager, setManager] = useState<{ id: string; fullName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const nextCode = useAsync(() => data.employees.nextCode(), [data.ver.osa]);
  const ok = v.deptId && v.fullName.trim() && v.jobTitle.trim() && /^\S+@\S+\.\S+$/.test(v.email);

  const submit = () => run(async () => {
    setError(null);
    try {
      const r = await data.employees.create({ ...v, fullName: v.fullName.trim(), jobTitle: v.jobTitle.trim(), email: v.email.trim(), managerId: manager?.id ?? null });
      onClose();
      const who = r.empCode ? `${v.fullName.trim()} (${r.empCode})` : v.fullName.trim();
      if (r.tempPassword) onTempPassword({ who, password: r.tempPassword, expiresAt: r.tempPasswordExpiresAt });
      else toast.ok(`Đã thêm nhân sự ${who}. Tài khoản đang chờ HR/DEV cấp mật khẩu.`);
    } catch (err) { setError(errorText(err)); }
  });

  return (
    <Modal title="Thêm Nhân sự vào Tháp Cơ cấu OSA" onClose={onClose} width={720}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!ok} onClick={submit}>Thêm vào danh sách</Button></>}>
      <div className="stack">
        {error && <div className="note err">{error}</div>}
        <div className="grid2">
          <Field label="Phòng ban trực thuộc" required><select className="input" value={v.deptId} onChange={(e) => setV({ ...v, deptId: e.target.value })}><option value="">— Chọn —</option><DeptOptions depts={depts} /></select></Field>
          <Field label="Quản lý trực tiếp"><EmployeePicker value={manager} onChange={setManager} /></Field>
          <Field label="Mã nhân viên" hint="Hệ thống tự sinh tăng dần khi lưu.">
            <input className="input mono" value={nextCode.data ?? (nextCode.loading ? "Đang tạo mã…" : "—")} disabled readOnly />
          </Field>
          <Field label="Họ và tên đầy đủ" required><input className="input" value={v.fullName} onChange={(e) => setV({ ...v, fullName: e.target.value })} /></Field>
          <Field label="Chức vụ" required><input className="input" value={v.jobTitle} onChange={(e) => setV({ ...v, jobTitle: e.target.value })} /></Field>
          <Field label="Trạng thái làm việc ban đầu"><select className="input" value={v.status} onChange={(e) => setV({ ...v, status: e.target.value })}><option value="ONBOARDING">Onboarding</option><option value="ACTIVE">Active</option></select></Field>
          <Field label="Email đăng nhập" required><input className="input" type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} placeholder="ten@congty.vn" /></Field>
          <Field label="Tầng OSA"><select className="input" value={v.osaTier} onChange={(e) => setV({ ...v, osaTier: Number(e.target.value) })}>{[1, 2, 3].map((t) => <option key={t} value={t}>{OSA_TIER[t]}</option>)}</select></Field>
        </div>
        <div className="note">
          {isAdmin(me)
            ? "Tài khoản tạo ở trạng thái PENDING. Mật khẩu khởi tạo do hệ thống tự sinh và chỉ hiện 1 lần sau khi thêm."
            : "Tài khoản tạo ở trạng thái PENDING. HR/DEV sẽ cấp mật khẩu khởi tạo cho nhân sự sau."}
        </div>
      </div>
    </Modal>
  );
}
