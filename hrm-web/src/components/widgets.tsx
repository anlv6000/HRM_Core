// Các mảnh giao diện riêng của HRM (vẫn chỉ nhận props, không gọi dữ liệu).
import { useEffect, useRef, useState } from "react";
import { config } from "@/config";
import { ACC_STATUS, EMP_STATUS, PRIORITY, PROJECT_STATUS, REPORT_STATUS, ROLE, TASK_STATUS } from "@/lib/enums";
import { addDays, fmtDate, fmtDateTime, todayVN, weekdayVN } from "@/lib/format";
import type { AccStatus, EmpStatus, Priority, ProjectDisplayStatus, ReportStatus, Role, TaskDisplayStatus, TaskStatus } from "@/types/api";
import { Badge, Button, Dot, Icon } from "./ui";

// ---------- Huy hiệu trạng thái ----------
export const ReportBadge = ({ s }: { s: ReportStatus }) => <Badge tone={REPORT_STATUS[s].tone}><Dot tone={REPORT_STATUS[s].tone} />{REPORT_STATUS[s].label}</Badge>;
export const EmpStatusBadge = ({ s }: { s: EmpStatus }) => <Badge tone={EMP_STATUS[s].tone}>{EMP_STATUS[s].label}</Badge>;
export const AccStatusBadge = ({ s }: { s: AccStatus }) => <Badge tone={ACC_STATUS[s].tone}>{ACC_STATUS[s].label}</Badge>;
export const RoleBadge = ({ r }: { r: Role }) => <Badge tone={ROLE[r].tone}>{ROLE[r].label}</Badge>;
export const ProjectStatusBadge = ({ s }: { s: ProjectDisplayStatus }) => <Badge tone={PROJECT_STATUS[s].tone}>{PROJECT_STATUS[s].label}</Badge>;
export const TaskStatusBadge = ({ s }: { s: TaskDisplayStatus }) => <Badge tone={TASK_STATUS[s].tone}>{TASK_STATUS[s].label}</Badge>;
export const PriorityBadge = ({ p }: { p: Priority }) => <Badge tone={PRIORITY[p].tone}>{PRIORITY[p].label}</Badge>;

/** Chú thích màu báo cáo cho trang 02A (kèm số lượng nếu có). */
export function ReportLegend({ counts }: { counts?: { submitted: number; missing: number; onLeave: number } }) {
  return (
    <div className="legend">
      <span className="row"><Dot tone="green" /> Đã nộp{counts && ` (${counts.submitted})`}</span>
      <span className="row"><Dot tone="red" /> Chưa nộp{counts && ` (${counts.missing})`}</span>
      <span className="row"><Dot tone="gray" /> Nghỉ phép{counts && ` (${counts.onLeave})`}</span>
    </div>
  );
}

// ---------- Chọn ngày (không cho chọn tương lai) ----------
export function DateFilterVN({ value, onChange, label }: { value: string; onChange: (d: string) => void; label?: string }) {
  const today = todayVN();
  return (
    <div className="row" style={{ gap: 6 }}>
      <Button size="sm" icon="chevL" onClick={() => onChange(addDays(value, -1))} aria-label="Ngày trước" />
      <label className={`fchip ${value !== today ? "on" : ""}`}>
        {label && <span>{label}:</span>}<span>{value === today ? `Hôm nay (${fmtDate(value)})` : `${weekdayVN(value)}, ${fmtDate(value)}`}</span><span className="caret">▾</span>
        <input type="date" value={value} max={today} aria-label="Chọn ngày"
          onClick={(e) => { try { e.currentTarget.showPicker?.(); } catch { /* trình duyệt cũ */ } }}
          onChange={(e) => e.target.value && onChange(e.target.value > today ? today : e.target.value)} />
      </label>
      <Button size="sm" icon="chevR" disabled={value >= today} onClick={() => onChange(addDays(value, 1))} aria-label="Ngày sau" />
    </div>
  );
}

// ---------- Down-tab trạng thái Task ----------
export function TaskStatusMenu({ status, display, disabled, onChange }: { status: TaskStatus; display: TaskDisplayStatus; disabled?: boolean; onChange: (s: TaskStatus) => void }) {
  const st = TASK_STATUS[display];
  return (
    <span className={`status-pill tone-${st.tone}`} title={disabled ? undefined : "Bấm để đổi trạng thái"}>
      {st.label}{!disabled && " ▾"}
      {!disabled && (
        <select value={status} aria-label="Trạng thái task" onChange={(e) => onChange(e.target.value as TaskStatus)}>
          <option value="IN_PROGRESS">{display === "OVERDUE" ? "Quá hạn (đang làm)" : "Đang làm"}</option>
          <option value="DONE">Hoàn thành</option>
        </select>
      )}
    </span>
  );
}

// ---------- Mật khẩu tạm: chỉ hiện 1 lần ----------
export function TempPasswordBox({ password, expiresAt }: { password: string; expiresAt?: string | null }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try { await navigator.clipboard.writeText(password); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* trình duyệt chặn: người dùng tự chép */ }
  };
  return (
    <div className="stack">
      <div className="temp-pass">
        <span className="mono" aria-label="Mật khẩu tạm">{password}</span>
        <Button size="sm" icon={copied ? "check" : "copy"} onClick={copy}>{copied ? "Đã chép" : "Sao chép"}</Button>
      </div>
      <div className="note warn">
        Mật khẩu này <b>chỉ hiển thị 1 lần</b>. Gửi trực tiếp cho nhân sự qua kênh an toàn; họ phải đổi mật khẩu ở lần đăng nhập đầu.
        {expiresAt && <> Hết hạn lúc <b>{fmtDateTime(expiresAt)}</b>.</>}
      </div>
    </div>
  );
}

// ---------- Cloudflare Turnstile ----------
declare global {
  interface Window { turnstile?: { render: (el: HTMLElement, o: object) => string; remove: (id: string) => void; reset: (id: string) => void } }
}
/**
 * Ô chống bot. Chưa cấu hình TURNSTILE_SITEKEY (chạy với hrm-mock) → bỏ qua, trả token giả "dev-bypass".
 * `resetKey` đổi giá trị → widget làm mới (dùng sau mỗi lần đăng nhập sai, vì token chỉ dùng 1 lần).
 */
export function TurnstileBox({ onToken, resetKey }: { onToken: (t: string | null) => void; resetKey?: number }) {
  const el = useRef<HTMLDivElement>(null);
  const bypass = config.DEV_BYPASS_TURNSTILE;

  useEffect(() => {
    if (bypass) { onToken("dev-bypass"); return; }
    let widgetId: string | null = null;
    const mount = () => {
      if (!el.current || !window.turnstile) return;
      widgetId = window.turnstile.render(el.current, {
        sitekey: config.TURNSTILE_SITEKEY, language: "vi",
        callback: (t: string) => onToken(t), "expired-callback": () => onToken(null), "error-callback": () => onToken(null),
      });
    };
    if (window.turnstile) mount();
    else {
      const s = document.createElement("script");
      s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      s.async = true; s.onload = mount;
      document.head.appendChild(s);
    }
    return () => { if (widgetId && window.turnstile) window.turnstile.remove(widgetId); };
  }, [bypass, onToken, resetKey]);

  if (bypass) return <div className="turnstile-dev"><Icon name="shield" /> Chế độ dev: chưa cấu hình Turnstile nên bỏ qua kiểm tra chống bot.</div>;
  return <div ref={el} />;
}

/** "15/12/2026 · Thứ 3" */
export const DateLabel = ({ d }: { d: string }) => <span>{fmtDate(d)} · {weekdayVN(d)}</span>;
