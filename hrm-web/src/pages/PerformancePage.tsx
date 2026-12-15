// 03A Hiệu suất & Task — trái: KPI + xếp hạng khối lượng (ẩn với Nhân viên); phải: Task của người đang chọn.
// 03B Giao Task · Sửa Task (Figma bổ sung sau)
import { useState } from "react";
import { Avatar, Badge, Button, ConfirmDialog, Field, KpiCard, LoadState, Modal, ProgressBar, Tabs } from "@/components/ui";
import { PriorityBadge, TaskStatusMenu } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { PRIORITY } from "@/lib/enums";
import { fmtDate, fmtMonth, monthVN, todayVN } from "@/lib/format";
import { useAction, useAsync, useUrlFilters } from "@/lib/hooks";
import { can } from "@/lib/permissions";
import type { Priority, Task, TaskStatus } from "@/types/api";
import { DeptOptions } from "./shared";

type Tab = "ALL" | "IN_PROGRESS" | "OVERDUE" | "DONE";

export function PerformancePage() {
  const data = useData();
  const toast = useToast();
  const { me } = useAuth();
  const viewTeam = can(me, "performance.viewTeam");
  const [f, setF] = useUrlFilters({ month: monthVN(), deptId: "", projectId: "", sort: "total_desc", who: "", tab: "ALL" });
  const who = viewTeam ? f.who : me!.employeeId; // Nhân viên chỉ xem chính mình
  const [assigning, setAssigning] = useState(false);
  const [editing, setEditing] = useState<Task | null>(null);
  const [removing, setRemoving] = useState<Task | null>(null);
  const { busy, run } = useAction();

  const depts = useAsync(() => (viewTeam ? data.departments() : Promise.resolve([])), [viewTeam, data.ver.departments]);
  const projects = useAsync(() => data.projects.list({ status: "ALL" }), [data.ver.projects]);
  const sum = useAsync(() => data.tasks.summary({ month: f.month, deptId: f.deptId, projectId: f.projectId, sort: f.sort }), [f.month, f.deptId, f.projectId, f.sort, data.ver.performance]);
  const selected = who || sum.data?.rankings[0]?.employeeId || "";
  const tasks = useAsync(
    () => (selected ? data.tasks.list({ assigneeId: selected, month: f.month, projectId: f.projectId || undefined, status: f.tab }) : Promise.resolve(null)),
    [selected, f.month, f.projectId, f.tab, data.ver.tasks],
  );
  const person = sum.data?.rankings.find((r) => r.employeeId === selected);
  const canAssignAny = can(me, "task.assign") || !!projects.data?.some((p) => p.isPm && p.status === "ACTIVE");

  const setStatus = (t: Task, s: TaskStatus) => run(async () => {
    try { await data.tasks.setStatus(t.id, s); toast.ok(s === "DONE" ? "Đã đánh dấu hoàn thành." : "Đã mở lại task."); } catch (e) { toast.err(e); }
  });
  const remove = () => run(async () => {
    try { await data.tasks.remove(removing!.id); setRemoving(null); toast.ok("Đã xóa task."); } catch (e) { toast.err(e); }
  });

  const k = sum.data?.kpi;
  const c = tasks.data?.counts;
  return (
    <>
      <div className="page-head">
        <div><h1>Hiệu suất & Task</h1><div className="sub">{fmtMonth(f.month)} · tính theo hạn hoàn thành</div></div>
        <span className="spacer" />
        <input className="input input-sm" type="month" value={f.month} onChange={(e) => e.target.value && setF({ month: e.target.value })} style={{ width: 160 }} />
        {canAssignAny && <Button variant="primary" icon="plus" onClick={() => setAssigning(true)}>Giao task</Button>}
      </div>

      <div className="kpis">
        <KpiCard label="Tổng task" value={k?.total ?? "—"} />
        <KpiCard label="Đang làm" value={k?.inProgress ?? "—"} tone="blue" />
        <KpiCard label="Quá hạn" value={k?.overdue ?? "—"} tone="red" />
        <KpiCard label="Hoàn thành" value={k?.done ?? "—"} tone="green" hint={k && k.total ? `${Math.round((k.done / k.total) * 100)}%` : undefined} />
      </div>

      <div className={viewTeam ? "split-wide" : ""}>
        {viewTeam && (
          <div className="card">
            <div className="card-head" style={{ flexWrap: "wrap" }}>
              <h3>Xếp hạng khối lượng</h3><span className="spacer" />
              <select className="input input-sm" style={{ width: 130 }} value={f.sort} onChange={(e) => setF({ sort: e.target.value })}>
                <option value="total_desc">Nhiều task nhất</option><option value="overdue_desc">Quá hạn nhiều</option><option value="pct_asc">Hoàn thành thấp</option>
              </select>
            </div>
            <div className="row wrap" style={{ padding: "10px 12px", borderBottom: "1px solid var(--line)" }}>
              <select className="input input-sm" style={{ flex: 1 }} value={f.deptId} onChange={(e) => setF({ deptId: e.target.value, who: null })}>
                <option value="">Tất cả phòng ban</option><DeptOptions depts={depts.data ?? []} />
              </select>
              <select className="input input-sm" style={{ flex: 1 }} value={f.projectId} onChange={(e) => setF({ projectId: e.target.value, who: null })}>
                <option value="">Tất cả dự án</option>{projects.data?.map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
              </select>
            </div>
            <LoadState loading={sum.loading} error={sum.error} empty={!sum.data?.rankings.length} onRetry={sum.reload} emptyText="Chưa có task trong tháng.">
              <div className="wl-list">
                {sum.data?.rankings.map((r) => (
                  <button key={r.employeeId} type="button" className={`wl-item ${r.employeeId === selected ? "on" : ""}`} onClick={() => setF({ who: r.employeeId, tab: null })}>
                    <div className="row" style={{ width: "100%" }}>
                      <Avatar name={r.fullName} />
                      <div style={{ minWidth: 0, flex: 1 }}><div className="ellipsis"><b>{r.fullName}</b></div><div className="small muted ellipsis">{r.jobTitle}</div></div>
                      {r.overdue > 0 && <Badge tone="red">{r.overdue} trễ</Badge>}
                      <Badge tone="navy">{r.total} task</Badge>
                    </div>
                    <div className="row" style={{ width: "100%", gap: 10 }}>
                      <div style={{ flex: 1 }}><ProgressBar pct={r.completionPct} tone={r.completionPct >= 80 ? "green" : undefined} /></div>
                      <span className="small muted" style={{ whiteSpace: "nowrap" }}>{r.done}/{r.total} xong ({r.completionPct}%)</span>
                    </div>
                  </button>
                ))}
              </div>
            </LoadState>
          </div>
        )}

        <div className="card">
          <div className="card-head">
            <h3>{viewTeam ? (person ? `Task của ${person.fullName}` : "Task") : "Task của tôi"}</h3>
            <span className="spacer" />{person && <span className="small muted">{person.done}/{person.total} hoàn thành</span>}
          </div>
          <Tabs value={f.tab as Tab} onChange={(t) => setF({ tab: t })} tabs={[
            { value: "ALL", label: "Tất cả", count: c?.all }, { value: "IN_PROGRESS", label: "Đang làm", count: c?.inProgress },
            { value: "OVERDUE", label: "Quá hạn", count: c?.overdue }, { value: "DONE", label: "Hoàn thành", count: c?.done },
          ]} />
          <LoadState loading={tasks.loading} error={tasks.error} empty={!tasks.data?.items.length} onRetry={tasks.reload} emptyText={selected ? "Không có task." : "Chọn 1 nhân sự ở bảng bên trái."}>
            <div className="task-list">
              {tasks.data?.items.map((t) => (
                <div key={t.id} className="task-card">
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div className="ellipsis" title={t.title}><b>{t.title}</b></div>
                    <div className="sub ellipsis">
                      <span className="mono">{t.projectCode}</span> · {t.projectName} ·{" "}
                      {t.status === "DONE" && t.completedAt
                        ? <>Xong {fmtDate(t.completedAt.slice(0, 10))}</>
                        : <span style={{ color: t.displayStatus === "OVERDUE" ? "var(--red)" : undefined }}>Hạn {fmtDate(t.dueDate)}</span>}
                    </div>
                  </div>
                  <PriorityBadge p={t.priority} />
                  <TaskStatusMenu status={t.status} display={t.displayStatus} disabled={!t.canSetStatus || busy} onChange={(s) => setStatus(t, s)} />
                  <div className="row" style={{ gap: 0, width: 68, justifyContent: "flex-end" }}>
                    {t.canEdit && <Button size="sm" variant="ghost" icon="edit" aria-label="Sửa task" onClick={() => setEditing(t)} />}
                    {t.canEdit && t.status !== "DONE" && <Button size="sm" variant="ghost" icon="trash" aria-label="Xóa task" onClick={() => setRemoving(t)} />}
                  </div>
                </div>
              ))}
            </div>
          </LoadState>
        </div>
      </div>

      {assigning && <TaskFormModal onClose={() => setAssigning(false)} defaultAssignee={selected} />}
      {editing && <TaskFormModal task={editing} onClose={() => setEditing(null)} />}
      {removing && <ConfirmDialog title="Xóa task" danger busy={busy} confirmText="Xóa" onClose={() => setRemoving(null)} onConfirm={remove}
        message={<>Xóa task <b>{removing.title}</b>? Chỉ dùng khi giao nhầm. Task đã hoàn thành không xóa được.</>} />}
    </>
  );
}

/** 03B Giao task (task = undefined) hoặc Sửa task. Người nhận phải là thành viên dự án. */
export function TaskFormModal({ task, onClose, defaultAssignee, defaultProject }: { task?: Task; onClose: () => void; defaultAssignee?: string; defaultProject?: string }) {
  const data = useData();
  const toast = useToast();
  const [v, setV] = useState({
    projectId: task?.projectId ?? defaultProject ?? "", assigneeId: task?.assigneeId ?? "", title: task?.title ?? "",
    description: task?.description ?? "", priority: (task?.priority ?? "MEDIUM") as Priority, dueDate: task?.dueDate ?? todayVN(),
  });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();
  const projects = useAsync(() => data.projects.list({ status: "ACTIVE" }), [data.ver.projects]);
  const assignable = (projects.data ?? []).filter((p) => p.canAdmin || p.isPm);
  const detail = useAsync(() => (v.projectId ? data.projects.detail(v.projectId) : Promise.resolve(null)), [v.projectId, data.ver.projects]);
  const members = detail.data?.members ?? [];

  // Đổi dự án: giữ người nhận nếu vẫn là thành viên, không thì để trống (ưu tiên người đang xem).
  const pickProject = (pid: string) => setV((x) => ({ ...x, projectId: pid, assigneeId: "" }));
  const isCurrentMember = members.some((m) => m.employeeId === v.assigneeId);
  const assignee = isCurrentMember
    ? v.assigneeId
    : (defaultAssignee && members.some((m) => m.employeeId === defaultAssignee) ? defaultAssignee : "");
  const leftProject = !!task && !detail.loading && members.length > 0 && !members.some((m) => m.employeeId === task.assigneeId);
  const dateChanged = !task || v.dueDate !== task.dueDate; // sửa task quá hạn mà không đổi hạn thì không bắt hạn ≥ hôm nay
  const dateOk = !dateChanged || v.dueDate >= todayVN();
  const ok = v.projectId && assignee && v.title.trim() && dateOk;

  const submit = () => run(async () => {
    setError(null);
    try {
      const body = { assigneeId: assignee, title: v.title.trim(), description: v.description.trim(), priority: v.priority, ...(dateChanged ? { dueDate: v.dueDate } : {}) };
      if (task) await data.tasks.update(task.id, body); else await data.tasks.create({ ...body, projectId: v.projectId });
      toast.ok(task ? "Đã cập nhật task." : "Đã giao task.");
      onClose();
    } catch (e) { setError(errorText(e)); }
  });

  return (
    <Modal title={task ? "Sửa task" : "Giao task"} onClose={onClose} width={580}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!ok} onClick={submit}>{task ? "Lưu" : "Giao task"}</Button></>}>
      <div className="stack">
        {error && <div className="note err">{error}</div>}
        <Field label="Dự án" required>
          <select className="input" value={v.projectId} disabled={!!task} onChange={(e) => pickProject(e.target.value)}>
            <option value="">— Chọn dự án bạn quản lý —</option>
            {(task ? projects.data ?? [] : assignable).map((p) => <option key={p.id} value={p.id}>{p.code} · {p.name}</option>)}
          </select>
        </Field>
        <Field label="Người nhận" required
          error={leftProject && !assignee ? "Người nhận cũ đã rời dự án — chọn thành viên mới để giao lại." : null}
          hint={v.projectId && !members.length ? "Dự án chưa có thành viên." : "Chỉ thành viên dự án mới được giao."}>
          <select className="input" value={assignee} disabled={!v.projectId} onChange={(e) => setV({ ...v, assigneeId: e.target.value })}>
            <option value="">— Chọn —</option>
            {members.map((m) => <option key={m.employeeId} value={m.employeeId}>{m.fullName} · {m.jobTitle}{m.projectRole === "LEAD" ? " (PM)" : ""}</option>)}
          </select>
        </Field>
        <Field label="Tiêu đề" required><input className="input" value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} maxLength={200} /></Field>
        <Field label="Mô tả"><textarea className="input" value={v.description} onChange={(e) => setV({ ...v, description: e.target.value })} /></Field>
        <div className="grid2">
          <Field label="Ưu tiên"><select className="input" value={v.priority} onChange={(e) => setV({ ...v, priority: e.target.value as Priority })}>{(Object.keys(PRIORITY) as Priority[]).map((p) => <option key={p} value={p}>{PRIORITY[p].label}</option>)}</select></Field>
          <Field label="Hạn hoàn thành" required error={!dateOk ? "Hạn phải từ hôm nay trở đi." : null}>
            <input className="input" type="date" min={todayVN()} value={v.dueDate} onChange={(e) => setV({ ...v, dueDate: e.target.value })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}
