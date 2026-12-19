"use client";
import Link from "next/link";
import {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  ReactNode,
} from "react";
import { seed } from "@/lib/fixtures";
import { api, Command } from "@/lib/api";
import type { Role, State } from "@/lib/types";
import {
  PackageCheck,
  X,
  ChefHat,
  HandHeart,
  MapPinned,
  Truck,
  House,
  Recycle,
} from "lucide-react";
export const icons = [ChefHat, HandHeart, MapPinned, Truck, House, Recycle];
export function Logo() {
  return (
    <Link className="brand" href="/">
      <img src="/logo.svg" width="38" alt="" />
      Nourvia
    </Link>
  );
}
type Demo = {
  s: State;
  run: (c: Command, role: Role, actor: string) => Promise<boolean>;
  busy: boolean;
  offline: boolean;
  toggle: () => void;
  reset: () => void;
  alert: (x: string) => void;
};
const Context = createContext<Demo>(null!);
export const useDemo = () => useContext(Context);
export function Provider({ children }: { children: ReactNode }) {
  const [s, set] = useState(seed),
    [busy, wait] = useState(false),
    [offline, simulate] = useState(false),
    [down, network] = useState(false),
    [msg, alert] = useState(""),
    [key, restart] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    const change = () => network(!navigator.onLine);
    change();
    window.addEventListener("online", change);
    window.addEventListener("offline", change);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator && !("NourviaNative" in window))
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      window.removeEventListener("online", change);
      window.removeEventListener("offline", change);
    };
  }, []);
  useEffect(() => {
    const id = setTimeout(() => alert(""), 5000);
    return () => clearTimeout(id);
  }, [msg]);
  async function run(c: Command, r: Role, a: string) {
    if (lock.current || offline || !navigator.onLine) return false;
    lock.current = true;
    wait(true);
    try {
      const next = await api.mutate(s, c, r, a);
      if (!navigator.onLine) throw Error("Offline · Retry when connected.");
      set(next);
      alert(next === s ? "Already recorded" : next.events[0].result);
      return true;
    } catch (e) {
      alert((e as Error).message);
      return false;
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  return (
    <Context.Provider
      value={{
        s,
        run,
        busy,
        offline: offline || down,
        toggle: () => simulate(!offline),
        reset: () => {
          if (confirm("Clear the entire demo and return to 20:00?")) {
            s.batches.forEach((b) => URL.revokeObjectURL(b.evidenceKey));
            api.reset();
            set(seed());
            restart(key + 1);
            alert("Replay reset");
          }
        },
        alert,
      }}
    >
      <div key={key}>{children}</div>
      {msg && (
        <button className="toast" role="alert" onClick={() => alert("")}>
          {msg}
          <X size={18} />
        </button>
      )}
    </Context.Provider>
  );
}
export function Badge({ children }: { children: ReactNode }) {
  return (
    <span
      className={
        "badge " +
        (/hold|pending|reserved|await|scheduled|replan|proposed/i.test(
          String(children),
        )
          ? "amber"
          : /reject|release|revoked|disposal|expired|unavailable/i.test(
                String(children),
              )
            ? "red"
            : "")
      }
    >
      {children}
    </span>
  );
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <PackageCheck size={32} />
      {children}
    </div>
  );
}
export function Field({
  label,
  value,
  on,
  min = 0,
  type = "text",
  options,
  step,
}: {
  label: string;
  value: string | number;
  on: (v: string) => void;
  min?: number;
  type?: string;
  options?: string[];
  step?: string;
}) {
  return (
    <label>
      {label}
      {options ? (
        <select value={value} onChange={(e) => on(e.target.value)}>
          {options.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : (
        <input
          required
          type={type}
          min={type === "number" ? min : undefined}
          step={step}
          value={value}
          onChange={(e) => on(e.target.value)}
        />
      )}
    </label>
  );
}
function Metric({ v }: { v: number | string }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (
      !el ||
      typeof v !== "number" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let frame = 0;
    const start = performance.now(),
      from = Number(el.dataset.value || 0);
    el.dataset.value = String(v);
    function draw(now: number) {
      const f = Math.min(1, (now - start) / 410);
      el!.textContent =
        f === 1
          ? String(v)
          : String(Math.round(from + ((v as number) - from) * f));
      if (f < 1) frame = requestAnimationFrame(draw);
    }
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [v]);
  return <strong ref={ref}>{v}</strong>;
}
export function Stats({ items }: { items: Record<string, string | number> }) {
  return (
    <div className="stats">
      {Object.entries(items).map(([k, v]) => (
        <div key={k}>
          <small>{k}</small>
          <Metric v={v} />
        </div>
      ))}
    </div>
  );
}
export type PanelProps = {
  actor: string;
  send: (c: Command) => Promise<boolean>;
};
