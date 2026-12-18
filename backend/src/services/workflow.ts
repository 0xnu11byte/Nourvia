import {demoEligible,predictDemo} from "../ml/predict.ts";
import {nova} from "../ai/supervisor.ts";
import {
  canonical,
  current,
  DomainError,
  hash,
  minutes,
  requireState as check,
  uid,
  view,
} from "../models/model.ts";
import type { Actor, Fields, Row } from "../models/model.ts";
import type { Change, Ledger } from "../db/ledger.ts";
import type { Providers } from "./providers.ts";

const batchFields = ["dish", "qty", "unit", "state", "version"];
const requestFields = [
  "requested",
  "reserved",
  "received",
  "openQty",
  "version",
  "state",
];
const tripFields = ["version", "state", "stops", "route", "claimUntil"];
const recoveryFields = [
  "version",
  "material",
  "state",
  "estimatedGrams",
  "collectedGrams",
  "processedGrams",
];
const receiptFields = ["allocationId", "acceptedQty", "confirmedAt"];
type Stop = {
  allocationId: string;
  requestId: string;
  qty: number;
  eta: string;
  handoffMinutes: number;
};
type Context = {
  operation: string;
  key?: string;
  data: Fields;
  params: Fields;
  verify?: (result: Fields) => void;
};
const keyFor = (zone: string, entity: string) => `ZONE#${zone}#${entity}`;
const summary = (row: Row, fields: string[]) => view(row, fields);
const ack = (row: Row) => view(row, ["version", "state"]);
const orgId = (row: Row) => row.org;

export class Workflow {
  readonly ledger: Ledger;
  readonly providers: Providers;
  readonly actor: Actor;
  readonly now: string;
  readonly correlationId: string;
  readonly changes: Change[] = [];
  constructor(
    ledger: Ledger,
    providers: Providers,
    actor: Actor,
    now = current(),
    correlationId = uid()
  ) {
    this.ledger = ledger;
    this.providers = providers;
    this.actor = actor;
    this.now = now;
    this.correlationId = correlationId;
  }
  async get(pk: string, sk = "META") {
    const row = await this.ledger.get(pk, sk);
    check(row, "Record not found.", 404, "not_found");
    return row;
  }
  scope(row: Row, own = true, owner = "org") {
    check(
      row.zone === this.actor.zone &&
        (!own || row[owner] === this.actor.org || this.actor.role === "admin"),
      "This record is outside your assigned scope.",
      403,
      "forbidden"
    );
    return row;
  }
  version(row: Row, expected: number) {
    check(row.version === expected, "Record changed. Refresh and retry.");
  }
  insert(
    entity: string,
    PK: string,
    fields: Fields,
    SK = "META",
    indexed = true
  ): Row {
    const id = fields.id ?? uid();
    const row: Row = {
      ...fields,
      PK,
      SK,
      entity,
      id,
      schemaVersion: 1,
      version: 1,
      zone: this.actor.zone,
      createdAt: this.now,
      updatedAt: this.now,
    };
    if (indexed)
      Object.assign(row, {
        G1PK: keyFor(this.actor.zone, entity),
        G1SK: `${this.now}#${id}`,
      });
    this.changes.push({ row });
    return row;
  }
  revise(old: Row, fields: Fields): Row {
    const row = {
      ...old,
      ...fields,
      version: old.version + 1,
      updatedAt: this.now,
    };
    this.changes.push({ row, expect: old.version });
    return row;
  }
  async zone(entity: string, limit = 100) {
    return (
      await this.ledger.list(keyFor(this.actor.zone, entity), { limit })
    ).filter((o) => o.zone === this.actor.zone);
  }
  async execute(ctx: Context) {
    if (!ctx.key) {
      const result = await this.operation(ctx);
      ctx.verify?.(result);
      return result;
    }
    const PK = `ACTOR#${this.actor.sub}`,
      SK = `OP#${ctx.operation}#${ctx.key}`;
    const fingerprint = hash(canonical({ data: ctx.data, params: ctx.params }));
    const replay = (row: Row) => {
      check(
        row.fingerprint === fingerprint,
        "Idempotency key was used with a different payload."
      );
      return row.result;
    };
    const previous = await this.ledger.get(PK, SK);
    if (previous) return replay(previous);
    const result = await this.operation(ctx);
    ctx.verify?.(result);
    if (this.changes.length && typeof result.id === "string") {
      const eventId = uid();
      this.insert("Event", `EVENT#${eventId}`, {
        id: eventId,
        org: this.actor.org,
        type: ctx.operation,
        resourceId: result.id,
        at: this.now,
      });
    }
    this.insert(
      "Operation",
      PK,
      {
        fingerprint,
        result,
        purgeAt: Math.floor(Date.parse(this.now) / 1000) + 86400,
      },
      SK,
      false
    );
    try {
      await this.ledger.commit(this.changes);
    } catch (error) {
      if (!(error instanceof DomainError) || error.status !== 409) throw error;
      const winner = await this.ledger.get(PK, SK);
      if (winner) return replay(winner);
      throw error;
    }
    return result;
  }
  async location(id: string, org?: string) {
    const row = this.scope(await this.get(`LOC#${id}`), false);
    check(
      !org || row.org === org,
      "Location does not belong to the organization.",
      403,
      "forbidden"
    );
    check(
      typeof row.lng === "number" && typeof row.lat === "number",
      "Location has no routing coordinates.",
      400,
      "validation_error"
    );
    return [row.lng, row.lat] as [number, number];
  }
  async operation({ operation, data, params }: Context): Promise<Fields> {
    const { role, org } = this.actor;
    switch (operation) {
      case "novaChat": case "novaScreen": case "novaConfirm": return nova(this,operation,data,params);
      case "health":
        return { authenticated: true, seeded: false };
      case "listBatches":
        return {
          items: (await this.zone("Batch"))
            .filter((r) => role === "admin" || r.org === org)
            .map((r) => summary(r, batchFields)),
        };
      case "getBatch":
        return summary(
          this.scope(await this.get(`BATCH#${params.id}`)),
          batchFields
        );
      case "listReviews": {
        const batch = this.scope(await this.get(`BATCH#${params.id}`));
        return {
          items: (await this.ledger.list(batch.PK, { kind: "REVIEW#" })).map(
            (r) => summary(r, ["decision", "missing", "reason", "createdAt"])
          ),
        };
      }
      case "getEvidence":
        return this.getEvidence(params.id);
      case "prepareUpload":
        return this.upload(data);
      case "createBatch":
        return this.submit(data);
      case "addEvidence":
      case "reviewBatch":
        return this.review(operation, data, params.id);
      case "createRequest":
      case "updateRequest":
        return this.request(operation, data, params.id);
      case "updateAvailability":
        return this.availability(data);
      case "listServices":
        return {
          items: (
            await this.ledger.list(`KITCHEN#${org}`, { kind: "DAY#" })
          ).filter(r=>r.zone===this.actor.zone&&r.org===org).map((r) => summary(r, ["version", "input", "actuals"])),
        };
      case "recordService":
        return this.recordService(data);
      case "forecast":
        return this.forecast(data);
      case "proposePlan":
        return this.plan(data.batchId);
      case "reservePlan":
        return this.reserve(data);
      case "getTrip":
        return this.visibleTrip(
          this.scope(await this.get(`TRIP#${params.id}`), false)
        );
      case "changeTrip":
        return this.changeTrip(params.id, params.action, data);
      case "confirmReceipt":
        return this.receipt(data);
      case "getRecovery":
        return summary(
          this.scope(await this.get(`RECOVERY#${params.id}`), true, "facility"),
          recoveryFields
        );
      case "requestRecovery":
        return this.recovery(data);
      case "changeRecovery":
        return this.changeRecovery(params.id, params.action, data);
      case "getOperations":
        return this.operations(params.zone);
      case "getImpact":
        return this.impact();
      default:
        throw new DomainError(404, "not_found", "Route not found.");
    }
  }
  async upload(data: Fields) {
    check(
      data.sizeBytes <= 5_000_000,
      "Photo exceeds 5 MB.",
      400,
      "validation_error"
    );
    const id = uid(),
      objectKey = `private/${this.actor.org}/${id}`,
      expiresAt = minutes(this.now, 5);
    const putUrl = await this.providers.signPut(
      objectKey,
      data.mime,
      data.sizeBytes
    );
    this.insert(
      "Upload",
      `UPLOAD#${id}`,
      { id, org: this.actor.org, objectKey, ...data, expiresAt },
      "META",
      false
    );
    return { id, putUrl, expiresAt };
  }
  async evidence(data: Fields): Promise<Fields> {
    const verified: Fields = {};
    if (data.locationRef) await this.location(data.locationRef, this.actor.org);
    if (data.uploadId) {
      const upload = this.scope(await this.get(`UPLOAD#${data.uploadId}`));
      verified.photoObjectKey = upload.objectKey;
      verified.photoVersion = await this.providers.verifyObject(
        upload.objectKey,
        upload.mime,
        upload.sizeBytes
      );
    }
    if (data.cookedAt)
      check(
        data.cookedAt <= this.now,
        "Preparation time cannot be in the future.",
        400,
        "validation_error"
      );
    return verified;
  }
  async getEvidence(batchId: string) {
    const row = this.scope(await this.get(`BATCH#${batchId}`));
    const fields = summary(row, [
      "cookedAt",
      "storage",
      "allergens",
      "diet",
      "locationRef",
      "useBy",
      "cutoffAt",
    ]);
    if (row.photoObjectKey && row.photoVersion) {
      fields.photoUrl = await this.providers.signGet(
        row.photoObjectKey,
        row.photoVersion
      );
      fields.photoExpiresAt = minutes(this.now, 5);
    }
    return fields;
  }
  async submit(data: Fields) {
    const verified = await this.evidence(data);
    check(
      data.source === (this.actor.role === "kitchen" ? "kitchen" : "external"),
      "Batch source does not match your role.",
      400,
      "validation_error"
    );
    const id = uid();
    const row = this.insert("Batch", `BATCH#${id}`, {
      ...data,
      ...verified,
      id,
      batchId: id,
      org: this.actor.org,
      available: data.qty,
      reserved: 0,
      delivered: 0,
      diverted: 0,
      state: "HOLD",
    });
    return summary(row, batchFields);
  }
  async review(operation: string, data: Fields, id: string) {
    const batch = this.scope(await this.get(`BATCH#${id}`));
    this.version(batch, data.version);
    check(
      ["HOLD", "NEEDS_EVIDENCE"].includes(batch.state),
      "Batch is no longer awaiting review."
    );
    const { version, ...fields } = data;
    if (operation === "addEvidence") {
      check(
        Object.keys(fields).length,
        "Supply at least one evidence field.",
        400,
        "validation_error"
      );
      const verified = await this.evidence(fields);
      return ack(this.revise(batch, { ...fields, ...verified, state: "HOLD" }));
    }
    const { decision, missing, reason, cutoffAt, useBy } = fields;
    check(
      decision !== "HOLD",
      "Choose a review decision.",
      400,
      "validation_error"
    );
    if (decision === "NEEDS_EVIDENCE")
      check(
        missing.length,
        "List the missing evidence.",
        400,
        "validation_error"
      );
    if (decision === "APPROVED") {
      check(
        batch.unit === "meal" &&
          batch.cookedAt <= this.now &&
          batch.storage &&
          batch.locationRef &&
          !missing.length,
        "The batch needs complete handling and pickup evidence."
      );
      check(
        this.scope(await this.get(`ORG#${batch.org}`), false).verified,
        "The donating organization requires verification."
      );
      check(
        this.now < cutoffAt && cutoffAt < useBy,
        "Enter eligible pickup and use-by deadlines.",
        400,
        "validation_error"
      );
    }
    const idReview = uid();
    this.revise(batch, {
      state: decision,
      latestReviewId: idReview,
      ...(decision === "APPROVED" ? { cutoffAt, useBy } : {}),
    });
    return ack(
      this.insert(
        "Review",
        batch.PK,
        {
          id: idReview,
          reviewerSub: this.actor.sub,
          decision,
          missing,
          reason,
          cutoffAt,
          useBy,
        },
        `REVIEW#${this.now}#${idReview}`,
        false
      )
    );
  }
  async request(operation: string, data: Fields, id?: string) {
    const existing =
      operation === "updateRequest"
        ? this.scope(await this.get(`REQ#${id}`))
        : undefined;
    const { version, ...fields } = data;
    if (existing) {
      this.version(existing, version);
      check(existing.state !== "CLOSED", "This request is closed.");
      check(
        !existing.reserved ||
          Object.keys(fields).every((k) => k === "requested"),
        "Release active reservations before editing delivery constraints."
      );
    }
    const input = { ...existing, ...fields };
    await this.location(input.locationRef, this.actor.org);
    check(
      input.receiveFrom < input.closeAt && this.now < input.closeAt,
      "Enter a valid receiving window.",
      400,
      "validation_error"
    );
    const reserved = existing?.reserved ?? 0,
      received = existing?.received ?? 0;
    check(
      input.requested >= received + reserved,
      "Requested quantity would invalidate current reservations."
    );
    const totals = {
      ...fields,
      reserved,
      received,
      openQty: input.requested - received - reserved,
      state: input.requested === received ? "FULFILLED" : "OPEN",
    };
    const requestId = id ?? uid();
    const row = existing
      ? this.revise(existing, totals)
      : this.insert("Request", `REQ#${requestId}`, {
          ...totals,
          id: requestId,
          requestId,
          org: this.actor.org,
        });
    return summary(row, requestFields);
  }
  async availability(data: Fields) {
    const pk = `USER#${this.actor.sub}`,
      existing = await this.ledger.get(pk, "SHIFT");
    if (existing) this.scope(existing);
    check(!existing?.activeTripId, "Finish or cancel the assigned trip first.");
    return ack(
      existing
        ? this.revise(existing, { ...data, lastSeen: this.now })
        : this.insert(
            "Shift",
            pk,
            {
              ...data,
              id: this.actor.sub,
              org: this.actor.org,
              sub: this.actor.sub,
              lastSeen: this.now,
            },
            "SHIFT"
          )
    );
  }
  async recordService(data: Fields) {
    const { input, actuals } = data;
    check(
      actuals.served + actuals.leftover <= actuals.cooked,
      "The portion totals exceed the cooked quantity.",
      400,
      "validation_error"
    );
    const pk = `KITCHEN#${this.actor.org}`,
      sk = `DAY#${input.serviceDate}#${input.slot}`;
    const old = await this.ledger.get(pk, sk);
    return ack(
      old
        ? this.revise(this.scope(old), data)
        : this.insert(
            "KitchenService",
            pk,
            { ...data, org: this.actor.org },
            sk,
            false
          )
    );
  }
  async forecast(input: Fields) {
    const history = (
      await this.ledger.list(`KITCHEN#${this.actor.org}`, { kind: "DAY#" })
    )
      .filter(
        (r) =>
          r.zone === this.actor.zone && r.org === this.actor.org &&
          r.input.slot === input.slot &&
          r.input.serviceDate < input.serviceDate &&
          r.actuals &&
          r.input.registered > 0
      )
      .sort((a, b) => b.input.serviceDate.localeCompare(a.input.serviceDate))
      .slice(0, 28);
    check(
      history.length >= 3,
      "Record at least three comparable past services to calculate a forecast."
    );
    const rates = history
      .map((r) =>
        Math.min(1, (r.actuals.served + r.actuals.unmet) / r.input.registered)
      )
      .sort((a, b) => a - b);
    const at = (q: number) =>
      Math.ceil(input.registered * rates[Math.floor((rates.length - 1) * q)]);
    let result: Fields = {
      low: at(0.2),
      high: at(0.8),
      initial: at(0.5),
      reserve: at(0.8) - at(0.5),
      modelVersion: "attendance-percentiles-1",
      reason: `Calculated from ${rates.length} comparable recorded services.`,
      estimateSource:"recorded_history",uncertaintyMethod:"Historical attendance-rate percentiles, not a calibrated prediction interval",
    };
    if(demoEligible(this.actor.org)){
      try{result=predictDemo(input,history);}
      catch(error){console.warn(JSON.stringify({event:"forecast_demo_fallback",reason:error instanceof Error?error.message:"model unavailable"}));result.reason+=" Demonstration model unavailable; historical fallback.";}
    }
    const forecastId=uid();
    result={...result,forecastId,forecastAt:this.now,historyCount:history.length};
    this.insert("Forecast","FORECAST#"+forecastId,{id:forecastId,org:this.actor.org,input,result},"META",false);
    this.insert("ForecastReference","KITCHEN#"+this.actor.org,{id:forecastId,org:this.actor.org,input,result},"PRED#"+this.now+"#"+forecastId,false);
    // Preserve the old strict response shape for real operational clients.
    if(!demoEligible(this.actor.org)){
      const {low,high,initial,reserve,modelVersion,reason}=result;
      return {low,high,initial,reserve,modelVersion,reason};
    }
    return result;
  }

  eligible(batch: Row) {
    check(
      batch.state === "APPROVED" &&
        batch.unit === "meal" &&
        this.now < batch.cutoffAt &&
        this.now < batch.useBy,
      "Batch is outside its approved pickup window."
    );
  }
  async route(
    batch: Row,
    stops: { allocationId: string; requestId: string; qty: number }[],
    pickupAt: string
  ) {
    let cursor = pickupAt,
      total = 0,
      pickupBy = batch.cutoffAt;
    let from = await this.location(batch.locationRef, batch.org);
    const scheduled: Stop[] = [];
    for (const stop of stops) {
      const target = this.scope(await this.get(`REQ#${stop.requestId}`), false);
      const to = await this.location(target.locationRef, target.org);
      const travel = await this.providers.driveMinutes(from, to, cursor);
      total += travel;
      const eta = minutes(cursor, travel),
        finish = minutes(eta, 3);
      check(
        target.receiveFrom <= eta && finish <= target.closeAt,
        "A shelter cannot receive this trip in its service window."
      );
      const elapsed = (Date.parse(finish) - Date.parse(pickupAt)) / 60_000;
      pickupBy = [pickupBy, minutes(target.closeAt, -elapsed)].sort()[0];
      scheduled.push({ ...stop, eta, handoffMinutes: 3 });
      cursor = finish;
      from = to;
    }
    const servingMinutes = 15,
      bufferMinutes = 10,
      finish = minutes(cursor, servingMinutes + bufferMinutes);
    pickupBy = [
      pickupBy,
      minutes(
        batch.useBy,
        -(Date.parse(finish) - Date.parse(pickupAt)) / 60_000
      ),
    ].sort()[0];
    check(
      pickupAt <= pickupBy,
      "This route does not fit the recorded deadlines."
    );
    return {
      stops: scheduled,
      route: {
        source: "location_service",
        travelMinutes: total,
        pickupBy,
        servingMinutes,
        bufferMinutes,
        slackMinutes: Math.floor(
          (Date.parse(batch.useBy) - Date.parse(finish)) / 60_000
        ),
      },
    };
  }
  async plan(id: string) {
    const batch = this.scope(await this.get(`BATCH#${id}`), false);
    this.eligible(batch);
    const active = (await this.zone("Shift")).filter(
      (s) => s.available && !s.activeTripId
    );
    const capacity = Math.min(
      batch.available,
      Math.max(0, ...active.map((s) => s.capacity))
    );
    check(capacity > 0, "No available meals or volunteer capacity.");
    const rank: Fields = { critical: 0, high: 1, normal: 2 },
      allergens = new Set<string>(
        batch.allergens.map((x: string) => x.toLowerCase())
      );
    const requests = (await this.zone("Request"))
      .filter(
        (r) =>
          r.state === "OPEN" &&
          r.openQty > 0 &&
          r.closeAt > this.now &&
          (r.diet === "unspecified" || r.diet === batch.diet) &&
          !r.allergenExclusions.some((x: string) =>
            allergens.has(x.toLowerCase())
          )
      )
      .sort(
        (a, b) =>
          rank[a.urgency] - rank[b.urgency] ||
          a.closeAt.localeCompare(b.closeAt)
      )
      .slice(0, 6);
    let chosen: Awaited<ReturnType<Workflow["route"]>> | undefined;
    const pickup = minutes(this.now, 5);
    for (let start = 0; start < requests.length && !chosen; start++) {
      const first = requests[start],
        one = {
          allocationId: uid(),
          requestId: first.requestId,
          qty: Math.min(capacity, first.openQty),
        };
      if (one.qty < capacity && requests[start + 1]) {
        const second = requests[start + 1];
        try {
          chosen = await this.route(
            batch,
            [
              one,
              {
                allocationId: uid(),
                requestId: second.requestId,
                qty: Math.min(capacity - one.qty, second.openQty),
              },
            ],
            pickup
          );
        } catch (e) {
          if (!(e instanceof DomainError) || e.status !== 409) throw e;
        }
      }
      if (!chosen)
        try {
          chosen = await this.route(batch, [one], pickup);
        } catch (e) {
          if (!(e instanceof DomainError) || e.status !== 409) throw e;
        }
    }
    check(chosen, "No route fits the recorded receiving and use-by windows.");
    const planId = uid(),
      expiresAt = [minutes(this.now, 5), chosen.route.pickupBy].sort()[0];
    const reason =
      "Matched current shelter demand and volunteer capacity using live route estimates.";
    this.insert(
      "RoutePlan",
      `PLAN#${planId}`,
      {
        id: planId,
        batchId: id,
        ...chosen,
        reason,
        expiresAt,
        batchVersion: batch.version,
        requestVersions: Object.fromEntries(
          requests.map((r) => [r.requestId, r.version])
        ),
        state: "PROPOSED",
        purgeAt: Math.floor(Date.parse(expiresAt) / 1000) + 3600,
      },
      "META",
      false
    );
    return { id: planId, batchId: id, ...chosen, reason };
  }
  async reserve(data: Fields) {
    const plan = this.scope(await this.get(`PLAN#${data.planId}`), false);
    check(
      plan.state === "PROPOSED" && this.now < plan.expiresAt,
      "Plan expired. Request a new route."
    );
    const batch = this.scope(await this.get(`BATCH#${plan.batchId}`), false);
    this.eligible(batch);
    this.version(batch, data.batchVersion);
    this.version(batch, plan.batchVersion);
    const total = (plan.stops as Stop[]).reduce((sum, s) => sum + s.qty, 0);
    check(batch.available >= total, "The available batch quantity changed.");
    const { stops, route } = await this.route(
      batch,
      plan.stops,
      minutes(this.now, 5)
    );
    const tripId = uid(),
      shelterOrgs = [];
    for (const stop of stops) {
      const request = this.scope(
        await this.get(`REQ#${stop.requestId}`),
        false
      );
      this.version(request, plan.requestVersions[stop.requestId]);
      check(
        request.state === "OPEN" && request.openQty >= stop.qty,
        "Shelter demand changed."
      );
      shelterOrgs.push(request.org);
      this.revise(request, {
        openQty: request.openQty - stop.qty,
        reserved: request.reserved + stop.qty,
      });
      this.insert(
        "Allocation",
        `ALLOC#${stop.allocationId}`,
        {
          id: stop.allocationId,
          tripId,
          batchId: batch.batchId,
          requestId: stop.requestId,
          org: request.org,
          qty: stop.qty,
          state: "RESERVED",
        },
        "META",
        false
      );
    }
    this.revise(plan, { state: "COMMITTED" });
    this.revise(batch, {
      available: batch.available - total,
      reserved: batch.reserved + total,
    });
    return ack(
      this.insert("Trip", `TRIP#${tripId}`, {
        id: tripId,
        tripId,
        batchId: batch.batchId,
        shelterOrgs,
        stops,
        route,
        state: "OFFERED",
        declined: [],
      })
    );
  }
  async visibleTrip(trip: Row) {
    const { role, sub, org } = this.actor,
      view = summary(trip, tripFields);
    if (role === "admin") return view;
    if (role === "volunteer") {
      check(
        trip.driverSub === sub ||
          (trip.state === "OFFERED" && !trip.declined.includes(sub)),
        "Trip is outside your assignments.",
        403,
        "forbidden"
      );
      return view;
    }
    const stops = [];
    for (const stop of trip.stops as Stop[]) {
      if ((await this.get(`REQ#${stop.requestId}`)).org === org)
        stops.push(stop);
    }
    check(
      stops.length,
      "Trip has no stop for your organization.",
      403,
      "forbidden"
    );
    return { ...view, stops };
  }
  async changeTrip(id: string, action: string, data: Fields) {
    const trip = this.scope(await this.get(`TRIP#${id}`), false);
    const batch = this.scope(await this.get(`BATCH#${trip.batchId}`), false);
    this.version(trip, data.version);
    const allocations = await Promise.all(
      (trip.stops as Stop[]).map((s) => this.get(`ALLOC#${s.allocationId}`))
    );
    const { role, sub } = this.actor;
    const offered =
      trip.state === "OFFERED" &&
      !trip.declined.includes(sub) &&
      this.now <= trip.route.pickupBy;
    if (["accept", "decline"].includes(action)) {
      check(
        role === "volunteer",
        "Only a volunteer can respond to an offer.",
        403,
        "forbidden"
      );
      check(offered, "The trip is no longer offered.");
    } else {
      check(
        role === "admin" || trip.driverSub === sub,
        "You do not hold this claim.",
        403,
        "forbidden"
      );
    }
    if (action === "decline")
      return ack(this.revise(trip, { declined: [...trip.declined, sub] }));
    if (action === "accept") {
      this.eligible(batch);
      const shift = this.scope(await this.get(`USER#${sub}`, "SHIFT"));
      check(
        shift.available &&
          !shift.activeTripId &&
          shift.capacity >= allocations.reduce((q, a) => q + a.qty, 0),
        "The shift cannot carry this trip."
      );
      this.revise(shift, { activeTripId: id });
      for (const allocation of allocations)
        this.revise(allocation, { state: "CLAIMED" });
      return ack(
        this.revise(trip, {
          state: "CLAIMED",
          driverSub: sub,
          claimUntil: trip.route.pickupBy,
        })
      );
    }
    if (action === "pickup") {
      check(
        role === "volunteer",
        "The claimed volunteer must confirm pickup.",
        403,
        "forbidden"
      );
      check(
        trip.state === "CLAIMED" && this.now <= trip.claimUntil,
        "The claim is unavailable or expired."
      );
      this.eligible(batch);
      const result = await this.route(batch, trip.stops, this.now);
      for (const allocation of allocations)
        this.revise(allocation, { state: "IN_TRANSIT" });
      return ack(
        this.revise(trip, {
          ...result,
          state: "IN_TRANSIT",
          custodyAt: this.now,
        })
      );
    }
    check(
      data.reason,
      "Provide a reason for this action.",
      400,
      "validation_error"
    );
    if (action === "delay") {
      check(
        trip.state === "IN_TRANSIT",
        "Only an in-transit trip can enter custody hold."
      );
      for (const allocation of allocations)
        if (allocation.state === "IN_TRANSIT")
          this.revise(allocation, { state: "CUSTODY_HOLD" });
      return ack(
        this.revise(trip, { state: "CUSTODY_HOLD", reason: data.reason })
      );
    }
    check(action === "cancel", "Unknown trip action.", 400, "validation_error");
    check(
      ["OFFERED", "CLAIMED"].includes(trip.state),
      "After pickup report a custody delay."
    );
    if (trip.driverSub) {
      const shift = this.scope(
        await this.get(`USER#${trip.driverSub}`, "SHIFT"),
        false
      );
      check(shift.activeTripId === id, "The shift assignment changed.");
      this.revise(shift, { activeTripId: null });
    }
    const next = {
      driverSub: undefined,
      claimUntil: undefined,
      reason: data.reason,
      declined: trip.driverSub
        ? [...trip.declined, trip.driverSub]
        : trip.declined,
    };
    if (role === "volunteer" && this.now < trip.route.pickupBy) {
      for (const allocation of allocations)
        this.revise(allocation, { state: "RESERVED" });
      return ack(this.revise(trip, { ...next, state: "OFFERED" }));
    }
    let total = 0;
    for (const a of allocations) {
      const req = this.scope(await this.get(`REQ#${a.requestId}`), false);
      this.revise(req, {
        reserved: req.reserved - a.qty,
        openQty: req.openQty + a.qty,
      });
      this.revise(a, { state: "RELEASED" });
      total += a.qty;
    }
    this.revise(batch, {
      available: batch.available + total,
      reserved: batch.reserved - total,
    });
    return ack(this.revise(trip, { ...next, state: "CANCELLED" }));
  }
  async counter(owner: string, delta: Fields) {
    const pk = `IMPACT#${this.actor.zone}#${owner}`;
    const row = await this.ledger.get(pk);
    const totals = Object.fromEntries(
      ["mealsDelivered", "gramsCollected", "gramsProcessed"].map((key) => [
        key,
        (row?.[key] ?? 0) + (delta[key] ?? 0),
      ])
    );
    if (row) this.revise(row, totals);
    else this.insert("Impact", pk, totals, "META", false);
  }
  async counters(owners: string[], delta: Fields) {
    for (const owner of new Set(["ZONE", ...owners.map((o) => `ORG#${o}`)]))
      await this.counter(owner, delta);
  }
  async receipt(data: Fields) {
    const alloc = this.scope(await this.get(`ALLOC#${data.allocationId}`));
    const old = await this.ledger.get(`RECEIPT#${alloc.id}`);
    if (old) {
      check(
        old.acceptedQty === data.acceptedQty,
        "This allocation already has a different receipt."
      );
      return summary(old, receiptFields);
    }
    const trip = this.scope(await this.get(`TRIP#${alloc.tripId}`), false),
      batch = this.scope(await this.get(`BATCH#${alloc.batchId}`), false);
    const request = this.scope(await this.get(`REQ#${alloc.requestId}`));
    check(
      alloc.state === "IN_TRANSIT" && trip.state === "IN_TRANSIT",
      "A receipt requires an in-transit allocation."
    );
    check(
      data.acceptedQty === alloc.qty,
      "Partial receipt needs authorized review."
    );
    check(
      request.receiveFrom <= this.now &&
        this.now <= request.closeAt &&
        minutes(
          this.now,
          trip.route.servingMinutes + trip.route.bufferMinutes
        ) <= batch.useBy,
      "The approved receiving deadline passed."
    );
    const other = await Promise.all(
      (trip.stops as Stop[])
        .filter((s) => s.allocationId !== alloc.id)
        .map((s) => this.get(`ALLOC#${s.allocationId}`))
    );
    const complete = other.every((a) => a.state === "DELIVERED");
    const qty = alloc.qty;
    this.revise(alloc, { state: "DELIVERED", acceptedQty: qty });
    this.revise(batch, {
      reserved: batch.reserved - qty,
      delivered: batch.delivered + qty,
    });
    const received = request.received + qty;
    this.revise(request, {
      received,
      reserved: request.reserved - qty,
      state: received === request.requested ? "FULFILLED" : request.state,
    });
    this.revise(trip, { state: complete ? "COMPLETED" : trip.state });
    if (complete) {
      const shift = this.scope(
        await this.get(`USER#${trip.driverSub}`, "SHIFT"),
        false
      );
      check(
        shift.activeTripId === trip.id,
        "The current shift assignment changed."
      );
      this.revise(shift, { activeTripId: null });
    }
    await this.counters([batch.org, request.org], { mealsDelivered: qty });
    return summary(
      this.insert(
        "Receipt",
        `RECEIPT#${alloc.id}`,
        {
          id: alloc.id,
          org: request.org,
          allocationId: alloc.id,
          acceptedQty: qty,
          confirmedAt: this.now,
          recipientSub: this.actor.sub,
        },
        "META",
        false
      ),
      receiptFields
    );
  }
  async recovery(data: Fields) {
    const batch = this.scope(await this.get(`BATCH#${data.batchId}`), false);
    check(
      batch.state === "RECOVERY_ONLY" &&
        batch.available > 0 &&
        !batch.recoveryId,
      "The batch cannot be dispatched for recovery."
    );
    const partner = (await this.zone("Organization")).find(
      (o) =>
        o.kind === "recovery" &&
        o.verified &&
        o.acceptedMaterials?.includes(data.material) &&
        o.capacityGrams >= data.estimatedGrams
    );
    check(partner, "No verified facility has compatible capacity.");
    const recoveryId = uid();
    this.revise(batch, { recoveryId });
    return ack(
      this.insert("Recovery", `RECOVERY#${recoveryId}`, {
        ...data,
        id: recoveryId,
        facility: partner.org,
        org: batch.org,
        state: "REQUESTED",
      })
    );
  }
  async changeRecovery(id: string, action: string, data: Fields) {
    const item = this.scope(await this.get(`RECOVERY#${id}`), true, "facility");
    this.version(item, data.version);
    const facility = this.scope(await this.get(`ORG#${item.facility}`), false);
    const batch = this.scope(await this.get(`BATCH#${item.batchId}`), false);
    const proof = data.proofRef ? { proofRef: data.proofRef } : {};
    if (action === "accept") {
      check(
        item.state === "REQUESTED" &&
          facility.capacityGrams >= item.estimatedGrams &&
          facility.verified &&
          facility.acceptedMaterials.includes(item.material),
        "Facility cannot accept this collection."
      );
      this.revise(facility, {
        capacityGrams: facility.capacityGrams - item.estimatedGrams,
      });
      return ack(this.revise(item, { state: "ACCEPTED" }));
    }
    if (action === "decline") {
      check(
        ["REQUESTED", "ACCEPTED"].includes(item.state),
        "Collection custody has already changed."
      );
      check(data.reason, "Provide a decline reason.", 400, "validation_error");
      if (item.state === "ACCEPTED")
        this.revise(facility, {
          capacityGrams: facility.capacityGrams + item.estimatedGrams,
        });
      this.revise(batch, { recoveryId: null });
      return ack(this.revise(item, { state: "DECLINED", reason: data.reason }));
    }
    if (action === "collect") {
      check(
        item.state === "ACCEPTED" &&
          data.grams > 0 &&
          batch.state === "RECOVERY_ONLY" &&
          batch.available > 0,
        "Collection requires an accepted record and measured grams."
      );
      const capacityGrams =
        facility.capacityGrams + item.estimatedGrams - data.grams;
      check(
        capacityGrams >= 0,
        "The measured weight exceeds facility capacity."
      );
      this.revise(facility, { capacityGrams });
      this.revise(batch, {
        diverted: batch.diverted + batch.available,
        available: 0,
      });
      await this.counters([facility.org, batch.org], {
        gramsCollected: data.grams,
      });
      return ack(
        this.revise(item, {
          ...proof,
          state: "COLLECTED",
          collectedAt: this.now,
          collectedGrams: data.grams,
        })
      );
    }
    check(
      action === "process" &&
        item.state === "COLLECTED" &&
        data.grams > 0 &&
        data.grams <= item.collectedGrams,
      "Processing requires a collected amount and valid processed grams."
    );
    this.revise(facility, {
      capacityGrams: facility.capacityGrams + data.grams,
    });
    await this.counters([facility.org, batch.org], {
      gramsProcessed: data.grams,
    });
    return ack(
      this.revise(item, {
        ...proof,
        state: "PROCESSED",
        processedAt: this.now,
        processedGrams: data.grams,
      })
    );
  }
  async impact() {
    const owner =
      this.actor.role === "admin" ? "ZONE" : `ORG#${this.actor.org}`;
    const row = await this.ledger.get(`IMPACT#${this.actor.zone}#${owner}`);
    return {
      mealsDelivered: row?.mealsDelivered ?? 0,
      gramsCollected: row?.gramsCollected ?? 0,
      gramsProcessed: row?.gramsProcessed ?? 0,
    };
  }
  async operations(zone?: string) {
    const { role, org } = this.actor;
    check(
      !zone || zone === this.actor.zone,
      "Service area is outside your assignment.",
      403,
      "forbidden"
    );
    const [batches, requests, trips, recovery, events, impact] =
      await Promise.all([
        this.zone("Batch"),
        this.zone("Request"),
        this.zone("Trip"),
        this.zone("Recovery"),
        this.zone("Event", 30),
        this.impact(),
      ]);
    const visible = [];
    if (["admin", "shelter", "volunteer"].includes(role))
      for (const trip of trips) {
        try {
          visible.push(await this.visibleTrip(trip));
        } catch (error) {
          if (!(error instanceof DomainError) || error.status !== 403)
            throw error;
        }
      }
    return {
      batches: batches
        .filter((r) => role === "admin" || orgId(r) === org)
        .map((r) => summary(r, batchFields)),
      requests: requests
        .filter((r) => role === "admin" || orgId(r) === org)
        .map((r) => summary(r, requestFields)),
      trips: visible,
      recovery: recovery
        .filter((r) => role === "admin" || r.facility === org || r.org === org)
        .map((r) => summary(r, recoveryFields)),
      events: events
        .filter((r) => role === "admin" || r.org === org)
        .map((r) => summary(r, ["type", "resourceId", "at", "reason"])),
      impact,
    };
  }
}
