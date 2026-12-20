"use client";
import { motion, useReducedMotion } from "motion/react";
import { PanelLeft } from "lucide-react";
import { region } from "@/lib/region";
import { demoPath } from "@/lib/demoPaths";

import { useState, ComponentType } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
const DemoNova=dynamic(()=>import("./assistant/DemoNova"),{ssr:false});
import { RotateCcw, Wifi, WifiOff, Clock3, ArrowLeftRight } from "lucide-react";
import { Role } from "@/lib/types";
import { roles, titles, time } from "@/lib/fixtures";
import { useDemo, Logo, icons, PanelProps } from "./shared";
export default function Shell({
  role,
  Panel,
}: {
  role: Role;
  Panel: ComponentType<PanelProps>;
}) {
  const { s, offline, busy, toggle, run, reset } = useDemo();
  const [actor, select] = useState(
    role === "shelter" ? "B" : role === "volunteer" ? "V1" : (role as string),
  );
  const [mini, toggleRail] = useState(false),
    reduce = useReducedMotion();
  const index = roles.indexOf(role);
  return (
    <main className={"workspace " + role + (mini ? " mini" : "")}>
      <aside>
        <Logo />
        <button
          className="rail"
          aria-label="Toggle navigation"
          onClick={() => toggleRail(!mini)}
        >
          <PanelLeft />
        </button>
        <nav>
          {roles.map((x, i) => {
            const Icon = icons[i];
            return (
              <Link
                prefetch={false}
                title={x}
                aria-label={x}
                key={x}
                href={demoPath(x)}
                aria-current={role === x ? "page" : undefined}
              >
                {role === x && (
                  <motion.i
                    layoutId="active"
                    transition={{ duration: reduce ? 0 : 0.22 }}
                  />
                )}
                <Icon size={20} />
                <span>{x}</span>
              </Link>
            );
          })}
        </nav>
        <Link href="/partner-access/" aria-label="Partner sign-in">
          <ArrowLeftRight size={18} />
          <span>Partner sign-in</span>
        </Link>
      </aside>
      <div className="desk">
        <header>
          <span>
            <Clock3 size={17} />
            {time(s.clock)} {region.zone}{" "}
            <span className="optional">· 17 Dec 2026</span> · Demo
          </span>
          <button disabled={busy} onClick={toggle}>
            {offline ? <WifiOff /> : <Wifi />}
            {offline ? "Offline" : "Online"}
          </button>
          <button disabled={busy || offline} onClick={reset}>
            <RotateCcw /> Reset
          </button>
        </header>
        {offline && (
          <div role="alert" className="warning">
            Offline · Stale view. Writes paused until you reconnect.
          </div>
        )}
        <div className="bar">
          <div>
            <small>
              {region.name} / {role}
            </small>
            <h1>{titles[index]}</h1>
          </div>
          {["shelter", "volunteer"].includes(role) && (
            <label>
              Demo identity
              <select
                disabled={busy}
                value={actor}
                onChange={(e) => select(e.target.value)}
              >
                {(role === "shelter" ? ["A", "B", "C"] : ["V1", "V2"]).map(
                  (a) => (
                    <option key={a} value={a}>
                      {role === "shelter"
                        ? "Shelter " + a
                        : "Volunteer " + a[1]}
                    </option>
                  ),
                )}
              </select>
            </label>
          )}
        </div>
        <fieldset disabled={busy || offline} aria-busy={busy}>
          <motion.div
            key={actor}
            initial={reduce ? false : { opacity: 0.6, x: 8 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.28 }}
          >
            <Panel
              key={actor}
              actor={actor}
              send={(c) => run(c, role, actor)}
            />
          </motion.div>
        </fieldset>
        <p className="note">
          Fictional records and timings for demonstration only. No food safety
          guidance.
        </p>
      </div>
      {process.env.NEXT_PUBLIC_NOVA_ENABLED!=="false"&&<DemoNova key={role+":"+actor} role={role} actor={actor}/>}
    </main>
  );
}
