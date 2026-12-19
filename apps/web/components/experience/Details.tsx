"use client";
import { useState } from "react";
import { Logo } from "../shared";
import WasteGuide from "./WasteGuide";
import Link from "next/link";
const metrics = [
  ["MAE", "19.54", "8.21", "portions per service"],
  ["WAPE", "12.10", "5.08", "% of demand"],
  ["Excess", "468", "247", "portions above demand"],
  ["Shortfall", "763", "270", "portions below demand"],
];
const partners = [
  "Institutional kitchens",
  "Caterers",
  "Shelters",
  "Volunteers",
  "Recovery facilities",
];
const reserve = [
  [34, 247],
  [7, 772],
  [2, 1_118],
];
export default function Details() {
  const [m, metric] = useState(0),
    [r, set] = useState(0),
    [p, select] = useState(0),
    [receipt, inspect] = useState(0);
  return (
    <>
      <WasteGuide />
      <section className="chapter light" id="impact">
        <small>Impact / Offline benchmark</small>
        <h2>What changes with a forecast?</h2>
        <p>
          420 simulated dinners. On the final 63, both methods underestimated
          demand 34 times.
        </p>
        <div className="duo">
          <div>
            <div className="tabs">
              {metrics.map(([x], j) => (
                <button
                  key={x}
                  aria-pressed={j === m}
                  onClick={() => metric(j)}
                >
                  {x}
                </button>
              ))}
            </div>
            {["Median baseline", "Random forest"].map((name, j) => (
              <div key={name} className="compare">
                <div className="row">
                  {name}
                  <b>
                    {metrics[m][j + 1]} {metrics[m][3]}
                  </b>
                </div>
                <div>
                  <i
                    style={{
                      width:
                        (100 * Number(metrics[m][j + 1])) /
                          Number(metrics[m][1]) +
                        "%",
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
          <div className="readout">
            <h3>Reserve trade-off</h3>
            <p>Extra portions per dinner in an exploratory replay</p>
            <div className="tabs">
              {[0, 12, 18].map((x, j) => (
                <button key={x} onClick={() => set(j)} aria-pressed={r === j}>
                  +{x}
                </button>
              ))}
            </div>
            <p>
              {reserve[r][0]} short days · {reserve[r][1]} excess portions
            </p>
            Simulation only. Actual savings have not been measured.
          </div>
        </div>
        <div className="proof">
          <h3>45 delivered meals · Two demo receipts</h3>
          <div className="splitBar">
            {[30, 15].map((n, j) => (
              <button
                aria-pressed={j === receipt}
                key={n}
                onClick={() => inspect(j)}
              >
                {n} meals
              </button>
            ))}
          </div>
          <p>
            Receipt {receipt + 1} · Shelter{" "}
            {receipt ? "C at 20:43" : "B at 20:27"} · {receipt ? 15 : 30}{" "}
            confirmed
          </p>
        </div>
      </section>
      <section className="chapter" id="partners">
        <small>Partners / Illustrative connections</small>
        <h2>One network, shared responsibility.</h2>
        <div className="duo">
          <div className="world">
            <img
              loading="lazy"
              width="720"
              height="360"
              src="/world.svg"
              alt="Illustrative world map, no active deployments shown"
            />
            <svg className="wire" key={p} viewBox="0 0 360 180">
              <path
                d={
                  "M55 52 Q140 " +
                  p * 12 +
                  " 188 45 T" +
                  (275 + p * 8) +
                  " " +
                  (65 + p * 14)
                }
                stroke="#45d9f5"
                strokeWidth="1.3"
                fill="none"
              />
            </svg>
          </div>
          <div>
            <div className="tabs">
              {partners.map((x, j) => (
                <button
                  key={x}
                  aria-pressed={j === p}
                  onClick={() => select(j)}
                >
                  {x}
                </button>
              ))}
            </div>
            <p>
              {
                [
                  "Plan servings against demand and record leftovers.",
                  "Report packed surplus with handling evidence.",
                  "Declare open demand and confirm only their own allocations.",
                  "Take custody and report disruptions during delivery.",
                  "Accept eligible materials and confirm processing by weight.",
                ][p]
              }
            </p>
            Illustration only. No partner locations or deployments are implied.
          </div>
        </div>
      </section>
      <footer>
        <Logo />
        <Link prefetch={false} href="/demo/">
          Launch Interactive Demo
        </Link>
      </footer>
    </>
  );
}
