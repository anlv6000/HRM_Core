// Mảnh dùng chung giữa các trang mà CẦN dữ liệu (nên nằm ở pages/, không ở components/).
import { useState } from "react";
import { Button, Modal } from "@/components/ui";
import { TempPasswordBox } from "@/components/widgets";
import { useData } from "@/contexts/DataContext";
import { useAsync, useDebounce } from "@/lib/hooks";
import type { Department, EmployeeLite } from "@/types/api";

/** Ô tìm & chọn 1 nhân sự (API-32). `filter` thêm điều kiện như deptId, hasAccount. */
export function EmployeePicker({ value, onChange, filter, placeholder = "Gõ tên hoặc mã NV…", exclude = [] }: {
  value: { id: string; fullName: string } | null; onChange: (e: EmployeeLite | null) => void;
  filter?: Record<string, string | boolean>; placeholder?: string; exclude?: string[];
}) {
  const data = useData();
  const [q, setQ] = useState("");
  const dq = useDebounce(q.trim(), 300);
  const enabled = dq.length >= 2 || !!filter?.deptId;
  const res = useAsync(() => (enabled ? data.employees.search({ q: dq, limit: 8, ...filter }) : Promise.resolve([])), [dq, JSON.stringify(filter)]);

  if (value) {
    return (
      <div className="row input" style={{ justifyContent: "space-between" }}>
        <span className="ellipsis">{value.fullName}</span>
        <Button size="sm" variant="ghost" icon="x" onClick={() => onChange(null)} aria-label="Bỏ chọn" />
      </div>
    );
  }
  const items = (res.data ?? []).filter((e) => !exclude.includes(e.id));
  return (
    <div style={{ position: "relative" }}>
      <input className="input" placeholder={placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
      {enabled && (
        <div className="search-pop" style={{ top: 40 }}>
          {res.loading && !res.data && <div className="state"><span className="spinner" /></div>}
          {!res.loading && items.length === 0 && <div className="state">Không có kết quả.</div>}
          {items.map((e) => (
            <button key={e.id} type="button" onClick={() => { onChange(e); setQ(""); }}>
              <b>{e.fullName}</b> <span className="muted small">{e.empCode} · {e.jobTitle} · {e.deptName}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Hộp hiện mật khẩu tạm 1 lần (02C, 02D, 04B). */
export function TempPasswordModal({ title, who, password, expiresAt, onClose }: { title: string; who: string; password: string; expiresAt?: string | null; onClose: () => void }) {
  return (
    <Modal title={title} onClose={onClose} width={480} footer={<Button variant="primary" onClick={onClose}>Tôi đã lưu mật khẩu</Button>}>
      <div className="stack">
        <div>Mật khẩu tạm cho <b>{who}</b>:</div>
        <TempPasswordBox password={password} expiresAt={expiresAt} />
      </div>
    </Modal>
  );
}

/** <option> phòng ban, thụt lề theo cấp (dựa vào số dấu chấm trong code "cty.kd.b2b"). */
export function DeptOptions({ depts }: { depts: Department[] }) {
  return <>{[...depts].sort((a, b) => a.code.localeCompare(b.code)).map((d) => (
    <option key={d.id} value={d.id}>{"  ".repeat(d.code.split(".").length - 1)}{d.name}</option>
  ))}</>;
}
