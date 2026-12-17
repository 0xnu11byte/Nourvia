import { Drawer } from "./ui/drawer";
import { useState } from "react";
import { Request } from "@/lib/types";
import { time, minute, record } from "@/lib/fixtures";
import { open, active } from "@/lib/api";
import { useDemo, Field, PanelProps, Badge, Stats, Empty } from "./shared";
import { Button } from "./ui/button";
function Editor({
  request,
  create = false,
  send,
}: PanelProps & { request: Request; create?: boolean }) {
  const [r, set] = useState(request);
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        send({ op: "requests", data: r, create });
      }}
    >
      <div className="fields">
        <Field
          label="Requested"
          value={r.requested}
          type="number"
          min={1}
          on={(v) => set({ ...r, requested: +v })}
        />
        <Field
          label="Capacity"
          value={r.capacity}
          type="number"
          on={(v) => set({ ...r, capacity: +v })}
        />
        <Field
          label="Receiving from"
          value={time(r.start)}
          type="time"
          on={(v) => set({ ...r, start: minute(v) })}
        />
        <Field
          label="Until"
          value={time(r.closeAt)}
          type="time"
          on={(v) => set({ ...r, closeAt: minute(v) })}
        />
        <Field
          label="Diet"
          options={["Any", "Vegetarian", "Non-vegetarian"]}
          value={r.diet}
          on={(diet) => set({ ...r, diet })}
        />
        <Field
          label="Urgency"
          options={["1 · Low", "2 · Normal", "3 · High"]}
          value={["1 · Low", "2 · Normal", "3 · High"][r.urgency - 1]}
          on={(v) => set({ ...r, urgency: +v[0] })}
        />
      </div>
      <Button type="submit">
        {create ? "Create request" : "Save request"}
      </Button>
    </form>
  );
}
export default function Shelter(p: PanelProps) {
  const [drawer, setDrawer] = useState("");
  const { s } = useDemo(),
    list = s.requests.filter((r) => r.org === p.actor),
    incoming = s.alloc.filter(
      (a) => list.some((r) => r.id === a.req) && a.state !== "Released",
    );
  const submit: PanelProps["send"] = async (c) => {
    const ok = await p.send(c);
    if (ok) setDrawer("");
    return ok;
  };
  return (
    <div className="receiving">
      <div>
        {list.map((r) => (
          <article key={r.id}>
            <div className="row">
              <h3>Request {r.id}</h3>
              <Badge>
                {open(r) && r.closeAt > s.clock ? "Open" : "Closed to matching"}
              </Badge>
            </div>
            <div
              className="segments"
              aria-label="Received, reserved and open portions"
            >
              {[r.received, r.reserved, open(r)].map((n, j) => (
                <i key={j} style={{ width: (100 * n) / r.requested + "%" }} />
              ))}
            </div>
            <Stats
              items={{
                Requested: r.requested,
                Received: r.received,
                Reserved: r.reserved,
                Open: open(r),
              }}
            />
            <p>
              {r.diet} · {time(r.start)}–{time(r.closeAt)} · Receiving slots
              free {Math.max(0, r.capacity - r.reserved)} of {r.capacity}
            </p>
            <Drawer
              title="Edit request"
              open={drawer === r.id}
              onOpenChange={(v) => setDrawer(v ? r.id : "")}
            >
              <Editor {...p} send={submit} request={r} key={r.version} />
            </Drawer>
          </article>
        ))}
        <Drawer
          title="New request"
          open={drawer === "new"}
          onOpenChange={(v) => setDrawer(v ? "new" : "")}
        >
          <Editor
            key={list.length}
            {...p}
            send={submit}
            create
            request={{
              ...list[0],
              ...record(p.actor + (list.length + 1), s.clock),
              requested: 10,
              received: 0,
              reserved: 0,
            }}
          />
        </Drawer>
      </div>
      <article>
        <small>Incoming deliveries</small>
        {!incoming.length && (
          <Empty>No new deliveries for Shelter {p.actor}.</Empty>
        )}
        {incoming.map((a) => (
          <section key={a.id} className="line">
            <Badge>{a.state}</Badge>
            <h2>{a.qty} meals</h2>
            <p>
              Batch #{a.batch} · ETA {time(a.eta)}
            </p>
            {a.state === "Delivered" ? (
              <p>Receipt P-{a.id} · Confirmed</p>
            ) : a.state === "Replanning" || a.state === "Custody hold" ? (
              <p>Awaiting coordinator update.</p>
            ) : !a.accepted ? (
              <Button onClick={() => p.send({ op: "match", id: a.id })}>
                Accept match
              </Button>
            ) : (
              <>
                <Button
                  disabled={a.state !== "In transit" || active(s)[0] !== a}
                  onClick={() => p.send({ op: "receipts", id: a.id })}
                >
                  Confirm receipt
                </Button>
                <p>Confirmation opens after pickup and earlier stops.</p>
              </>
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
