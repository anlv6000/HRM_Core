// Khung app: thanh bên + thanh trên (tìm kiếm toàn cục, menu người dùng).
// Ngoại lệ duy nhất trong components/ được dùng useData/useAuth (xem agent_rule/AGENTS.md).
import { useEffect, useRef, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { useData } from "@/contexts/DataContext";
import { useAsync, useDebounce } from "@/lib/hooks";
import { can, type Permission } from "@/lib/permissions";
import { fmtDate } from "@/lib/format";
import { Avatar, Icon, type IconName } from "./ui";
import { RoleBadge } from "./widgets";

/** Menu trái. `perm` để trống = ai cũng thấy. */
const NAV: { to: string; label: string; icon: IconName; perm?: Permission; section: string }[] = [
  { to: "/employees", label: "Nhân sự & báo cáo", icon: "users", perm: "employee.view", section: "Vận hành" },
  { to: "/performance", label: "Hiệu suất & Task", icon: "chart", section: "Vận hành" },
  { to: "/projects", label: "Dự án", icon: "folder", section: "Vận hành" },
  { to: "/reports", label: "Báo cáo ngày", icon: "report", section: "Vận hành" },
  { to: "/accounts", label: "Quản lý tài khoản", icon: "key", perm: "account.manage", section: "Quản trị" },
];

function GlobalSearch() {
  const data = useData();
  const nav = useNavigate();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const dq = useDebounce(q.trim(), 300);
  const res = useAsync(() => (dq.length >= 2 ? data.search(dq) : Promise.resolve(null)), [dq]);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const h = (e: MouseEvent) => box.current && !box.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const go = (path: string) => { setOpen(false); setQ(""); nav(path); };
  const r = res.data;
  const empty = r && !r.employees.length && !r.projects.length && !r.reports.length;

  return (
    <div className="search-box" ref={box}>
      <div className="row" style={{ position: "relative" }}>
        <span style={{ position: "absolute", left: 10, color: "var(--muted)", display: "flex" }}><Icon name="search" /></span>
        <input className="input" style={{ paddingLeft: 34 }} placeholder="Tìm nhân sự, dự án, báo cáo…" value={q}
          onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      </div>
      {open && dq.length >= 2 && (
        <div className="search-pop">
          {res.loading && !r && <div className="state"><span className="spinner" /></div>}
          {empty && <div className="state">Không tìm thấy kết quả.</div>}
          {!!r?.employees.length && <div className="grp">Nhân sự</div>}
          {r?.employees.map((e) => <button key={e.id} onClick={() => go(`/employees?emp=${e.id}`)}><b>{e.fullName}</b> <span className="muted small">{e.empCode} · {e.deptName}</span></button>)}
          {!!r?.projects.length && <div className="grp">Dự án</div>}
          {r?.projects.map((p) => <button key={p.id} onClick={() => go(`/projects?id=${p.id}`)}><b>{p.code}</b> {p.name}</button>)}
          {!!r?.reports.length && <div className="grp">Báo cáo</div>}
          {r?.reports.map((x) => <button key={x.id} onClick={() => go(`/reports?date=${x.date}`)}><b>{x.employeeName}</b> <span className="muted small">{fmtDate(x.date)}</span><div className="small ellipsis">{x.shortSummary}</div></button>)}
        </div>
      )}
    </div>
  );
}

function UserMenu() {
  const { me, logout } = useAuth();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  if (!me) return null;
  return (
    <div className="menu">
      <button className="row btn btn-ghost" style={{ height: 44 }} onClick={() => setOpen(!open)} onBlur={() => setTimeout(() => setOpen(false), 150)}>
        <Avatar name={me.fullName} />
        <div style={{ textAlign: "left", lineHeight: 1.2 }}><div>{me.fullName}</div><div className="small muted">{me.jobTitle}</div></div>
        <Icon name="chevD" />
      </button>
      {open && (
        <div className="menu-pop">
          <div style={{ padding: "6px 10px" }}><RoleBadge r={me.role} /></div>
          <button onClick={() => nav("/profile")}><Icon name="user" /> Hồ sơ cá nhân</button>
          <button onClick={async () => { await logout(); nav("/login", { replace: true }); }}><Icon name="logout" /> Đăng xuất</button>
        </div>
      )}
    </div>
  );
}

export function AppShell() {
  const { me } = useAuth();
  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand"><span className="brand-logo">HR</span> HRM Core</div>
        <nav className="nav">
          {NAV.filter((n) => !n.perm || can(me, n.perm)).map((n, i, list) => (
            <div key={n.to} style={{ display: "contents" }}>
              {(i === 0 || list[i - 1].section !== n.section) && <div className="nav-section">{n.section}</div>}
              <NavLink to={n.to}><Icon name={n.icon} /> {n.label}</NavLink>
            </div>
          ))}
          <div className="nav-section">Cá nhân</div>
          <NavLink to="/profile"><Icon name="user" /> Hồ sơ cá nhân</NavLink>
        </nav>
        <div className="sidebar-foot small">{me?.deptName}</div>
      </aside>
      <div className="main">
        <header className="topbar"><GlobalSearch /><span className="spacer" /><UserMenu /></header>
        <main className="content"><Outlet /></main>
      </div>
    </div>
  );
}
