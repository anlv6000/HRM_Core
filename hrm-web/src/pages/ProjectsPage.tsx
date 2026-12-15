// 05A Danh sách dự án · 05B Chi tiết & thành viên (drawer) · 05C Tạo dự án
import { useEffect, useState } from "react";
import { Avatar, Button, ConfirmDialog, Drawer, Field, KpiCard, LoadState, Modal, ProgressBar, Segmented } from "@/components/ui";
import { ProjectStatusBadge, TaskStatusBadge, TaskStatusMenu } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { fmtDate, todayVN } from "@/lib/format";
import { useAction, useAsync, useUrlFilters } from "@/lib/hooks";
import { can } from "@/lib/permissions";
import type { Department, ProjectMember, ProjectStatus, Task, TaskStatus } from "@/types/api";
import { TaskFormModal } from "./PerformancePage";
import { DeptOptions, EmployeePicker } from "./shared";

export function ProjectsPage() {
  const data = useData();
  const { me } = useAuth();
  const [f, setF] = useUrlFilters({ status: "ALL", sort: "progress_desc", deptId: "", id: "" });
  const [creating, setCreating] = useState(false);
  const depts = useAsync(() => data.departments(), [data.ver.departments]);
  const list = useAsync(() => data.projects.list({ status: f.status, sort: f.sort, deptId: f.deptId }), [f.status, f.sort, f.deptId, data.ver.projects]);
  const all = useAsync(() => data.projects.list({ status: "ALL", deptId: f.deptId }), [f.deptId, data.ver.projects]); // cho KPI
  const n = (s: string) => all.data?.filter((p) => p.status === s || p.displayStatus === s).length ?? "—";

  return (
    <>
      <div className="page-head">
        <div><h1>Dự án</h1><div className="sub">Tiến độ tính theo số task hoàn thành</div></div>
        <span className="spacer" />
        {can(me, "project.create") && <Button variant="primary" icon="plus" onClick={() => setCreating(true)}>Tạo dự án</Button>}
      </div>

      <div className="kpis">
        <KpiCard label="Tổng dự án" value={all.data?.length ?? "—"} />
        <KpiCard label="Đang chạy" value={n("ACTIVE")} tone="blue" />
        <KpiCard label="Có rủi ro" value={n("AT_RISK")} tone="red" hint="Có task quá hạn" />
        <KpiCard label="Hoàn thành" value={n("COMPLETED")} tone="green" />
      </div>

      <div className="card card-pad row wrap" style={{ marginBottom: 12 }}>
        <Segmented value={f.status} onChange={(s) => setF({ status: s })} options={[
          { value: "ALL", label: "Tất cả" }, { value: "ACTIVE", label: "Đang chạy" }, { value: "AT_RISK", label: "Có rủi ro" },
          { value: "COMPLETED", label: "Hoàn thành" }, { value: "ARCHIVED", label: "Lưu trữ" },
        ]} />
        <span className="spacer" />
        <select className="input input-sm" style={{ width: 200 }} value={f.deptId} onChange={(e) => setF({ deptId: e.target.value })}>
          <option value="">Tất cả phòng ban</option><DeptOptions depts={depts.data ?? []} />
        </select>
        <select className="input input-sm" style={{ width: 170 }} value={f.sort} onChange={(e) => setF({ sort: e.target.value })}>
          <option value="progress_desc">Tiến độ cao → thấp</option><option value="progress_asc">Tiến độ thấp → cao</option><option value="end_asc">Sắp đến hạn</option>
        </select>
      </div>

      <LoadState loading={list.loading} error={list.error} empty={!list.data?.length} onRetry={list.reload} emptyText="Không có dự án khớp bộ lọc.">
        <div className="proj-grid">
          {list.data?.map((p) => (
            <div key={p.id} className="card proj-card" onClick={() => setF({ id: p.id })} role="button" tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setF({ id: p.id })}>
              <div className="row"><span className="mono small muted">{p.code}</span><span className="spacer" /><ProjectStatusBadge s={p.displayStatus} /></div>
              <h3>{p.name}</h3>
              <div className="small muted">{p.deptName} · PM: {p.pmName ?? "—"}{p.isPm ? " (bạn)" : ""}</div>
              <div>
                <div className="row small"><span>{p.doneTasks}/{p.totalTasks} task</span><span className="spacer" /><b>{p.progressPct}%</b></div>
                <ProgressBar pct={p.progressPct} tone={p.displayStatus === "AT_RISK" ? "red" : p.status === "COMPLETED" ? "green" : undefined} />
              </div>
              <div className="row small muted"><span>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</span><span className="spacer" /><span>{p.memberCount} thành viên</span>
                {p.overdueTasks > 0 && <span style={{ color: "var(--red)" }}>· {p.overdueTasks} quá hạn</span>}</div>
            </div>
          ))}
        </div>
      </LoadState>

      {f.id && <ProjectDrawer id={f.id} onClose={() => setF({ id: null })} />}
      {creating && <CreateProjectModal depts={depts.data ?? []} onClose={() => setCreating(false)} onCreated={(id) => setF({ id })} />}
    </>
  );
}

// ---------- 05B Chi tiết dự án ----------
function ProjectDrawer({ id, onClose }: { id: string; onClose: () => void }) {
  const data = useData();
  const toast = useToast();
  const d = useAsync(() => data.projects.detail(id), [id, data.ver.projects]);
  const p = d.data?.project;
  const [form, setForm] = useState<{ name: string; description: string; startDate: string; endDate: string; status: ProjectStatus } | null>(null);
  const [adding, setAdding] = useState<{ id: string; fullName: string } | null>(null);
  const [removing, setRemoving] = useState<ProjectMember | null>(null);
  const [newPm, setNewPm] = useState("");
  const [assigning, setAssigning] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [removingTask, setRemovingTask] = useState<Task | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    if (p) setForm({ name: p.name, description: p.description, startDate: p.startDate, endDate: p.endDate, status: p.status });
  }, [p?.id, p?.name, p?.description, p?.startDate, p?.endDate, p?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  const canEditInfo = !!p && (p.canAdmin || p.isPm);
  const closed = !!p && p.status !== "ACTIVE";
  const dirty = !!p && !!form && (form.name !== p.name || form.description !== p.description || form.startDate !== p.startDate || form.endDate !== p.endDate || form.status !== p.status || !!newPm);
  const projTasks = useAsync(() => (canEditInfo ? data.tasks.list({ projectId: id, status: "ALL" }) : Promise.resolve(null)), [id, canEditInfo, data.ver.tasks]);

  const save = () => run(async () => {
    if (!p || !form) return;
    try {
      const body: Record<string, string> = { name: form.name.trim(), description: form.description, startDate: form.startDate, endDate: form.endDate };
      if (p.canAdmin && form.status !== p.status) body.status = form.status;
      if (p.canAdmin && newPm) body.pmId = newPm;
      await data.projects.update(p.id, body);
      setNewPm("");
      toast.ok("Đã lưu dự án.");
    } catch (e) { toast.err(e); }
  });
  const addMember = () => run(async () => {
    try { await data.projects.addMember(id, adding!.id); setAdding(null); toast.ok("Đã thêm thành viên."); } catch (e) { toast.err(e); }
  });
  const removeMember = () => run(async () => {
    try {
      const r = await data.projects.removeMember(id, removing!.employeeId);
      setRemoving(null);
      toast.ok(r.openTasksToReassign ? `Đã gỡ. Còn ${r.openTasksToReassign} task chưa xong cần giao lại.` : "Đã gỡ thành viên.");
    } catch (e) { toast.err(e); }
  });
  const setTaskStatus = (t: Task, s: TaskStatus) => run(async () => {
    try { await data.tasks.setStatus(t.id, s); toast.ok(s === "DONE" ? "Đã đánh dấu hoàn thành." : "Đã mở lại task."); } catch (e) { toast.err(e); }
  });
  const removeTask = () => run(async () => {
    try { await data.tasks.remove(removingTask!.id); setRemovingTask(null); toast.ok("Đã xóa task."); } catch (e) { toast.err(e); }
  });

  return (
    <Drawer title={p ? `${p.code} · ${p.name}` : "Chi tiết dự án"} onClose={onClose}
      footer={canEditInfo && <><Button onClick={onClose}>Đóng</Button><Button variant="primary" busy={busy} disabled={!dirty || !form?.name.trim() || (form && form.endDate < form.startDate)} onClick={save}>Lưu</Button></>}>
      <LoadState loading={d.loading} error={d.error} empty={!d.data} onRetry={d.reload}>
        {p && form && d.data && (
          <div>
            <div className="row"><ProjectStatusBadge s={p.displayStatus} /><span className="small muted">{p.deptName}</span><span className="spacer" /><b>{p.progressPct}%</b></div>
            <div style={{ marginTop: 8 }}><ProgressBar pct={p.progressPct} tone={p.displayStatus === "AT_RISK" ? "red" : undefined} /></div>
            {closed && <div className="note warn" style={{ marginTop: 12 }}>Dự án đã đóng: không giao thêm task, không thêm thành viên.</div>}

            <div className="section-title">Thông tin</div>
            {canEditInfo ? (
              <div className="stack">
                <Field label="Tên dự án" required><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
                <div className="grid2">
                  <Field label="Bắt đầu"><input className="input" type="date" value={form.startDate} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
                  <Field label="Kết thúc" error={form.endDate < form.startDate ? "Phải sau ngày bắt đầu." : null}><input className="input" type="date" value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
                </div>
                <Field label="Mô tả"><textarea className="input" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
                {p.canAdmin ? (
                  <div className="grid2">
                    <Field label="Trạng thái" hint="'Có rủi ro' được tính tự động.">
                      <select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as ProjectStatus })}>
                        <option value="ACTIVE">Đang chạy</option><option value="COMPLETED">Hoàn thành</option><option value="ARCHIVED">Lưu trữ</option>
                      </select>
                    </Field>
                    <Field label="Đổi PM" hint="Chọn trong thành viên dự án.">
                      <select className="input" value={newPm} onChange={(e) => setNewPm(e.target.value)}>
                        <option value="">{p.pmName}</option>
                        {d.data.members.filter((m) => m.employeeId !== p.pmId).map((m) => <option key={m.employeeId} value={m.employeeId}>{m.fullName}</option>)}
                      </select>
                    </Field>
                  </div>
                ) : <div className="small muted">Bạn là PM: sửa được tên, thời gian, mô tả. Đổi PM/trạng thái do quản lý cấp trên.</div>}
              </div>
            ) : (
              <dl className="kv">
                <dt>PM</dt><dd>{p.pmName}</dd>
                <dt>Thời gian</dt><dd>{fmtDate(p.startDate)} → {fmtDate(p.endDate)}</dd>
                <dt>Mô tả</dt><dd>{p.description || "—"}</dd>
              </dl>
            )}

            <div className="section-title row"><span>Thành viên ({d.data.members.length})</span></div>
            {canEditInfo && !closed && (
              <div className="row" style={{ marginBottom: 8 }}>
                <div style={{ flex: 1 }}><EmployeePicker value={adding} onChange={setAdding} placeholder="Thêm thành viên: gõ tên…" exclude={d.data.members.map((m) => m.employeeId)} /></div>
                <Button variant="primary" disabled={!adding} busy={busy} onClick={addMember}>Thêm</Button>
              </div>
            )}
            <div className="card">
              {d.data.members.map((m) => (
                <div key={m.employeeId} className="row" style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)" }}>
                  <Avatar name={m.fullName} />
                  <div style={{ minWidth: 0, flex: 1 }}><div className="ellipsis"><b>{m.fullName}</b>{m.projectRole === "LEAD" && <span className="small muted"> · PM</span>}</div><div className="small muted">{m.jobTitle}</div></div>
                  <span className="small muted">{m.doneTasks}/{m.totalTasks} task</span>
                  {canEditInfo && !closed && m.projectRole !== "LEAD" && <Button size="sm" variant="ghost" icon="x" aria-label={`Gỡ ${m.fullName}`} onClick={() => setRemoving(m)} />}
                </div>
              ))}
            </div>

            <div className="section-title row"><span>Task ({canEditInfo ? (projTasks.data?.items.length ?? d.data.tasks.length) : d.data.tasks.length})</span><span className="spacer" />
              {canEditInfo && !closed && <Button size="sm" icon="plus" onClick={() => setAssigning(true)}>Giao task</Button>}</div>
            {canEditInfo && projTasks.data ? (
              projTasks.data.items.length === 0 ? <div className="muted small">Chưa có task.</div> : (
                <div className="stack" style={{ gap: 8 }}>
                  {projTasks.data.items.map((t) => {
                    const left = !d.data!.members.some((m) => m.employeeId === t.assigneeId);
                    return (
                      <div key={t.id} className="task-card">
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="ellipsis" title={t.title}><b>{t.title}</b></div>
                          <div className="sub ellipsis">
                            {t.assigneeName}{left && <span style={{ color: "var(--red)", fontWeight: 600 }}> (Đã rời dự án)</span>} · <span style={{ color: t.displayStatus === "OVERDUE" ? "var(--red)" : undefined }}>Hạn {fmtDate(t.dueDate)}</span>
                          </div>
                        </div>
                        <TaskStatusMenu status={t.status} display={t.displayStatus} disabled={!t.canSetStatus || busy} onChange={(s) => setTaskStatus(t, s)} />
                        {t.canEdit && (
                          <div className="row" style={{ gap: 0 }}>
                            <Button size="sm" variant="ghost" icon="edit" aria-label="Sửa task" onClick={() => setEditingTask(t)} />
                            {t.status !== "DONE" && <Button size="sm" variant="ghost" icon="trash" aria-label="Xóa task" onClick={() => setRemovingTask(t)} />}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )
            ) : d.data.tasks.length === 0 ? <div className="muted small">Chưa có task.</div> : (
              <table className="table">
                <tbody>
                  {d.data.tasks.map((t) => (
                    <tr key={t.id}><td><b>{t.title}</b><div className="small muted">{t.assigneeName}</div></td>
                      <td className="small" style={{ whiteSpace: "nowrap" }}>{fmtDate(t.dueDate)}</td><td><TaskStatusBadge s={t.status} /></td></tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}
      </LoadState>
      {removing && <ConfirmDialog title="Gỡ thành viên" danger busy={busy} confirmText="Gỡ" onClose={() => setRemoving(null)} onConfirm={removeMember}
        message={<>Gỡ <b>{removing.fullName}</b> khỏi dự án? Task chưa xong của họ vẫn giữ nguyên và cần được giao lại.</>} />}
      {assigning && <TaskFormModal defaultProject={id} onClose={() => setAssigning(false)} />}
      {editingTask && <TaskFormModal task={editingTask} onClose={() => setEditingTask(null)} />}
      {removingTask && <ConfirmDialog title="Xóa task" danger busy={busy} confirmText="Xóa" onClose={() => setRemovingTask(null)} onConfirm={removeTask}
        message={<>Xóa task <b>{removingTask.title}</b>? Chỉ dùng khi giao nhầm. Task đã hoàn thành không xóa được.</>} />}
    </Drawer>
  );
}

// ---------- 05C Tạo dự án ----------
function CreateProjectModal({ depts, onClose, onCreated }: { depts: Department[]; onClose: () => void; onCreated: (id: string) => void }) {
  const data = useData();
  const toast = useToast();
  const [v, setV] = useState({ name: "", deptId: "", startDate: todayVN(), endDate: "", description: "" });
  const [pm, setPm] = useState<{ id: string; fullName: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const nextCode = useAsync(() => data.projects.nextCode(), [data.ver.projects]);
  const ok = v.name.trim() && v.deptId && pm && v.startDate && v.endDate && v.endDate >= v.startDate;

  const submit = () => run(async () => {
    setError(null);
    try {
      const r = await data.projects.create({ ...v, name: v.name.trim(), pmId: pm!.id });
      toast.ok(`Đã tạo dự án ${r.project.code}.`);
      onClose();
      onCreated(r.project.id);
    } catch (e) { setError(errorText(e)); }
  });

  return (
    <Modal title="Tạo dự án" onClose={onClose} width={600}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!ok} onClick={submit}>Tạo dự án</Button></>}>
      <div className="stack">
        {error && <div className="note err">{error}</div>}
        <div className="grid2">
          <Field label="Mã dự án" hint="Hệ thống tự sinh tăng dần khi lưu.">
            <input className="input mono" value={nextCode.data ?? (nextCode.loading ? "Đang tạo mã…" : "—")} disabled readOnly />
          </Field>
          <Field label="Phòng ban phụ trách" required><select className="input" value={v.deptId} onChange={(e) => setV({ ...v, deptId: e.target.value })}><option value="">— Chọn —</option><DeptOptions depts={depts} /></select></Field>
        </div>
        <Field label="Tên dự án" required><input className="input" value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} /></Field>
        <Field label="PM (trưởng dự án)" required hint="PM được giao task cho thành viên dự án."><EmployeePicker value={pm} onChange={setPm} /></Field>
        <div className="grid2">
          <Field label="Bắt đầu" required><input className="input" type="date" value={v.startDate} onChange={(e) => setV({ ...v, startDate: e.target.value })} /></Field>
          <Field label="Kết thúc" required error={v.endDate && v.endDate < v.startDate ? "Phải sau ngày bắt đầu." : null}><input className="input" type="date" min={v.startDate} value={v.endDate} onChange={(e) => setV({ ...v, endDate: e.target.value })} /></Field>
        </div>
        <Field label="Mô tả"><textarea className="input" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}
