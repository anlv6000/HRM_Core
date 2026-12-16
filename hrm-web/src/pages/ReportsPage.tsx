// 06A Luồng báo cáo ngày · 06B Viết / sửa báo cáo (chỉ trong ngày hôm nay)
import { useEffect, useState } from "react";
import { Avatar, Button, Field, KpiCard, LoadState, Modal, Segmented, Tabs } from "@/components/ui";
import { DateFilterVN, DateLabel } from "@/components/widgets";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { errorText, useToast } from "@/contexts/ToastContext";
import { fmtDateTime, fmtTime, todayVN } from "@/lib/format";
import { useAction, useAsync, useUrlFilters } from "@/lib/hooks";
import { can } from "@/lib/permissions";
import { DeptOptions } from "./shared";

export function ReportsPage() {
  const data = useData();
  const { me } = useAuth();
  const viewTeam = can(me, "report.viewTeam");
  const canFilterDept = can(me, "performance.viewTeam");
  const [f, setF] = useUrlFilters({ tab: "all", date: todayVN(), status: "ALL", deptId: "", employeeId: "" });
  const activeTab = viewTeam && f.tab === "managed" ? "managed" : "all";
  const [writing, setWriting] = useState(false);
  const depts = useAsync(() => (canFilterDept ? data.departments() : Promise.resolve([])), [canFilterDept, data.ver.departments]);
  const feed = useAsync(
    () => data.reports.feed({
      date: f.date,
      status: viewTeam ? f.status : "ALL",
      deptId: activeTab === "all" && canFilterDept ? f.deptId : "",
      scope: activeTab === "managed" ? "SUBORDINATES" : "ALL",
      employeeId: viewTeam ? f.employeeId : "",
    }),
    [f.date, f.status, f.deptId, f.employeeId, activeTab, viewTeam, canFilterDept, data.ver.reports],
  );
  const mine = useAsync(() => data.reports.mine(todayVN()), [data.ver.reports]);
  const k = feed.data?.kpi;
  const managed = feed.data?.managedEmployees ?? [];
  const isToday = f.date === todayVN();

  return (
    <>
      <div className="page-head">
        <div><h1>Báo cáo công việc ngày</h1><div className="sub"><DateLabel d={f.date} /></div></div>
        <span className="spacer" />
        {mine.data && (
          mine.data.report
            ? <span className="small muted">Bạn đã nộp lúc {fmtTime(mine.data.report.submittedAt)}</span>
            : <span className="small" style={{ color: "var(--red)" }}>Bạn chưa nộp báo cáo hôm nay</span>
        )}
        <Button variant="primary" icon={mine.data?.report ? "edit" : "plus"} onClick={() => setWriting(true)}>
          {mine.data?.report ? "Sửa báo cáo hôm nay" : "Viết báo cáo hôm nay"}
        </Button>
      </div>

      {viewTeam && (
        <div className="card" style={{ marginBottom: 12 }}>
          <Tabs
            value={activeTab}
            onChange={(t) => setF({ tab: t, deptId: null, employeeId: null })}
            tabs={[
              { value: "all", label: "Báo cáo ngày" },
              { value: "managed", label: "Nhân sự quản lý", count: managed.length || undefined },
            ]}
          />
        </div>
      )}

      {viewTeam && (
        <div className="kpis">
          <KpiCard label="Đã nộp" value={k ? `${k.submittedCount}/${k.totalActive}` : "—"} tone="green" hint={k && k.totalActive ? `${Math.round((k.submittedCount / k.totalActive) * 100)}%` : undefined} />
          <KpiCard label="Chưa nộp" value={k?.missingCount ?? "—"} tone="red" />
          <KpiCard label="Có vướng mắc" value={k?.blockerCount ?? "—"} tone="amber" />
        </div>
      )}

      <div className="card card-pad row wrap" style={{ marginBottom: 12 }}>
        <DateFilterVN value={f.date} onChange={(d) => setF({ date: d })} />
        {viewTeam && (
          <>
            <Segmented value={f.status} onChange={(s) => setF({ status: s })} options={[
              { value: "ALL", label: "Tất cả" }, { value: "BLOCKER", label: "Có vướng mắc" }, { value: "MISSING", label: "Chưa nộp" },
            ]} />
            <span className="spacer" />
            {managed.length > 0 && (
              <select className="input input-sm" style={{ width: 220 }} value={f.employeeId} onChange={(e) => setF({ employeeId: e.target.value })}>
                <option value="">Tất cả nhân sự dưới quyền ({managed.length})</option>
                {managed.map((e) => <option key={e.id} value={e.id}>{e.fullName} · {e.jobTitle}</option>)}
              </select>
            )}
            {activeTab === "all" && canFilterDept && (
              <select className="input input-sm" style={{ width: 200 }} value={f.deptId} onChange={(e) => setF({ deptId: e.target.value, employeeId: null })}>
                <option value="">Tất cả phòng ban</option><DeptOptions depts={depts.data ?? []} />
              </select>
            )}
          </>
        )}
      </div>

      <div className={viewTeam ? "split-wide" : ""} style={viewTeam ? { gridTemplateColumns: "1fr 300px" } : undefined}>
        <div className="card">
          <LoadState loading={feed.loading} error={feed.error} empty={!feed.data} onRetry={feed.reload}>
            {viewTeam && f.status === "MISSING"
              ? <div className="state">Danh sách người chưa nộp ở cột bên phải.</div>
              : feed.data?.items.length === 0
                ? <div className="state">{viewTeam ? "Chưa có báo cáo nào" : "Bạn chưa nộp báo cáo"}{isToday ? " hôm nay" : " trong ngày này"}.</div>
                : feed.data?.items.map((r) => (
                  <article key={r.id} className="report-item">
                    <div className="row"><Avatar name={r.employeeName} /><div><b>{r.employeeName}</b><div className="small muted">{r.jobTitle} · {r.deptName}</div></div>
                      <span className="spacer" /><span className="small muted">{fmtDateTime(r.submittedAt)}</span></div>
                    <div style={{ marginTop: 8, fontWeight: 600 }}>{r.shortSummary}</div>
                    <div className="block"><b>Đã làm</b>{r.completedWork}</div>
                    {r.nextPlan && <div className="block"><b>Kế hoạch tiếp theo</b>{r.nextPlan}</div>}
                    {r.blocker && <div className="block blocker"><b>Vướng mắc</b>{r.blocker}</div>}
                  </article>
                ))}
          </LoadState>
        </div>
        {viewTeam && (
          <div className="card">
            <div className="card-head"><h3>Chưa nộp</h3><span className="spacer" /><span className="badge tone-red">{feed.data?.missingEmployees.length ?? 0}</span></div>
            {feed.data?.missingEmployees.length === 0 && <div className="state">Tất cả đã nộp 🎉</div>}
            {feed.data?.missingEmployees.map((e) => (
              <div key={e.id} className="row" style={{ padding: "8px 12px", borderBottom: "1px solid var(--line)" }}>
                <Avatar name={e.fullName} dot="red" /><div style={{ minWidth: 0 }}><div className="ellipsis">{e.fullName}</div><div className="small muted ellipsis">{e.jobTitle}</div></div>
              </div>
            ))}
          </div>
        )}
      </div>

      {writing && <ReportFormModal onClose={() => setWriting(false)} />}
    </>
  );
}

/** 06B — luôn là báo cáo của HÔM NAY. Ngày cũ chỉ xem, không sửa (server trả 409 nếu cố gửi). */
function ReportFormModal({ onClose }: { onClose: () => void }) {
  const data = useData();
  const toast = useToast();
  const today = todayVN();
  const mine = useAsync(() => data.reports.mine(today), [today]);
  const [v, setV] = useState({ shortSummary: "", completedWork: "", nextPlan: "", blocker: "" });
  const [error, setError] = useState<string | null>(null);
  const { busy, run } = useAction();

  useEffect(() => {
    const r = mine.data?.report;
    if (r) setV({ shortSummary: r.shortSummary, completedWork: r.completedWork, nextPlan: r.nextPlan, blocker: r.blocker });
  }, [mine.data]);

  const ok = v.shortSummary.trim() && v.shortSummary.length <= 120 && v.completedWork.trim();
  const submit = () => run(async () => {
    setError(null);
    try {
      await data.reports.submit({ reportDate: today, shortSummary: v.shortSummary.trim(), completedWork: v.completedWork.trim(), nextPlan: v.nextPlan.trim(), blocker: v.blocker.trim() });
      toast.ok("Đã nộp báo cáo. Message đã hiện trên Tháp OSA.");
      onClose();
    } catch (e) { setError(errorText(e)); }
  });

  return (
    <Modal title={<>Báo cáo ngày <DateLabel d={today} /></>} onClose={onClose} width={620}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant="primary" busy={busy} disabled={!ok || mine.loading} onClick={submit}>{mine.data?.report ? "Cập nhật" : "Nộp báo cáo"}</Button></>}>
      <LoadState loading={mine.loading} error={mine.error} empty={!mine.data} onRetry={mine.reload}>
        <div className="stack">
          {error && <div className="note err">{error}</div>}
          <div className="note">Chỉ nộp và sửa được báo cáo trong ngày hôm nay. Qua 0h sẽ khóa.</div>
          <Field label="Message tóm tắt" required hint={`${v.shortSummary.length}/120 · hiện trên Tháp OSA`} error={v.shortSummary.length > 120 ? "Tối đa 120 ký tự." : null}>
            <input className="input" value={v.shortSummary} onChange={(e) => setV({ ...v, shortSummary: e.target.value })} placeholder="VD: Chốt xong hợp đồng ABC, đang chờ ký" />
          </Field>
          <Field label="Công việc đã làm" required><textarea className="input" rows={4} value={v.completedWork} onChange={(e) => setV({ ...v, completedWork: e.target.value })} /></Field>
          <Field label="Kế hoạch tiếp theo"><textarea className="input" rows={3} value={v.nextPlan} onChange={(e) => setV({ ...v, nextPlan: e.target.value })} /></Field>
          <Field label="Vướng mắc / cần hỗ trợ" hint="Có nội dung → quản lý thấy ở bộ lọc 'Có vướng mắc'."><textarea className="input" rows={2} value={v.blocker} onChange={(e) => setV({ ...v, blocker: e.target.value })} /></Field>
        </div>
      </LoadState>
    </Modal>
  );
}
