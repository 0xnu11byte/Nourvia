/* eslint-disable react-hooks/immutability -- The render scheduler and Three objects are intentionally mutable outside React rendering. */
"use client";
import {
  Component,
  ReactNode,
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  ArrowUpRight,
  ArrowDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Play,
  Box,
  Sun,
  CloudRain,
} from "lucide-react";
import { Logo } from "../shared";
import { features } from "@/lib/fixtures";
import { estimateDemand } from "@/lib/api";
const Network = dynamic(() => import("./Canvas"), { ssr: false });
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? null : this.props.children;
  }
}
const steps = [
  "Overview",
  "Predict",
  "Prevent",
  "Review",
  "Redistribute",
  "Adapt",
  "Verify",
  "Recover",
  "Ecosystem",
];
const titles = [
  "",
  "Know what to prepare before cooking begins.",
  "Avoid cooking every portion upfront.",
  "Every surplus batch starts with evidence.",
  "Match available food with actual need.",
  "When plans change, the network adapts.",
  "Good food deserves a destination.",
  "Track what happens beyond redistribution.",
  "One connected food ecosystem.",
];
const labels = [
  "Kitchen",
  "Caterer",
  "A · Full",
  "B · 30",
  "C · 15",
  "Recovery",
];
const positions = [
  [42, 22],
  [38, 52],
  [68, 25],
  [81, 42],
  [67, 58],
  [17, 40],
];
const indexFor = [1, 3, 4, 4, 4, 7];
export type Timeline = {
  chapter: number;
  visible: boolean;
  x: number;
  y: number;
  demand: number;
  progress: number;
  tier: string;
  labels: (HTMLButtonElement | null)[];
  render: () => void;
};
export default function Story() {
  const [track] = useState<Timeline>(() => ({
    chapter: 0,
    x: 0,
    y: 0,
    progress: 0,
    tier: "high",
    visible: true,
    demand: 172,
    labels: [],
    render: () => {},
  }));
  const [step, set] = useState(0),
    [loaded, show] = useState(false),
    [webgl, enable] = useState(false),
    [menu, toggle] = useState(false),
    [rain, weather] = useState(false),
    [simple, switchView] = useState(false);
  const host = useRef<HTMLDivElement>(null),
    demand = estimateDemand({ ...features, weather: rain ? "Rain" : "Clear" });
  const ready = useCallback(() => show(true), []),
    lost = useCallback(() => {
      enable(false);
      show(false);
    }, []);
  useEffect(() => {
    track.demand = demand;
    track.render();
  }, [demand, track]);
  useEffect(() => {
    const el = host.current!,
      motion = matchMedia("(prefers-reduced-motion: reduce)");
    const detect = () => {
      track.tier = innerWidth < 850 ? "medium" : "high";
      const nav = navigator as Navigator & {
        connection?: { saveData: boolean };
        deviceMemory?: number;
      };
      if (
        motion.matches ||
        nav.connection?.saveData ||
        (nav.deviceMemory || 8) < 3 ||
        simple
      ) {
        lost();
        return;
      }
      const gl = document.createElement("canvas").getContext("webgl2");
      if (gl) {
        gl.getExtension("WEBGL_lose_context")?.loseContext();
        enable(true);
      }
    };
    const timer = requestAnimationFrame(detect);
    const visible = () => {
      track.visible = !document.hidden && el.getBoundingClientRect().bottom > 0;
      track.render();
    };
    const io = new IntersectionObserver(visible);
    io.observe(el);
    document.addEventListener("visibilitychange", visible);
    motion.addEventListener("change", detect);
    return () => {
      cancelAnimationFrame(timer);
      io.disconnect();
      document.removeEventListener("visibilitychange", visible);
      motion.removeEventListener("change", detect);
    };
  }, [track, lost, simple]);
  useEffect(() => {
    const el = host.current!;
    let disposed = false,
      kill = () => {};
    function update(progress: number) {
      track.progress = progress;
      track.render();
      const n = Math.min(8, Math.round(progress * 8));
      if (n !== track.chapter) {
        track.chapter = n;
        set(n);
        track.render();
      }
    }
    const native = () => {
      const r = el.getBoundingClientRect();
      update(
        Math.max(
          0,
          Math.min(1, -r.top / (r.height - el.firstElementChild!.clientHeight)),
        ),
      );
    };
    native();
    window.addEventListener("scroll", native, { passive: true });
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      Promise.all([import("gsap"), import("gsap/ScrollTrigger")]).then(
        ([{ gsap }, { ScrollTrigger }]) => {
          if (disposed) return;
          gsap.registerPlugin(ScrollTrigger);
          window.removeEventListener("scroll", native);
          const line = gsap.fromTo(
            ".storyProgress",
            { scaleX: 0 },
            {
              scaleX: 1,
              ease: "none",
              scrollTrigger: {
                trigger: el,
                start: "top top",
                end: () =>
                  "+=" + (el.offsetHeight - el.firstElementChild!.clientHeight),
                scrub: true,
                onUpdate: (s) => update(s.progress),
              },
            },
          );
          kill = () => {
            line.scrollTrigger?.kill();
            line.kill();
          };
        },
      );
    return () => {
      disposed = true;
      kill();
      window.removeEventListener("scroll", native);
    };
  }, [track]);
  function jump(n: number) {
    const el = host.current!;
    window.scrollTo({
      top:
        scrollY +
        el.getBoundingClientRect().top +
        (n * (el.offsetHeight - el.firstElementChild!.clientHeight)) / 8,
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    });
  }
  return (
    <div ref={host} className="sequence">
      <section className="stickyStory">
        <header>
          <Logo />
          <nav className={menu ? "open" : ""} onClick={() => toggle(false)}>
            <button onClick={() => jump(1)}>Ecosystem</button>
            <a href="#technology">How it works</a>
            <a href="#impact">Impact</a>
            <a href="#partners">Partners</a>
          </nav>
          <Link prefetch={false} className="sign" href="/partner-access/">
            Sign in <ArrowUpRight size={17} />
          </Link>
          <button
            className="menu"
            aria-label="Navigation"
            aria-expanded={menu}
            onClick={() => toggle(!menu)}
          >
            <Menu />
          </button>
        </header>
        <div className={"heroGrid " + (step ? "zoomed" : "")}>
          <div className="storyText" key={step} aria-live="polite">
            {!step ? (
              <>
                <small>
                  <i /> Food waste prevention & rescue
                </small>
                <h1>
                  Waste less food.
                  <br />
                  <em>Feed more people.</em>
                </h1>
                <p>
                  Nourvia helps kitchens plan how much to cook and connects
                  surplus meals with shelters before the pickup window closes.
                </p>
                <div className="actions">
                  <button className="lime" onClick={() => jump(1)}>
                    Explore the Platform <ArrowDown size={18} />
                  </button>
                  <Link prefetch={false} className="ghost" href="/demo/">
                    <Play size={16} /> Launch Interactive Demo
                  </Link>
                </div>
                <div className="quick">
                  <Link prefetch={false} href="/donor/">
                    Donate Food
                  </Link>
                  <Link prefetch={false} href="/shelter/">
                    Request Food
                  </Link>
                </div>
              </>
            ) : (
              <>
                <small>
                  0{step} / {steps[step]} · Demo replay
                </small>
                <h2>{titles[step]}</h2>
                {step === 1 && (
                  <>
                    <p>200 registrations · {features.menu} · No event</p>
                    <button className="ghost" onClick={() => weather(!rain)}>
                      {rain ? <CloudRain /> : <Sun />} {rain ? "Rain" : "Clear"}{" "}
                      · Change weather
                    </button>
                    <svg viewBox="0 0 300 52" className="curve" key={demand}>
                      <path
                        d={
                          "M1 48 C80 48 60 25 105 30 S180 7 230 16 T298 " +
                          (rain ? 20 : 4)
                        }
                        stroke="currentColor"
                        strokeWidth="3"
                        fill="none"
                      />
                    </svg>
                    <b>{demand} estimated + 8 reserve</b>
                    <p>Comparable dinners · Mock v1</p>
                  </>
                )}
                {step === 2 && (
                  <>
                    <p>200 registered · {demand} estimated</p>
                    <div className="meter">
                      <i style={{ width: demand / 2 + "%" }} />
                      <i style={{ width: "4%" }} />
                    </div>
                    <b>{demand} to start · capacity for 8 more</b>
                    <p>Keep the reserve uncooked until you need it.</p>
                  </>
                )}
                {step === 3 && (
                  <>
                    <p>
                      Riverside Catering reports 45 packed meals, independent of
                      the campus forecast.
                    </p>
                    <b className="alert">HOLD · Human review required</b>
                    <p>
                      A reviewer checks handling, packaging and deadline. A
                      photo cannot establish safety.
                    </p>
                  </>
                )}
                {step === 4 && (
                  <>
                    <p>
                      After reviewer approval, 45 meals are available. Shelter A
                      has no open demand.
                    </p>
                    <div className="splitBar">
                      <b>B · 30 meals</b>
                      <b>C · 15</b>
                    </div>
                  </>
                )}
                {step === 5 && (
                  <>
                    <p>Volunteer 1 assigned at 20:03</p>
                    <b className="alert">20:08 · Cancelled, claim revoked</b>
                    <p className="late">
                      Both stops still fit. Volunteer 2 picks up at 20:15 with
                      seven minutes to spare.
                    </p>
                  </>
                )}
                {step === 6 && (
                  <>
                    <p>20:27 · Shelter B confirms 30 meals</p>
                    <p className="late">20:43 · Shelter C confirms 15 meals</p>
                    <b className="later">
                      45 meals delivered · 2 verified receipts
                    </b>
                  </>
                )}
                {step === 7 && (
                  <>
                    <p>
                      Separate lot R-08 · 8 kg vegetable scraps
                      <br />
                      Eligible material · 20 kg capacity
                    </p>
                    <b>Collection → Receipt → Processing</b>
                    <p className="late">8 kg processed after confirmation</p>
                  </>
                )}
                {step === 8 && (
                  <>
                    <p>
                      Run the handoffs yourself, from a kitchen forecast to the
                      final receipt.
                    </p>
                    <Link prefetch={false} className="lime" href="/demo/">
                      Launch Interactive Demo <ArrowUpRight />
                    </Link>
                  </>
                )}
              </>
            )}
          </div>
          <div
            className="visual"
            onPointerMove={(e) => {
              if (e.pointerType !== "mouse") return;
              const r = e.currentTarget.getBoundingClientRect();
              track.x = (e.clientX - r.left) / r.width - 0.5;
              track.y = (e.clientY - r.top) / r.height - 0.5;
              track.render();
            }}
            onPointerLeave={() => {
              track.x = track.y = 0;
              track.render();
            }}
          >
            <img
              className="poster"
              fetchPriority="high"
              src="/network.webp"
              alt="Miniature kitchen connected to a caterer, shelters and recovery facility"
              style={{ opacity: loaded ? 0 : 1 }}
            />
            <div className="renderer" style={{ opacity: loaded ? 1 : 0 }}>
              {webgl && (
                <Guard>
                  <Network track={track} ready={ready} lost={lost} />
                </Guard>
              )}
            </div>
            {!loaded && step > 0 && (
              <svg
                className="routeFallback"
                viewBox="0 0 100 100"
                preserveAspectRatio="none"
              >
                <path
                  d={
                    step === 7
                      ? "M42 22 Q20 25 17 40"
                      : step >= 4
                        ? "M38 52 Q62 20 81 42 T67 58"
                        : "M42 22 Q56 32 38 52"
                  }
                  fill="none"
                  stroke="#45d9f5"
                  strokeWidth=".6"
                />
              </svg>
            )}
            {labels.map((label, i) => (
              <button
                key={label + String(loaded)}
                ref={(e) => {
                  track.labels[i] = loaded ? e : null;
                }}
                className="tag"
                hidden={
                  ![
                    [0, 5],
                    [0],
                    [0],
                    [1],
                    [2, 3, 4],
                    [1, 3],
                    [3, 4],
                    [5],
                    [0, 5],
                  ][step].includes(i)
                }
                style={{
                  left: positions[i][0] + "%",
                  top: positions[i][1] + "%",
                }}
                onClick={() => jump(indexFor[i])}
              >
                {i === 0 ? "Forecast · " + demand + " portions" : label}
              </button>
            ))}
          </div>
        </div>
        <div className="storyFoot">
          <div>
            {[1, 2, 4, 7].map((n) => (
              <button key={n} aria-pressed={step === n} onClick={() => jump(n)}>
                {steps[n]}
              </button>
            ))}
          </div>
          <div>
            <button
              aria-label="Previous chapter"
              onClick={() => jump(Math.max(0, step - 1))}
              disabled={!step}
            >
              <ChevronLeft />
            </button>
            {step} / 8
            <button
              aria-label="Next chapter"
              onClick={() => jump((step + 1) % 9)}
            >
              <ChevronRight />
            </button>
          </div>
          <div>
            {(webgl || simple) && (
              <button onClick={() => switchView(!simple)}>
                <Box size={16} />
                {simple ? "3D" : "2D"}
              </button>
            )}
            <a href="#technology">Skip story ↓</a>
          </div>
        </div>
        <div className="storyProgress" />
      </section>
    </div>
  );
}
