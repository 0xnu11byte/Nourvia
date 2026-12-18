"use client";
import { useState } from "react";
import { Logo } from "../shared";
import { ArrowRight, ChartSpline, ScanEye, Route } from "lucide-react";
import Link from "next/link";
const specialists = [
  [
    "Forecast",
    "200 registrations, roasted vegetables, clear weather, no event",
    "172 diners, 8 reserve, 14.4 kg rice at 80 g per serving",
    "The comparable dinner estimate informs the kitchen. Staff choose the serving plan.",
  ],
  [
    "Screening",
    "Meal photo, preparation time, packaging and handling log",
    "Packaging visible. Missing temperature record flagged for review.",
    "A reviewer must check the evidence and authorize release. A photograph cannot establish safety.",
  ],
  [
    "Rescue",
    "45 meals, open requests, diet, travel times and available drivers",
    "A is full. Propose 30 for B and 15 for C with seven minutes of slack.",
    "Only a validated reservation commits portions. The supervisor coordinates the next check.",
  ],
];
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
  const [i, pick] = useState(0),
    [m, metric] = useState(0),
    [r, set] = useState(0),
    [p, select] = useState(0),
    [receipt, inspect] = useState(0);
  return (
    <>
      <section className="chapter" id="technology">
        <small>Technology / Simulated tools</small>
        <h2>Who makes the decision?</h2>
        <div className="duo">
          <div>
            <div className="nodes">
              {[ChartSpline, ScanEye, Route].map((Icon, j) => (
                <button key={j} aria-pressed={i === j} onClick={() => pick(j)}>
                  <Icon />
                  {specialists[j][0]}
                </button>
              ))}
            </div>
            <svg viewBox="0 0 360 65" className="wire" key={i}>
              {[60, 180, 300].map((x, j) => (
                <path
                  key={x}
                  d={"M" + x + " 0 Q" + x + " 34 180 34 V65"}
                  stroke={i === j ? "#45d9f5" : "#7889a3"}
                  strokeWidth="2"
                  fill="none"
                />
              ))}
            </svg>
            <div className="hub">
              Supervisor <ArrowRight />{" "}
              {i === 1 ? "Human review" : "Validated operations"}
            </div>
          </div>
          <div className="readout" key={i}>
            <small>Input</small>
            <p>{specialists[i][1]}</p>
            <small>Proposal</small>
            <p>{specialists[i][2]}</p>
            <b>{specialists[i][3]}</b>
          </div>
        </div>
      </section>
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
        <Link prefetch={false} href="/signin/">
          Launch Interactive Demo
        </Link>
      </footer>
    </>
  );
}
