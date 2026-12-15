import { useCallback, useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";

/**
 * Gọi 1 hàm async và theo dõi kết quả. Đổi deps → gọi lại.
 * Khi đang tải lại, VẪN giữ data cũ (màn hình không nháy trắng). Response cũ về muộn sẽ bị bỏ qua.
 *   const osa = useAsync(() => data.employees.osa(q), [q.date, q.deptId, data.ver.osa]);
 */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | undefined>(undefined);
  const [error, setError] = useState<Error | null>(null);
  const [loading, setLoading] = useState(true);
  const [tick, setTick] = useState(0);
  const seq = useRef(0);

  useEffect(() => {
    const my = ++seq.current;
    setLoading(true);
    fn().then(
      (v) => { if (my === seq.current) { setData(v); setError(null); setLoading(false); } },
      (e) => { if (my === seq.current) { setError(e); setLoading(false); } },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { data, error, loading, reload };
}

/** Trả về giá trị sau khi người dùng ngừng gõ `ms` mili-giây. */
export function useDebounce<T>(value: T, ms = 300) {
  const [v, setV] = useState(value);
  useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}

/** Chạy 1 thao tác ghi (lưu, xóa...) với cờ busy để khóa nút, tránh bấm 2 lần. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const run = useCallback(async <R,>(fn: () => Promise<R>): Promise<R | undefined> => {
    setBusy(true);
    try { return await fn(); } finally { setBusy(false); }
  }, []);
  return { busy, run };
}

/**
 * Bộ lọc lưu trên URL (?date=...&deptId=...) → F5 không mất, gửi link cho người khác thấy đúng màn.
 *   const [f, setF] = useUrlFilters({ date: todayVN(), reportStatus: "ALL" });
 *   setF({ date: "2026-12-14" });     // đổi 1 khóa, giữ các khóa khác
 */
export function useUrlFilters<T extends Record<string, string>>(defaults: T) {
  const [sp, setSp] = useSearchParams();
  const values = Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, sp.get(k) ?? d])) as T;
  const set = useCallback((patch: Partial<Record<keyof T, string | null>>) => {
    setSp((prev) => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === null || v === undefined || v === "" || v === defaults[k]) next.delete(k); else next.set(k, String(v));
      }
      return next;
    }, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setSp]);
  return [values, set] as const;
}
