// Bộ UI dùng chung, KHÔNG gọi dữ liệu (chỉ nhận props). Mỗi component vài dòng — đọc là hiểu.
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import type { Tone } from "@/lib/enums";
import { initials } from "@/lib/format";

// ---------- Icon (SVG nét mảnh, không cần thư viện) ----------
const PATHS = {
  users: "M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  chart: "M3 3v18h18M7 16v-5M12 16V8M17 16v-8",
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  report: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5",
  key: "M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.78 7.78 5.5 5.5 0 0 1 7.78-7.78zM15.5 7.5l3 3L22 7l-3-3",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35",
  plus: "M12 5v14M5 12h14",
  x: "M18 6 6 18M6 6l12 12",
  check: "M20 6 9 17l-5-5",
  chevL: "M15 18l-6-6 6-6",
  chevR: "M9 18l6-6-6-6",
  chevD: "M6 9l6 6 6-6",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
  copy: "M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1",
  edit: "M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z",
  trash: "M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6",
  refresh: "M23 4v6h-6M1 20v-6h6M3.5 9a9 9 0 0 1 14.8-3.4L23 10M1 14l4.7 4.4A9 9 0 0 0 20.5 15",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z",
  cal: "M8 2v4M16 2v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
} as const;
export type IconName = keyof typeof PATHS;
export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={PATHS[name]} />
    </svg>
  );
}

// ---------- Nút ----------
type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "soft" | "warn"; size?: "md" | "sm" | "lg"; icon?: IconName; busy?: boolean; block?: boolean;
};
export function Button({ variant = "secondary", size = "md", icon, busy, block, children, className = "", disabled, ...rest }: BtnProps) {
  return (
    <button type="button" className={`btn btn-${variant} ${size !== "md" ? "btn-" + size : ""} ${block ? "btn-block" : ""} ${!children ? "btn-icon" : ""} ${className}`} disabled={disabled || busy} {...rest}>
      {busy ? <span className="spinner" style={{ width: 14, height: 14, borderWidth: 2 }} /> : icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

// ---------- Ô nhập có nhãn ----------
export function Field({ label, required, hint, error, children }: { label: string; required?: boolean; hint?: ReactNode; error?: string | null; children: ReactNode }) {
  return (
    <div className="field">
      <label>{label}{required && <span className="req"> *</span>}</label>
      {children}
      {error ? <span className="error">{error}</span> : hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/** Ô mật khẩu có nút "Hiện/Ẩn". */
export function PasswordInput({ value, onChange, autoComplete }: { value: string; onChange: (v: string) => void; autoComplete?: string }) {
  const [show, setShow] = useState(false);
  return (
    <div className="pw-wrap">
      <input className="input" type={show ? "text" : "password"} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} />
      <button type="button" onClick={() => setShow(!show)} tabIndex={-1}>{show ? "Ẩn" : "Hiện"}</button>
    </div>
  );
}

/** Nhóm nút chọn 1 (thay cho tab/radio nhỏ). */
export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void }) {
  return (
    <div className="seg" role="radiogroup">
      {options.map((o) => (
        <button key={o.value} type="button" className={o.value === value ? "on" : ""} onClick={() => onChange(o.value)} role="radio" aria-checked={o.value === value}>{o.label}</button>
      ))}
    </div>
  );
}

/** Chip lọc kiểu Figma: "Phòng ban: Khối Kinh doanh ▾". */
export function FilterChip<T extends string>({ label, value, options, onChange, active }: {
  label?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; active?: boolean;
}) {
  const cur = options.find((o) => o.value === value)?.label ?? "";
  return (
    <label className={`fchip ${active ? "on" : ""}`}>
      {label && <span>{label}:</span>}<span>{cur}</span><span className="caret">▾</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} aria-label={label}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

/** Nhóm nút dạng viên thuốc (lọc nhóm 02A). */
export function Pills<T extends string>({ value, items, onChange }: { value: T; items: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return <div className="pills">{items.map((i) => <button key={i.value} type="button" className={i.value === value ? "on" : ""} onClick={() => onChange(i.value)}>{i.label}</button>)}</div>;
}

export function Tabs<T extends string>({ value, tabs, onChange }: { value: T; tabs: { value: T; label: string; count?: number }[]; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.value} className={t.value === value ? "on" : ""} onClick={() => onChange(t.value)}>
          {t.label}{t.count !== undefined && <span className="n">{t.count}</span>}
        </button>
      ))}
    </div>
  );
}

// ---------- Hiển thị ----------
export const Badge = ({ tone = "gray", children }: { tone?: Tone; children: ReactNode }) => <span className={`badge tone-${tone}`}>{children}</span>;
export const Dot = ({ tone, title }: { tone: Tone; title?: string }) => <span className={`dot tone-${tone}`} title={title} />;
export function Avatar({ name, dot, lg, blue }: { name: string; dot?: Tone; lg?: boolean; blue?: boolean }) {
  return <span className={`avatar ${lg ? "lg" : ""} ${blue ? "blue" : ""}`}>{initials(name)}{dot && <Dot tone={dot} />}</span>;
}
export function AvatarStack({ names, total }: { names: string[]; total: number }) {
  const shown = names.slice(0, 4);
  return (
    <div className="avatar-stack">
      {shown.map((n, i) => <Avatar key={i} name={n} />)}
      {total > shown.length && <span className="avatar more">+{total - shown.length}</span>}
    </div>
  );
}
export function ProgressBar({ pct, tone }: { pct: number; tone?: "red" | "green" }) {
  return <div className={`progress ${tone ? "tone-" + tone : ""}`}><div style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} /></div>;
}
export function KpiCard({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className={`card kpi ${tone ? "tone-" + tone : ""}`}>
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {hint && <div className="kpi-hint">{hint}</div>}
    </div>
  );
}

/** Bọc phần nội dung đang tải: lần đầu hiện spinner, lỗi hiện thông báo + nút thử lại, đang tải lại thì làm mờ. */
export function LoadState({ loading, error, empty, onRetry, children, emptyText = "Không có dữ liệu." }: {
  loading: boolean; error: Error | null; empty?: boolean; onRetry?: () => void; children: ReactNode; emptyText?: string;
}) {
  if (error && !loading) return <div className="state error">{error.message} {onRetry && <Button size="sm" onClick={onRetry}>Thử lại</Button>}</div>;
  if (empty && loading) return <div className="state"><span className="spinner" /></div>;
  if (empty) return <div className="state">{emptyText}</div>;
  return <div className={loading ? "reloading" : ""}>{children}</div>;
}

export function Pagination({ page, totalPages, onChange }: { page: number; totalPages: number; onChange: (p: number) => void }) {
  if (totalPages <= 1) return null;
  return (
    <div className="pager">
      <span className="muted">Trang {page}/{totalPages}</span>
      <Button size="sm" icon="chevL" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Trang trước" />
      <Button size="sm" icon="chevR" disabled={page >= totalPages} onClick={() => onChange(page + 1)} aria-label="Trang sau" />
    </div>
  );
}

// ---------- Modal & Drawer ----------
function useEsc(onClose: () => void) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [onClose]);
}
export function Modal({ title, onClose, footer, children, width }: { title: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode; width?: number }) {
  useEsc(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal style={width ? { width: `min(${width}px, calc(100vw - 32px))` } : undefined}>
        <div className="modal-head"><h2>{title}</h2><span className="spacer" /><Button variant="ghost" icon="x" onClick={onClose} aria-label="Đóng" /></div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>
  );
}
export function Drawer({ title, onClose, footer, children, className = "" }: { title: ReactNode; onClose: () => void; footer?: ReactNode; children: ReactNode; className?: string }) {
  useEsc(onClose);
  return (
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className={`drawer ${className}`} role="dialog" aria-modal>
        <div className="drawer-head"><h2 className="ellipsis">{title}</h2><span className="spacer" /><Button variant="ghost" icon="x" onClick={onClose} aria-label="Đóng" /></div>
        <div className="drawer-body">{children}</div>
        {footer && <div className="drawer-foot">{footer}</div>}
      </aside>
    </div>
  );
}
export function ConfirmDialog({ title, message, confirmText = "Xác nhận", danger, busy, onConfirm, onClose }: {
  title: string; message: ReactNode; confirmText?: string; danger?: boolean; busy?: boolean; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal title={title} onClose={onClose} width={440}
      footer={<><Button onClick={onClose}>Hủy</Button><Button variant={danger ? "danger" : "primary"} busy={busy} onClick={onConfirm}>{confirmText}</Button></>}>
      <div>{message}</div>
    </Modal>
  );
}
