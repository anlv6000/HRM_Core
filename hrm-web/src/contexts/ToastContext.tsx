import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { ApiError } from "@/api/client";

type Kind = "ok" | "err" | "info";
interface Toast { id: number; kind: Kind; text: string }
interface ToastApi { ok: (t: string) => void; info: (t: string) => void; err: (e: unknown) => void }

const Ctx = createContext<ToastApi | null>(null);

/** Lấy câu thông báo dễ hiểu từ lỗi bất kỳ (ApiError đã có message tiếng Việt từ server). */
export function errorText(e: unknown) {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return String(e);
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Kind, text: string) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l.slice(-3), { id, kind, text }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), kind === "err" ? 6000 : 3500);
  }, []);
  const api = useMemo<ToastApi>(() => ({
    ok: (t) => push("ok", t), info: (t) => push("info", t), err: (e) => push("err", errorText(e)),
  }), [push]);

  return (
    <Ctx.Provider value={api}>
      {children}
      <div className="toasts" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={`toast toast-${t.kind}`} onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}>{t.text}</div>
        ))}
      </div>
    </Ctx.Provider>
  );
}

export function useToast() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useToast phải nằm trong <ToastProvider>");
  return v;
}
