import { Drawer } from "./ui/drawer";
import { region } from "@/lib/region";
import dynamic from "next/dynamic";
import { useState, useEffect } from "react";
import { active, api, impact, open } from "@/lib/api";
import { time, minute } from "@/lib/fixtures";
import { Batch } from "@/lib/types";
import { useDemo, PanelProps, Badge, Stats, Field, Empty } from "./shared";
import { Button } from "./ui/button";
import { ChartSpline, ScanEye, Route, GitBranch } from "lucide-react";
const MapView = dynamic(() => import("./map"), {
  ssr: false,
  loading: () => <div className="skeleton" />,
});
function Review({ batch: b, send }: PanelProps & { batch: Batch }) {
  const [reason, set] = useState(""),
    [cutoff, change] = useState("20:30"),
    [deadline, edit] = useState("21:15");
  const submit = (
    decision:
      "Approved" | "HOLD" | "NEEDS_EVIDENCE" | "RECOVERY_ONLY" | "DECLINED",
  ) =>
    send({
      op: "reviews",
      decision,
      id: b.id,
      reason,
      version: b.version,
      cutoffAt: minute(cutoff),
      useBy: minute(deadline),
    });
  return (
    <article>
      <div className="row">
        <h3>
          Review #{b.id} · {b.qty} {b.unit}
        </h3>
        <Badge>HOLD</Badge>
      </div>
      <img className="evidence" src={b.evidenceKey} alt="Donor evidence" />
      <h3>
        {b.serviceRef ? "Campus kitchen" : "External caterer"} · {b.diet}
      </h3>
      <p>
        {b.location} · Prepared {b.cookedAt}
      </p>
      <p>
        {b.handling} · {b.packaging}
      </p>
      <p>Required fields supplied · None missing</p>
      <p className="warning">
        {b.manual
          ? "Screening unavailable. Review manually."
          : "Simulated screening · Check packaging and handling records."}{" "}
        A photo cannot establish safety.
      </p>
      <Field label="Pickup cutoff" type="time" value={cutoff} on={change} />
      <Field label="Partner deadline" type="time" value={deadline} on={edit} />
      <Field label="Review reason" value={reason} on={set} />
      <div className="actions">
        <Button
          disabled={!reason.trim() || !deadline}
          onClick={() => submit("Approved")}
        >
          Approve batch
        </Button>
        <Button
          disabled={!reason.trim()}
          variant="outline"
          onClick={() => submit("HOLD")}
        >
          Keep on hold
        </Button>
        {(["NEEDS_EVIDENCE", "RECOVERY_ONLY", "DECLINED"] as const).map((x) => (
          <Button
            key={x}
            variant="outline"
            disabled={!reason.trim()}
            onClick={() => submit(x)}
          >
            {x.replaceAll("_", " ")}
          </Button>
        ))}
      </div>
    </article>
  );
}
export default function Admin(p: PanelProps) {
  const { s, offline } = useDemo(),
    [why, explain] = useState(""),
    [zone, set] = useState(region.name),
    [refresh, tick] = useState(0);
  useEffect(() => {
    if (offline) return;
    let alive = true;
    const id = setInterval(async () => {
      await Promise.all([api.operations(s), api.impact(s)]);
      if (alive) tick((v) => v + 1);
    }, 10000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [s, offline]);
  const trip = active(s),
    a = trip[0],
    plan = s.plan,
    totals = impact(s),
    holds = s.batches.filter((b) => b.state === "HOLD"),
    approved = s.batches.filter(
      (b) =>
        b.state === "Approved" &&
        (b.available || (a?.state === "Replanning" && b.id === a.batch)),
    );
  return (
    <>
      <div className="bar">
        <Stats
          items={{
            "Delivered meals": totals.meals,
            "Unique receipts": s.receipts.length,
            "Processed kg": totals.kg,
            "On hold": holds.length,
          }}
        />
        <Field
          label="Map zone"
          value={zone}
          options={[region.name, "West", "East"]}
          on={set}
        />
      </div>
      <div className="command">
        <div>
          <MapView zone={zone} />
          {a?.state === "Replanning" && (
            <p className="warning">
              Claim revoked · Recheck both stops before reassignment.
            </p>
          )}
          <article>
            <details open>
              <summary>Trip & deadline queue</summary>
              {!trip.length && <p>No active trips</p>}
              {trip.map((x) => (
                <div key={x.id} className="line">
                  <Badge>{x.state}</Badge>
                  <h3>
                    {x.tripId} · {x.driverSub || "Claim revoked"} → {x.req} ·{" "}
                    {x.qty} meals
                  </h3>
                  <p>
                    ETA {time(x.eta)} · Pickup cutoff {time(x.cutoffAt)}
                  </p>
                </div>
              ))}
              {a?.state === "Custody hold" && (
                <p role="alert">
                  Escalated to reviewer. No reassignment in custody.
                </p>
              )}
              {s.batches
                .filter((b) => b.state === "Approved")
                .map((b) => (
                  <p key={b.id}>
                    #{b.id} · {time(b.useBy!)}{" "}
                    {s.clock >= b.useBy! ? "Expired" : ""}
                  </p>
                ))}
              {s.alloc
                .filter((x) => ["Released", "Delivered"].includes(x.state))
                .map((x) => (
                  <p key={x.id}>
                    {x.id} · {x.state} · {x.qty} meals
                  </p>
                ))}
            </details>
          </article>
          <article>
            <small>Simulated activity · 10s refresh · {refresh}</small>
            {!s.events.length && <Empty>Waiting for the first action.</Empty>}
            {s.events.map((e, i) => {
              const Icon =
                (
                  {
                    Forecast: ChartSpline,
                    Screening: ScanEye,
                    Rescue: Route,
                  } as Record<string, typeof Route>
                )[e.actor] || GitBranch;
              return (
                <div key={s.events.length - i} className="line">
                  <small>
                    <Icon size={15} /> {time(e.time)} · {e.actor}
                  </small>
                  <p>
                    {e.tool} · {e.result}
                  </p>
                </div>
              );
            })}
          </article>
        </div>
        <div>
          {a && ["Claimed", "Reserved", "In transit"].includes(a.state) && (
            <article>
              <Field label="Trip reason" value={why} on={explain} />
              <Button
                disabled={!why.trim()}
                onClick={() =>
                  p.send({
                    op: "trips",
                    action: a.custodyAt ? "Delay" : "Cancel",
                    reason: why,
                  })
                }
              >
                {a.custodyAt ? "Report delay" : "Cancel trip"}
              </Button>
            </article>
          )}
          {s.batches
            .filter(
              (x) =>
                x.state === "RECOVERY_ONLY" &&
                s.recovery.batch !== x.id &&
                !s.archived.some((a) => a.batch === x.id),
            )
            .map((x) => (
              <form
                key={x.id}
                onSubmit={(ev) => {
                  ev.preventDefault();
                  p.send({
                    op: "startRecovery",
                    id: x.id,
                    weight: String(
                      new FormData(ev.currentTarget).get("weight"),
                    ),
                  });
                }}
              >
                <label>
                  Batch #{x.id} · Estimated kg
                  <input name="weight" required />
                </label>
                <Button type="submit">Request recovery</Button>
              </form>
            ))}
          {holds.length ? (
            holds.map((b) => (
              <article key={b.id}>
                <Badge>HOLD</Badge>
                <h3>
                  {b.location} · {b.qty} meals
                </h3>
                <Drawer title={"Review batch #" + b.id}>
                  <Review batch={b} {...p} />
                </Drawer>
              </article>
            ))
          ) : (
            <article>
              <small>Review queue</small>
              <p>
                No pending evidence. New batches appear here for authorized
                review.
              </p>
            </article>
          )}
          <article>
            <small>Rescue coordination</small>
            <h3>Receiving capacity</h3>
            {s.requests.map((r) => (
              <div className="line" key={r.id}>
                <b>
                  Shelter {r.id} · {open(r)} open
                </b>
                <p>
                  {r.diet} · {r.capacity - r.reserved} capacity left · until{" "}
                  {time(r.closeAt)}
                </p>
              </div>
            ))}
            {approved.map((b) => (
              <Button
                key={b.id}
                disabled={!!a && (a.state !== "Replanning" || b.id !== a.batch)}
                onClick={() => p.send({ op: "plans", id: b.id })}
              >
                {a ? "Recheck" : "Propose"} route #{b.id}
              </Button>
            ))}
            {plan && (
              <section className="line">
                <Badge>Proposed · not committed</Badge>
                <h3>
                  {plan.driver || "No driver"} · Pickup {time(plan.pickup)}
                </h3>
                {plan.stops.map((x) => (
                  <p key={x.id}>
                    {x.id} · {x.qty} meals · {x.reason}{" "}
                    {x.qty ? "· " + time(x.eta) : ""}
                  </p>
                ))}
                {plan.stops.some((x) => x.qty) ? (
                  <>
                    <p>
                      12 + 3 + 10 + 3 min for B and C, then 15 min serving and
                      10 min buffer.
                    </p>
                    <p>
                      Finish {time(plan.finish)} ·{" "}
                      {s.batches.find((b) => b.id === plan.batch)!.useBy! -
                        plan.finish}{" "}
                      min slack
                    </p>
                    <Button onClick={() => p.send({ op: "reservations" })}>
                      Reserve & assign {plan.driver}
                    </Button>
                  </>
                ) : (
                  <>
                    <p role="alert">
                      No feasible match. Review capacity and deadline.
                    </p>
                    {a && (
                      <Button
                        variant="danger"
                        onClick={() => p.send({ op: "reservations" })}
                      >
                        Release reservations
                      </Button>
                    )}
                  </>
                )}
              </section>
            )}
          </article>
          <article>
            <small>Review decisions</small>
            {s.reviews.map((r, i) => (
              <p key={i}>
                #{r.batch} · {r.decision} · {r.reason}
              </p>
            ))}
            {!s.reviews.length && <p>No decisions recorded.</p>}
          </article>
        </div>
      </div>
    </>
  );
}
