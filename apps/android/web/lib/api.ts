import { demoOperations, demoImpact } from "./demoViews";
import type {
  State,
  Features,
  Donation,
  Service,
  Request,
  Role,
  Plan,
  Versioned,
} from "./types";
import { kg, toGrams, validatePhoto, historyMessage } from "./units";
import { orgs, iso, record, time } from "./fixtures";
export type Command =
  | { op: "forecasts"; data: Features }
  | {
      op: "services";
      data: Pick<
        Service,
        "cooked" | "served" | "unmet" | "leftover" | "planned"
      >;
    }
  | { op: "batches"; data: Donation }
  | {
      op: "reviews";
      id: string;
      version: number;
      decision:
        "Approved" | "HOLD" | "NEEDS_EVIDENCE" | "RECOVERY_ONLY" | "DECLINED";
      cutoffAt: number;
      reason: string;
      useBy: number;
    }
  | {
      op: "evidence";
      id: string;
      version: number;
      handling: string;
      location: string;
      packaging: string;
    }
  | { op: "startRecovery"; id: string; weight: string }
  | { op: "requests"; data: Request; create: boolean }
  | { op: "plans"; id: string }
  | { op: "reservations" }
  | {op:"novaReservation";plan:Plan}
  | {
      op: "trips";
      action:
        | "Accept"
        | "Cancel"
        | "Decline"
        | "Pickup"
        | "Delay"
        | "SimulateDelay"
        | "Expire"
        | "Availability";
      minutes?: number;
      reason?: string;
      capacity?: number;
    }
  | { op: "receipts" | "match"; id: string }
  | {
      op: "recovery";
      action:
        | "Schedule"
        | "Collected"
        | "Received"
        | "Processed"
        | "Rejected"
        | "Disposal recorded";
      data: State["facility"];
      weight?: string;
      reason?: string;
    };
export const open = (r: Request) => r.requested - r.received - r.reserved;
export const active = (s: State) =>
  s.alloc.filter((a) => !["Delivered", "Released"].includes(a.state));
export const impact = (s: State) => ({
  meals: [
    ...new Map(s.receipts.map((r) => [r.allocation, r.accepted])).values(),
  ].reduce((n, r) => n + r, 0),
  kg: kg(demoImpact(s).gramsProcessed),
});
function check(
  x: unknown,
  msg = "409 · Records changed. Refresh the proposal and try again.",
): asserts x {
  if (!x) throw Error(msg);
}
const whole = (n: number) => Number.isSafeInteger(n) && n >= 0;
const access: Record<Command["op"], Role> = {
  evidence: "donor",
  startRecovery: "admin",
  forecasts: "kitchen",
  services: "kitchen",
  batches: "donor",
  reviews: "admin",
  requests: "shelter",
  plans: "admin",
  reservations: "admin",novaReservation:"admin",
  trips: "volunteer",
  receipts: "shelter",
  match: "shelter",
  recovery: "recovery",
};
export function propose(s: State, id: string): Plan {
  const b = s.batches.find((x) => x.id === id);
  check(b?.state === "Approved" && b.useBy, "Select an approved batch.");
  const held = active(s);
  check(
    !held.length ||
      held.every((a) => a.batch === id && a.state === "Replanning"),
    "Finish the current trip first.",
  );
  const pickup = Math.max(15 + s.delay, s.clock),
    driver = s.drivers.find((d) => d.available && !s.revoked.includes(d.id));
  let remaining = Math.min(b.available + b.reserved, driver?.capacity ?? 0),
    end = pickup,
    count = 0;
  const stops = [...s.requests]
    .sort((x, y) => y.urgency - x.urgency)
    .map((r) => {
      const prior = held.find((a) => a.req === r.id)?.qty ?? 0;
      const need = open(r) + prior,
        cap = r.capacity - r.reserved + prior;
      const arrival = end + (count ? 10 : r.org === "A" ? 6 : 12),
        finish = arrival + 3;
      const reason =
        need <= 0
          ? "No open demand"
          : cap <= 0
            ? "Capacity full"
            : r.diet !== "Any" && r.diet !== b.diet
              ? "Diet mismatch"
              : arrival < r.start || finish > r.closeAt
                ? "Outside hours"
                : pickup > (b.cutoffAt ?? b.useBy!) || finish + 25 > b.useBy!
                  ? "Deadline missed"
                  : !driver
                    ? "No driver"
                    : remaining <= 0
                      ? "Load allocated"
                      : "Eligible";
      const qty = reason === "Eligible" ? Math.min(remaining, need, cap) : 0;
      if (qty) {
        remaining -= qty;
        count++;
        end = finish;
      }
      return {
        id: r.id,
        version: r.version,
        qty,
        eta: count > 1 ? finish : arrival,
        reason,
      };
    });
  return {
    batch: id,
    version: b.version,
    stops,
    finish: end + 25,
    pickup,
    driver: driver?.id ?? "",
  };
}
export function estimateDemand(f: Features) {
  const estimate = Math.round(
    f.registered *
      (0.86 -
        (f.weather === "Rain" ? 0.05 : 0) -
        (f.event === "Festival" ? 0.08 : 0) +
        (f.menu.includes("Special") ? 0.04 : 0) -
        ([0, 6].includes(new Date(f.date).getUTCDay()) ? 0.05 : 0)),
  );
  return estimate;
}
export function apply(current: State, c: Command, role: Role, actor: string) {
  check(
    access[c.op] === role ||
      (role === "kitchen" && ["batches", "evidence"].includes(c.op)) ||
      (role === "admin" &&
        c.op === "trips" &&
        ["Cancel", "Delay"].includes(c.action)),
    "403 · This action belongs to another role.",
  );
  if(c.op==="novaReservation"){
    check(JSON.stringify(propose(current,c.plan.batch))===JSON.stringify(c.plan),"409 · Plan changed.");
    return apply(apply(current,{op:"plans",id:c.plan.batch},role,actor),{op:"reservations"},role,actor);
  }
  const s = structuredClone(current),
    trip = active(s),
    first = trip[0];
  function touch(r: Versioned) {
    r.version++;
    r.updatedAt = iso(s.clock);
  }
  function log(result: string, who: string = role, tool: string = c.op) {
    s.events.unshift({ time: s.clock, actor: who, tool, result });
  }
  function release() {
    for (const a of trip) {
      const b = s.batches.find((x) => x.id === a.batch)!,
        r = s.requests.find((x) => x.id === a.req)!;
      b.available += a.qty;
      b.reserved -= a.qty;
      r.reserved -= a.qty;
      a.state = "Released";
      touch(r);
      touch(b);
      touch(a);
    }
  }
  switch (c.op) {
    case "forecasts": {
      const f = c.data;
      check(
        s.history.filter(
          (h) => h.date < f.date && h.slot === f.slot && whole(h.served),
        ).length >= 3,
        historyMessage,
      );
      check(
        whole(f.registered) && f.registered > 0 && f.menu.trim() && f.date,
        "Check registrations and menu.",
      );
      const estimate = estimateDemand(f);
      s.forecast = {
        ...f,
        estimate,
        low: Math.max(0, estimate - 10),
        high: Math.min(f.registered, estimate + 10),
        planned: estimate + 8,
        modelVersion: "Comparable dinners · mock v1",
        asOf: iso(s.clock),
      };
      log(
        estimate + " portions proposed for " + f.registered + " registrations",
        "Forecast",
        "estimate_portions",
      );
      break;
    }
    case "services": {
      const d = c.data;
      check(
        s.forecast &&
          Object.values(d).every(whole) &&
          d.served + d.leftover === d.cooked,
        "Cooked must equal served plus leftovers. Use whole counts.",
      );
      s.service = {
        ...record("K" + s.events.length, s.clock),
        ...s.forecast,
        ...d,
      };
      s.history.push({
        slot: s.service.slot,
        date: s.service.date,
        served: d.served,
      });
      log(d.leftover + " surplus portions recorded");
      break;
    }
    case "batches": {
      const d = c.data;
      check(
        whole(d.qty) &&
          d.qty > 0 &&
          d.evidenceKey &&
          d.handling.trim() &&
          d.location.trim() &&
          d.packaging.trim() &&
          d.cookedAt &&
          d.cookedAt <= time(s.clock),
        "Check the photo, quantity, handling and preparation time.",
      );
      if (d.serviceRef)
        check(
          s.service?.id === d.serviceRef &&
            d.qty <= s.service.leftover &&
            !s.batches.some((x) => x.serviceRef === d.serviceRef),
          "Review the available kitchen surplus.",
        );
      const id = String(45 + s.batches.length);
      s.batches.unshift({
        ...record(id, s.clock),
        ...d,
        org: d.serviceRef ? "Hostel" : "Caterer",
        available: d.qty,
        reserved: 0,
        state: "HOLD",
      });
      log(
        "#" +
          id +
          (d.manual
            ? " · Unavailable, manual review required"
            : " · Evidence supplied, authorized review required"),
        "Screening",
        "required_fields",
      );
      break;
    }
    case "evidence": {
      const b = s.batches.find((x) => x.id === c.id);
      check(
        b &&
          b.version === c.version &&
          ["NEEDS_EVIDENCE", "HOLD"].includes(b.state),
      );
      check(
        c.handling.trim() && c.location.trim() && c.packaging.trim(),
        "Provide handling, pickup and packaging.",
      );
      b.handling = c.handling;
      b.location = c.location;
      b.packaging = c.packaging;
      b.state = "HOLD";
      touch(b);
      log("Evidence updated");
      break;
    }
    case "startRecovery": {
      const b = s.batches.find((x) => x.id === c.id);
      check(
        b?.state === "RECOVERY_ONLY" &&
          s.recovery.batch !== c.id &&
          !s.archived.some((x) => x.batch === c.id) &&
          ["Processed", "Disposal recorded"].includes(s.recovery.state),
        "Finish the current demo lot first.",
      );
      const weightKg = kg(toGrams(c.weight));
      check(weightKg > 0, "A positive weight is required.");
      s.archived.push(s.recovery);
      s.recovery = {
        ...record("R-" + b.id, s.clock),
        batch: b.id,
        weightKg,
        material: "Prepared food",
        facility: "Facility",
        state: "Awaiting capacity",
      };
      s.facility.material = "Prepared food";
      log("Recovery requested");
      break;
    }
    case "reviews": {
      const b = s.batches.find((x) => x.id === c.id);
      check(b && b.version === c.version && b.state === "HOLD");
      check(
        c.reason.trim() &&
          (c.decision !== "Approved" ||
            (orgs.some((o) => o.id === b.org && o.verified) &&
              b.handling.trim() &&
              b.packaging.trim() &&
              b.location.trim() &&
              b.cookedAt &&
              c.cutoffAt > s.clock &&
              c.useBy > c.cutoffAt)),
        "Enter a reason and a future demo deadline.",
      );
      b.state = c.decision;
      b.useBy = c.useBy;
      b.cutoffAt = c.cutoffAt;
      touch(b);
      s.reviews.unshift({
        batch: b.id,
        reviewerSub: actor,
        decision: c.decision,
        missing: [],
        reason: c.reason,
        useBy: c.useBy,
        at: iso(s.clock),
      });
      log("#" + b.id + " · " + b.state + " · " + c.reason);
      break;
    }
    case "requests": {
      const d = c.data,
        r = s.requests.find((x) => x.id === d.id);
      check(
        d.org === actor &&
          (c.create ? !r : r && r.org === actor && r.version === d.version),
      );
      check(
        whole(d.requested) &&
          whole(d.capacity) &&
          d.requested > 0 &&
          open(d) >= 0 &&
          d.capacity >= d.reserved &&
          d.start < d.closeAt &&
          d.closeAt > s.clock,
        "Check hours, capacity and existing commitments.",
      );
      if (r) {
        check(
          r.received === d.received &&
            r.reserved === d.reserved &&
            (!r.reserved ||
              (r.diet === d.diet &&
                r.closeAt <= d.closeAt &&
                r.start >= d.start)),
          "Existing reservations need their original diet and hours.",
        );
        Object.assign(r, d);
        touch(r);
      } else
        s.requests.push({
          ...d,
          ...record(d.id, s.clock),
          received: 0,
          reserved: 0,
        });
      log(actor + " · Request saved");
      break;
    }
    case "plans": {
      s.plan = propose(s, c.id);
      log(
        s.plan.stops
          .filter((x) => x.qty)
          .map((x) => x.id + " × " + x.qty)
          .join(", ") || "No feasible route",
        "Rescue",
        "feasible_plans",
      );
      break;
    }
    case "reservations": {
      const p = s.plan;
      check(p && JSON.stringify(p) === JSON.stringify(propose(s, p.batch)));
      const chosen = p.stops.filter((x) => x.qty);
      if (trip.length) release();
      if (!chosen.length) {
        check(trip.length, "No available stops.");
        log("Reservations released · no feasible route", "Supervisor");
        s.plan = undefined;
        break;
      }
      const b = s.batches.find((x) => x.id === p.batch)!,
        v = s.drivers.find((x) => x.id === p.driver)!;
      s.clock = Math.max(s.clock, 3);
      v.claimVersion++;
      touch(v);
      const tripId = "T" + (s.alloc.length + 1);
      for (const stop of chosen) {
        const r = s.requests.find((x) => x.id === stop.id)!;
        r.reserved += stop.qty;
        b.available -= stop.qty;
        b.reserved += stop.qty;
        touch(r);
        touch(b);
        s.alloc.push({
          ...record(tripId + "-" + r.id, s.clock),
          batch: b.id,
          qty: stop.qty,
          req: r.id,
          state: "Reserved",
          tripId,
          driverSub: p.driver,
          claimUntil: Math.min(
            b.cutoffAt ?? b.useBy!,
            p.pickup + b.useBy! - p.finish,
          ),
          cutoffAt: b.cutoffAt ?? b.useBy!,
          accepted: trip.some(
            (a) => a.req === r.id && a.accepted && a.qty === stop.qty,
          ),
          eta: stop.eta,
        });
      }
      s.plan = undefined;
      log(tripId + " reserved · offered to " + v.id, "Supervisor");
      break;
    }
    case "trips": {
      if (role === "admin") actor = first?.driverSub;
      if (c.action === "Delay" || c.action === "Cancel")
        check(c.reason?.trim(), "A reason is required.");
      if (c.action === "Delay") check(first?.state === "In transit");
      if (
        c.action === "Cancel" ||
        c.action === "SimulateDelay" ||
        c.action === "Expire"
      )
        check(!first?.custodyAt);
      if (c.action === "Decline") check(first?.state === "Reserved");
      const v = s.drivers.find((x) => x.id === actor);
      check(v);
      if (c.action === "Availability") {
        check(
          first?.driverSub !== actor,
          "Cancel the current assignment first.",
        );
        if (c.capacity !== undefined) {
          check(
            whole(c.capacity) && c.capacity > 0,
            "Enter a positive capacity.",
          );
          v.capacity = c.capacity;
        }
        v.available = !v.available;
        touch(v);
        log(actor + (v.available ? " available" : " unavailable"));
        break;
      }
      check(
        first &&
          first.driverSub === actor &&
          !s.revoked.includes(actor) &&
          first.state !== "Custody hold",
        "409 · Claim revoked or unavailable.",
      );
      let next = "",
        reason = "";
      if (c.action === "Accept") {
        check(first.state === "Reserved" && s.clock <= first.claimUntil);
        next = "Claimed";
      } else if (c.action === "Pickup") {
        check(
          first.state === "Claimed" &&
            Math.max(s.clock, 15 + s.delay) <= first.claimUntil,
          "Claim expired. Replan before pickup.",
        );
        s.clock = Math.max(s.clock, 15 + s.delay);
        next = "In transit";
      } else if (first.custodyAt) {
        next = "Custody hold";
        reason = "Contact reviewer. Follow partner instructions.";
        if (c.action === "Delay") s.clock += c.minutes ?? 8;
      } else {
        if (c.action === "Expire") s.clock = first.claimUntil + 1;
        else if (c.action === "SimulateDelay") {
          s.delay += c.minutes ?? 8;
          s.clock = Math.max(s.clock, 15 + s.delay);
        } else s.clock = Math.max(s.clock, 8);
        next = "Replanning";
        s.revoked.push(actor);
        v.claimVersion++;
        touch(v);
        reason = "Claim revoked · " + c.action;
      }
      for (const a of trip) {
        a.state = next;
        if (next === "Replanning") a.driverSub = "";
        if (next === "In transit") a.custodyAt = iso(s.clock);
        touch(a);
      }
      log(
        actor + " · " + next + " " + reason + " " + (c.reason ?? ""),
        "Supervisor",
        c.action,
      );
      break;
    }
    case "match":
    case "receipts": {
      const a = s.alloc.find((x) => x.id === c.id),
        r = s.requests.find((x) => x.id === a?.req);
      check(
        a && r && r.org === actor,
        "403 · Confirm only your own allocation.",
      );
      if (a.state === "Delivered") return current;
      check(["Reserved", "Claimed", "In transit"].includes(a.state));
      if (c.op === "match") {
        a.accepted = true;
        touch(a);
        log(actor + " accepted " + a.qty);
        break;
      }
      check(
        a.accepted &&
          a === first &&
          a.state === "In transit" &&
          Math.max(s.clock, a.eta) <=
            Math.min(
              s.batches.find((b) => b.id === a.batch)?.useBy ?? 0,
              r.closeAt,
            ),
        "Wait for your stop and accept this match first.",
      );
      s.clock = Math.max(s.clock, a.eta);
      r.received += a.qty;
      r.reserved -= a.qty;
      a.state = "Delivered";
      const b = s.batches.find((x) => x.id === a.batch)!;
      b.reserved -= a.qty;
      if (!b.reserved && !b.available) b.state = "Delivered";
      touch(a);
      touch(b);
      touch(r);
      s.receipts.push({
        allocation: a.id,
        accepted: a.qty,
        recipientSub: actor,
        eventId: "E-" + a.id,
        confirmedAt: iso(s.clock),
        proofRef: "P-" + a.id,
      });
      log(actor + " · " + a.qty + " meals confirmed");
      break;
    }
    case "recovery": {
      const r = s.recovery;
      const allowed: Record<string, string[]> = {
        "Awaiting capacity": ["Schedule", "Rejected"],
        Scheduled: ["Collected", "Rejected"],
        Collected: ["Received"],
        Received: ["Processed"],
        Rejected: ["Disposal recorded"],
      };
      check(allowed[r.state]?.includes(c.action));
      if (c.action === "Rejected")
        check(c.reason?.trim(), "A decline reason is required.");
      if (c.action === "Collected" || c.action === "Processed") {
        const g = toGrams(c.weight ?? "");
        check(g > 0, "Enter measured kilograms.");
        if (c.action === "Collected") r.collectedGrams = g;
        else {
          check(
            r.collectedGrams && g <= r.collectedGrams,
            "Processed weight cannot exceed collection.",
          );
          r.processedGrams = g;
        }
      }
      if (c.action === "Schedule") {
        check(
          c.data.capacity >= r.weightKg &&
            c.data.material === r.material &&
            c.data.slot.trim(),
          "Material or slot unavailable. Check capacity or reject the batch.",
        );
        s.facility = c.data;
        r.state = "Scheduled";
      } else r.state = c.action;
      if (r.state === "Received") r.receivedAt = iso(s.clock);
      if (r.state === "Collected") r.collectedAt = iso(s.clock);
      if (r.state === "Processed") {
        r.processedAt = iso(s.clock);
        r.proofRef = "P-R1";
      }
      touch(r);
      log(r.batch + " · " + r.state + " " + (c.reason ?? ""));
      break;
    }
  }
  return s;
}

let localOperation = 0;
const operations = new Map<string, { hash: string; result: Promise<State> }>();
export const api = {
  async health() {
    return { authenticated: true, seeded: true };
  },
  async uploads(file: File) {
    validatePhoto(file);
    const bitmap = await createImageBitmap(file).catch(() => null);
    check(bitmap, "Image cannot be decoded. Choose another file.");
    bitmap.close();

    return URL.createObjectURL(file);
  },
  async mutate(
    s: State,
    c: Command,
    role: Role,
    actor: string,
    key: string = globalThis.crypto?.randomUUID?.() ?? String(++localOperation),
  ) {
    const prev = operations.get(key),
      hash = JSON.stringify([role, actor, c]);
    if (prev) {
      check(
        prev.hash === hash,
        "409 · Operation key reused with a different request.",
      );
      return prev.result;
    }
    const result = Promise.resolve().then(() => apply(s, c, role, actor));
    operations.set(key, { hash, result });
    try {
      return await result;
    } catch (e) {
      operations.delete(key);
      throw e;
    }
  },
  reset() {
    operations.clear();
  },
  async operations(s: State) {
    return demoOperations(s);
  },
  async impact(s: State) {
    return demoImpact(s);
  },
};
