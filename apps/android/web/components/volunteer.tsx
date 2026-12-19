import { useState } from "react";
import { Field } from "./shared";
import { active } from "@/lib/api";
import { time } from "@/lib/fixtures";
import dynamic from "next/dynamic";
import { region } from "@/lib/region";
const MapView = dynamic(() => import("./map"), { ssr: false });
import { useDemo, PanelProps, Badge, Empty } from "./shared";
import { Button } from "./ui/button";
export default function Volunteer({ actor, send }: PanelProps) {
  const { s } = useDemo(),
    v = s.drivers.find((x) => x.id === actor)!,
    a = active(s).find((x) => x.driverSub === actor),
    b = s.batches.find((x) => x.id === a?.batch),
    all = s.alloc.filter((x) => x.tripId === a?.tripId);
  const [reason, set] = useState(""),
    [cap, change] = useState<Record<string, string>>({});
  const trip = (
    action:
      | "Availability"
      | "Pickup"
      | "Accept"
      | "Cancel"
      | "Delay"
      | "SimulateDelay"
      | "Expire"
      | "Decline",
  ) =>
    send({
      op: "trips",
      action,
      reason,
      capacity: Number(cap[actor] ?? v.capacity),
    });
  return (
    <div className="drive">
      <MapView driver={actor} />
      <details open className="sheet">
        <summary>
          Volunteer {actor[1]} · {v.available ? "On shift" : "Unavailable"}
        </summary>
        <div>
          <article>
            <small>
              {region.name} · Capacity {v.capacity} meals
            </small>
            <div className="row">
              <h3>Availability</h3>
              {!a && (
                <Field
                  label="Shift capacity"
                  type="number"
                  value={cap[actor] ?? v.capacity}
                  on={(x) => change({ ...cap, [actor]: x })}
                />
              )}
              <Button
                variant="outline"
                disabled={!!a}
                onClick={() => trip("Availability")}
              >
                {v.available ? "Go unavailable" : "Go available"}
              </Button>
            </div>
            {s.revoked.includes(actor) && (
              <p role="alert">
                Claim revoked · Pickup blocked. Await reassignment.
              </p>
            )}
          </article>
        </div>
        {!a ? (
          <Empty>
            {s.alloc.some(
              (x) => x.driverSub === actor && x.state === "Delivered",
            )
              ? "Route complete."
              : "No active assignment. Check dispatch in Admin."}
          </Empty>
        ) : (
          <article>
            <div className="row">
              <h3>
                {a.tripId} · {a.driverSub}
              </h3>
              <Badge>{a.state}</Badge>
            </div>
            <progress
              value={
                all.filter((x) => x.state === "Delivered").length +
                (a.custodyAt ? 1 : 0)
              }
              max={all.length + 1}
            />
            <h3>{all.reduce((sum, x) => sum + x.qty, 0)} meals</h3>
            <p>
              Pickup · {b?.location} ·{" "}
              {time(
                all[0].eta -
                  (s.requests.find((r) => r.id === all[0].req)?.org === "A"
                    ? 6
                    : 12),
              )}{" "}
              planned
            </p>
            <p>
              Claim until {time(a.claimUntil)} · Pickup cutoff{" "}
              {time(a.cutoffAt)}
            </p>
            {all.map((stop, i) => (
              <div
                key={stop.id}
                className={stop === a ? "line current" : "line"}
              >
                <small>
                  Stop {i + 1} ·{" "}
                  {i
                    ? 10
                    : s.requests.find((r) => r.id === stop.req)?.org === "A"
                      ? 6
                      : 12}{" "}
                  min drive
                </small>
                <h3>
                  Shelter {s.requests.find((x) => x.id === stop.req)?.org} ·{" "}
                  {stop.qty} meals
                </h3>
                <p>
                  {time(stop.eta)} · {stop.state}
                </p>
              </div>
            ))}
            <p>Simulated route · No GPS</p>
            {a.state === "Custody hold" ? (
              <p role="alert">
                Custody hold · Stop delivery and contact the reviewer for
                partner instructions.
              </p>
            ) : (
              <div className="actions">
                {a.state === "Reserved" ? (
                  <>
                    <Button onClick={() => trip("Accept")}>Accept trip</Button>
                    <Button variant="outline" onClick={() => trip("Decline")}>
                      Decline
                    </Button>
                  </>
                ) : (
                  a.state === "Claimed" && (
                    <Button onClick={() => trip("Pickup")}>
                      Confirm pickup
                    </Button>
                  )
                )}
                <Field label="Trip reason" value={reason} on={set} />
                {!a.custodyAt ? (
                  <Button
                    variant="danger"
                    disabled={!reason.trim()}
                    onClick={() => trip("Cancel")}
                  >
                    Cancel trip
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    disabled={!reason.trim()}
                    onClick={() => trip("Delay")}
                  >
                    Report 8 min delay
                  </Button>
                )}
                {!a.custodyAt && (
                  <Button
                    variant="outline"
                    onClick={() => trip("SimulateDelay")}
                  >
                    Simulate late arrival
                  </Button>
                )}
                {!a.custodyAt && (
                  <Button variant="outline" onClick={() => trip("Expire")}>
                    Simulate expiry
                  </Button>
                )}
              </div>
            )}
          </article>
        )}
      </details>
    </div>
  );
}
