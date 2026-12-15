// Tháp OSA 3 tầng (02A) — bám Figma: Lãnh đạo → Trưởng nhóm → Chuyên viên (thu gọn theo nhóm / mở rộng dạng lưới).
// Chỉ vẽ — dữ liệu và bộ lọc do EmployeesPage truyền vào.
import type { ReactNode } from "react";
import { REPORT_STATUS } from "@/lib/enums";
import { fmtDate, fmtTime } from "@/lib/format";
import type { OsaPyramid as Osa, PersonCard } from "@/types/api";
import { Avatar, AvatarStack, Badge, Button, Dot, Pills } from "./ui";

export type OsaView = "collapsed" | "expanded";

/** Dòng message dưới thẻ: vàng = message báo cáo, đỏ = chưa nộp / đã nghỉ, xám = nghỉ phép. */
function Msg({ p, date }: { p: PersonCard; date: string }) {
  if (p.status === "INACTIVE") return <div className="msgbox red ellipsis">Đã nghỉ việc</div>;
  if (p.shortMsg) return <div className="msgbox ellipsis" title={p.shortMsg}>{p.shortMsg}</div>;
  if (p.reportStatus === "ON_LEAVE") return <div className="msgbox gray ellipsis">Nghỉ phép ngày {fmtDate(date)}</div>;
  if (p.reportStatus === "MISSING") return <div className="msgbox red ellipsis">Chưa nộp báo cáo ngày {fmtDate(date)}</div>;
  return <div className="msgbox ellipsis">Đã nộp báo cáo</div>;
}

function PCard({ p, date, title, chip, chipBlue, leader, dimmed, lead, onClick }: {
  p: PersonCard; date: string; title: string; chip?: string; chipBlue?: boolean; leader?: boolean; dimmed?: boolean; lead?: string; onClick: () => void;
}) {
  const st = REPORT_STATUS[p.reportStatus];
  return (
    <button type="button" className={`pcard ${leader ? "leader" : ""} ${dimmed ? "dimmed" : ""}`} onClick={onClick}
      title={`${p.fullName} — ${st.label}${p.submittedAt ? " lúc " + fmtTime(p.submittedAt) : ""}`}>
      <div className="top">
        <Avatar name={p.fullName} />
        <div style={{ minWidth: 0 }}>
          <div className="name ellipsis">{p.fullName}</div>
          <div className="title ellipsis">{title}</div>
          {lead && <div className="lead ellipsis">↳ {lead}</div>}
        </div>
      </div>
      <div className="corner">{chip && <span className={`chip ${chipBlue ? "blue" : ""}`}>{chip}</span>}<Dot tone={st.tone} title={st.label} /></div>
      <Msg p={p} date={date} />
    </button>
  );
}

export function OsaPyramid({ osa, view, group, dateSlot, onView, onGroup, onSelect, onPage }: {
  osa: Osa; view: OsaView; group: string | null; dateSlot: ReactNode;
  onView: (v: OsaView) => void; onGroup: (teamId: string | null) => void; onSelect: (empId: string) => void; onPage: (p: number) => void;
}) {
  const { tier1Leader: lead, tier2Leads, tier3Summary, tier3Employees: t3 } = osa;
  const n = tier2Leads.length;
  const tier3Total = tier3Summary.reduce((s, t) => s + t.total, 0);
  const cols = Math.min(Math.max(n, 1), 3);
  const leadOf = (teamId: string | null) => tier2Leads.find((t) => t.teamId === teamId)?.fullName;
  const from = t3.total ? (t3.page - 1) * 8 + 1 : 0;
  const to = Math.min(t3.page * 8, t3.total);

  return (
    <div className="card osa-card">
      <div className="osa-date">{dateSlot}</div>

      {lead && (
        <>
          <span className="osa-head-pill">Trưởng đơn vị / Điều hành</span>
          <PCard p={lead} date={osa.date} leader dimmed={lead.dimmed} title={`${lead.jobTitle} • Trưởng đơn vị`} chip={`${lead.subCount} cấp dưới`} onClick={() => onSelect(lead.id)} />
        </>
      )}

      {n > 0 && (
        <>
          <div className="osa-connector" aria-hidden>
            {lead && <span className="v" />}
            {n > 1 && <span className="h" style={{ left: `${50 / n}%`, right: `${50 / n}%` }} />}
            {tier2Leads.map((_, i) => <span key={i} className="drop" style={{ left: `${((i + 0.5) / n) * 100}%` }} />)}
            <span className="label">Quản lý nhóm (Team Leads)</span>
          </div>
          <div className="tier2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {tier2Leads.map((t) => (
              <PCard key={t.id} p={t} date={osa.date} dimmed={t.dimmed} title={`${t.jobTitle}`} chip={`${t.memberCount} NV`} chipBlue onClick={() => onSelect(t.id)} />
            ))}
          </div>
        </>
      )}

      <div className="tier-sep" />

      {view === "collapsed" ? (
        <div className="collapsed-box">
          <div className="tier3-bar">
            <span className="bar-pill blue">Nhân sự tuyến dưới (phiên bản rút gọn — {tier3Total} nhân sự)</span>
            <span className="spacer" />
            <Button variant="primary" onClick={() => onView("expanded")}>Mở rộng xem tất cả {tier3Total} nhân sự ▸</Button>
          </div>
          <div className="team-grid" style={{ gridTemplateColumns: `repeat(${Math.min(tier3Summary.length, 3)}, minmax(0, 1fr))` }}>
            {tier3Summary.map((s) => (
              <div key={s.teamId} className="team-card">
                <div className="row"><b className="ellipsis">{s.team}</b><span className="spacer" /><span className="badge tone-gray">{s.total} chuyên viên</span></div>
                <AvatarStack names={s.preview.map((x) => x.fullName)} total={s.total} />
                <div className="row wrap" style={{ gap: 6 }}>
                  <Badge tone="green">{s.submitted} Đã nộp</Badge>
                  <Badge tone="red">{s.missing} Chưa nộp</Badge>
                  <Badge tone="gray">{s.onLeave} Nghỉ phép</Badge>
                </div>
                <Button variant="soft" block onClick={() => { onGroup(s.teamId); onView("expanded"); }}>Ấn mở xem {s.total} nhân sự {s.team.replace(/^Nhóm\s*/i, "")} ▸</Button>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="tier3-bar">
            <span className="bar-pill">Chuyên viên thực thi ({t3.total} nhân sự — hiển thị {t3.items.length} / trang {t3.page})</span>
            <span className="spacer" />
            <Pills value={group ?? ""} onChange={(g) => onGroup(g || null)}
              items={[{ value: "", label: `Tất cả (${tier3Total})` }, ...tier3Summary.map((s) => ({ value: s.teamId, label: `${s.team.replace(/^Nhóm\s*/i, "")} (${s.total})` }))]} />
            <button className="link-btn small" onClick={() => onView("collapsed")}>Thu gọn</button>
          </div>
          {t3.items.length === 0
            ? <div className="state">Không có nhân sự khớp bộ lọc.</div>
            : <div className="people-grid">
                {t3.items.map((p) => (
                  <PCard key={p.id} p={p} date={osa.date} title={p.jobTitle} lead={leadOf(p.teamId) ? `Lead: ${leadOf(p.teamId)}` : undefined} onClick={() => onSelect(p.id)} />
                ))}
              </div>}
          <div className="osa-foot">
            <span>Hiển thị {from}–{to} / {t3.total} nhân sự tuyến dưới • Ấn vào thẻ để mở hồ sơ chi tiết (02B)</span>
            <span className="spacer" />
            {t3.page > 1 && <button className="link-btn" onClick={() => onPage(t3.page - 1)}>‹ Trang trước</button>}
            <span>Trang {t3.page} / {Math.max(t3.totalPages, 1)}</span>
            {t3.page < t3.totalPages && <button className="link-btn" onClick={() => onPage(t3.page + 1)}>Xem tiếp +{t3.total - to} nhân sự ▸</button>}
          </div>
        </>
      )}
    </div>
  );
}
