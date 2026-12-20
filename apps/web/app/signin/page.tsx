"use client";
import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { roles, titles } from "@/lib/fixtures";
import { api } from "@/lib/api";
import { demoPath } from "@/lib/demoPaths";
import { Logo, icons } from "@/components/shared";
const purpose = [
  "Estimate demand, adjust servings and record leftovers.",
  "Document surplus and submit a batch for human review.",
  "Check evidence, reserve meals and replan disrupted trips.",
  "Accept a route, confirm pickup and flag delays.",
  "Manage demand, accept a match and verify each receipt.",
  "Track eligible material from collection to processing.",
];
function Sketch({ i }: { i: number }) {
  const Icon = icons[i];
  return (
    <svg viewBox="0 0 180 78" className="wire">
      <path
        fill="none"
        stroke="#ff863d"
        strokeWidth="2"
        d={
          [
            "M5 64 Q40 14 65 37 T156 10",
            "M12 29 H92 L82 64 H22 Z M15 20 H88",
            "M16 42 L65 11 L115 51 L53 65 Z M16 42 L115 51",
            "M8 58 Q90 -28 90 34 T167 57",
            "M6 55H100 M6 44H72 M6 33H48",
            "M80 60 A30 30 0 1 1 83 19 L90 6 M83 19 L67 16",
          ][i]
        }
      />
      {i === 2 &&
        [
          [16, 42],
          [65, 11],
          [115, 51],
          [53, 65],
        ].map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r={6} fill="#f4a340" />
        ))}
      <Icon x={125} y={22} width={40} height={40} strokeWidth={1.3} />
    </svg>
  );
}
export default function Signin() {
  const [i, set] = useState(0),
    [err, error] = useState(""),
    router = useRouter();
  return (
    <main className="signin">
      <Logo />
      <section>
        <div>
          <small>Demo mode · Six roles</small>
          <h1>Choose a workspace.</h1>
          <p>One shared replay in this tab. No real sign-in.</p>
        </div>
        <div className="rolePreview" key={i}>
          <small>{titles[i]}</small>
          <p>{purpose[i]}</p>
        </div>
      </section>
      <div className="roleGrid">
        {roles.map((r, j) => (
          <button
            key={r}
            onFocus={() => set(j)}
            onMouseEnter={() => set(j)}
            aria-pressed={i === j}
            onClick={async () => {
              if (!navigator.onLine)
                return error("Reconnect to open the workspace.");
              await api.health();
              router.push(demoPath(r));
            }}
          >
            <Sketch i={j} />
            <div className="row">
              <h3>{r}</h3>
              <ArrowUpRight />
            </div>
            <span>{titles[j]}</span>
          </button>
        ))}
      </div>
      <Link className="auth-demo-entry" href="/partner-access/">Preview partner sign-in <ArrowUpRight size={17}/></Link>
      {err && <p role="alert">{err}</p>}
    </main>
  );
}
