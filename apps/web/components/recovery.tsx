import { kg } from "@/lib/units";
import { useState } from "react";

import { useDemo, Field, PanelProps, Badge, Stats } from "./shared";
import { Button } from "./ui/button";
export default function Recovery({ send }: PanelProps) {
  const { s } = useDemo(),
    r = s.recovery,
    [weight, measure] = useState(String(r.weightKg)),
    [reason, why] = useState(""),
    [f, set] = useState(s.facility),
    pending = r.state === "Awaiting capacity";
  return (
    <div className="materials">
      <div>
        <article className="cycle">
          <small>GreenLoop Recovery</small>
          <div
            className="ring"
            style={{
              background:
                "conic-gradient(#c1fa71 " +
                Math.min(100, (100 * r.weightKg) / Math.max(0.01, f.capacity)) +
                "%, #396455 0)",
            }}
          >
            <div>
              <h2>{r.weightKg} kg</h2>of {f.capacity} kg
            </div>
          </div>
          <p>Batch weight relative to declared capacity</p>
        </article>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            send({ op: "recovery", action: "Schedule", data: f });
          }}
        >
          <fieldset disabled={!pending}>
            <Field
              label="Accepted material"
              value={f.material}
              options={["Vegetable scraps", "Fruit peels", "Prepared food"]}
              on={(material) => set({ ...f, material })}
            />
            <Field
              label="Available capacity · kg"
              type="number"
              step="0.1"
              value={f.capacity}
              on={(v) => set({ ...f, capacity: +v })}
            />
            <Field
              label="Collection slot"
              value={f.slot}
              options={["21:00–21:30", "21:30–22:00"]}
              on={(slot) => set({ ...f, slot })}
            />
            {pending && <Button type="submit">Declare & schedule</Button>}
          </fieldset>
        </form>
      </div>
      <article>
        <small>Separate batch · {r.batch}</small>
        <h2>{r.weightKg} kg</h2>
        <h3>{r.material}</h3>
        <Badge>{r.state}</Badge>
        <ol className="lifecycle">
          {[
            "Eligibility",
            "Scheduled",
            "Collected",
            "Received",
            "Processed",
          ].map((x, j, a) => (
            <li key={x} data-done={j <= a.indexOf(r.state)}>
              {x}
            </li>
          ))}
        </ol>
        <Stats
          items={{
            "Free kg": Math.max(
              0,
              f.capacity -
                (["Scheduled", "Collected", "Received"].includes(r.state)
                  ? r.weightKg
                  : 0),
            ),
            "Collected kg": kg(r.collectedGrams ?? 0),
            "Received kg": r.receivedAt ? kg(r.collectedGrams ?? 0) : 0,
            "Processed kg": kg(r.processedGrams ?? 0),
          }}
        />
        <p>
          Record collection first. Only confirmed processing contributes to
          recovery impact.
        </p>
        {["Scheduled", "Received"].includes(r.state) && (
          <Field label="Measured kg" value={weight} on={measure} />
        )}
        {(pending || r.state === "Scheduled") && (
          <Field label="Decline reason" value={reason} on={why} />
        )}
        <div className="actions">
          {(
            [
              "Collected",
              "Received",
              "Processed",
              "Rejected",
              "Disposal recorded",
            ] as const
          ).map(
            (action, i) =>
              [
                ["Scheduled"],
                ["Collected"],
                ["Received"],
                ["Awaiting capacity", "Scheduled"],
                ["Rejected"],
              ][i].includes(r.state) && (
                <Button
                  key={action}
                  variant={i === 3 ? "danger" : "default"}
                  onClick={() =>
                    send({ op: "recovery", action, weight, reason, data: f })
                  }
                >
                  {
                    [
                      "Record collection",
                      "Confirm recovery receipt",
                      "Confirm processing",
                      "Reject material",
                      "Record disposal",
                    ][i]
                  }
                </Button>
              ),
          )}
        </div>
        {r.proofRef && <p>Processing proof · {r.proofRef}</p>}
      </article>
    </div>
  );
}
