// Bộ nhớ đệm (cache) cho DataContext. Người bảo trì thường KHÔNG cần sửa file này.
//
//  cached(nhóm, thamSố, hàmGọi)  → trả kết quả trong cache nếu còn hạn (mặc định 60 giây),
//                                   nếu đang có request giống hệt thì dùng chung (không gọi 2 lần).
//  xoaNhom([...nhóm])            → xóa cache của các nhóm. Request cũ đang bay về muộn sẽ KHÔNG ghi đè
//                                   lại cache (nhờ bộ đếm "thế hệ" của từng nhóm).
import { config } from "@/config";

export type Group =
  | "departments" | "osa" | "employee" | "projects" | "tasks" | "performance" | "reports" | "accounts" | "profile";
export const ALL_GROUPS: Group[] = ["departments", "osa", "employee", "projects", "tasks", "performance", "reports", "accounts", "profile"];

export function createCache() {
  const store = new Map<string, { value: unknown; at: number }>();
  const inflight = new Map<string, Promise<unknown>>();
  const gen = new Map<Group, number>();

  function cached<T>(group: Group, params: unknown, fetcher: () => Promise<T>, ttl = config.CACHE_TTL_MS): Promise<T> {
    const key = `${group}|${JSON.stringify(params ?? null)}`;
    const hit = store.get(key);
    if (hit && Date.now() - hit.at < ttl) return Promise.resolve(hit.value as T);
    const running = inflight.get(key);
    if (running) return running as Promise<T>;

    const myGen = gen.get(group) ?? 0;
    const p: Promise<T> = fetcher()
      .then((value) => {
        if ((gen.get(group) ?? 0) === myGen) store.set(key, { value, at: Date.now() });
        return value;
      })
      .finally(() => { if (inflight.get(key) === p) inflight.delete(key); });
    inflight.set(key, p);
    return p;
  }

  function xoaNhom(groups: Group[]) {
    for (const g of groups) {
      gen.set(g, (gen.get(g) ?? 0) + 1);
      for (const k of [...store.keys()]) if (k.startsWith(g + "|")) store.delete(k);
      for (const k of [...inflight.keys()]) if (k.startsWith(g + "|")) inflight.delete(k);
    }
  }

  return { cached, xoaNhom, xoaHet: () => xoaNhom(ALL_GROUPS) };
}
