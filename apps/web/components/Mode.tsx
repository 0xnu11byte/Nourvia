"use client";
import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import type { Config } from "@/lib/cognito";
import { Provider } from "./shared";
import { isDemoPath } from "@/lib/demoPaths";
const Live = dynamic(() => import("./Live"), {
  ssr: false,
  loading: () => <p role="status">Opening secure workspace…</p>,
});
export default function Mode({ children }: { children: ReactNode }) {
  const path = usePathname();
  const publicPreview = path === "/" || isDemoPath(path);
  const [config, set] = useState<Config>();
  const [error, fail] = useState(false);
  useEffect(() => {
    if (publicPreview || config || error) return;
    const controller = new AbortController();
    fetch("/config.json", { cache: "no-store", signal: controller.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const c = await r.json();
        if (!["mock", "api"].includes(c.mode)) throw Error();
        set(c);
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, [publicPreview, config, error]);
  if (!publicPreview && config?.mode !== "mock")
    return config ? (
      <Live config={config} />
    ) : (
      <main className="signin">
        <p role="status">
          {error
            ? "Unable to load config.json. Check deployment and reload."
            : "Loading workspace…"}
        </p>
      </main>
    );
  return <Provider>{children}</Provider>;
}
