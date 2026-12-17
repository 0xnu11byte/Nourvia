import { randomBytes } from "node:crypto";
import { DomainError, ack, addMinutes, hash, id, key, minutesBetween, requireState as check, view } from "../models/model.ts";
import type { Actor, Fields, Route, Row, State, Stop } from "../models/model.ts";

const batchFields = ["dish","qty","unit","state","version"];
const requestFields = ["requested","reserved","received","openQty","version","state"];
const tripFields = ["version","state","stops","route","claimUntil"];
const recoveryFields = ["version","material","state","estimatedGrams","collectedGrams","processedGrams"];
const receiptFields = ["allocationId","acceptedQty","confirmedAt"];

export class Workflow {
  readonly state: State;
  readonly actor: Actor;
  readonly base: string;

  constructor(state: State, actor: Actor, base: string) {
    this.state=state; this.actor=actor; this.base=base;
  }
  get now(): string { return this.get("DEMO#01","READY").clock; }
  get(pk: string, sk="META"): Row {
    const row = this.state.records[key(pk,sk)];
    check(row,"Record not found.",404,"not_found");
    return row;
  }
  rows(entity: string) { return Object.values(this.state.records).filter(r=>r.entity===entity); }
  insert(entity: string, pk: string, sk: string, fields: Fields, mutable=false): Row {
    check(!this.state.records[key(pk,sk)],"Record already exists.");
    const row = { entity,schemaVersion:1,PK:pk,SK:sk,createdAt:this.now,...fields,
                  ...(mutable ? {version:1,updatedAt:this.now} : {}) };
    this.state.records[key(pk,sk)]=row;
    return row;
  }
  touch(row: Row, fields: Fields={}) { Object.assign(row,fields,{version:row.version+1,updatedAt:this.now}); }
  owned(row: Row, field="org"): Row {
    check(this.actor.role==="admin" || row[field]===this.actor.org,
          "This record is outside your organization.",403,"forbidden");
    return row;
  }
  version(row: Row, version: number) { check(row.version===version,"Record changed. Reload it before retrying."); }
  event(resourceId: string,eventType: string,reason: string,audience: string[]=[]) {
    const eventId=id();
    this.state.eventAudience[eventId]=audience;
    this.insert("Event","RUN#demo",`EVENT#${this.now}#${eventId}`,
                {eventId,eventType,resourceId,reason,zone:"SD",actorSub:this.actor.subject,runId:"demo"});
  }
  health() { return {authenticated:true,seeded:!!this.state.records[key("DEMO#01","READY")]}; }
  forecast(input: Fields) {
    const pk=`KITCHEN#${this.actor.org}`;
    const sk=`DAY#${input.serviceDate}#${input.slot}`;
    const service=this.state.records[key(pk,sk)] ??
      this.insert("KitchenService",pk,sk,{serviceId:id(),orgId:this.actor.org,input},true);
    const low=Math.round(input.registered*.87), high=Math.round(input.registered*.93);
    const initial=Math.round(input.registered*.875);
    const result={low,high,initial,reserve:high-initial,modelVersion:"demo-baseline",
                  reason:"Simulated attendance baseline."};
    const forecastId=id();
    this.insert("Forecast",pk,`PRED#${input.serviceDate}#${input.slot}#${forecastId}`,
                {forecastId,serviceId:service.serviceId,orgId:this.actor.org,input,result});
    return result;
  }
  recordService(data: Fields) {
    const { input, actuals }=data;
    check(actuals.served+actuals.leftover<=actuals.cooked,"Servings plus leftovers cannot exceed cooked portions.",400,"validation_error");
    const pk=`KITCHEN#${this.actor.org}`, sk=`DAY#${input.serviceDate}#${input.slot}`;
    const existing=this.state.records[key(pk,sk)];
    if (existing) this.touch(existing,{input,actuals});
    return ack(existing ?? this.insert("KitchenService",pk,sk,
      {serviceId:id(),orgId:this.actor.org,input,actuals},true),"serviceId");
  }
  listServices() {
    return {items:this.rows("KitchenService").filter(r=>r.orgId===this.actor.org)
                                       .map(r=>view(r,"serviceId",["version","input","actuals"]))};
  }
  prepareUpload(data: Fields) {
    check(data.sizeBytes<=5_000_000,"Photo exceeds 5 MB.",400,"validation_error");
    const uploadId=id(), token=randomBytes(32).toString("base64url");
    const org=this.actor.org!;
    const expiresAt=addMinutes(this.now,10);
    this.insert("Upload",`ORG#${org}`,`UPLOAD#${uploadId}`,{
      ...data,uploadId,orgId:org,createdBy:this.actor.subject,objectKey:`demo/${org}/${uploadId}`,
      uploadUntil:expiresAt,state:"PENDING",
    },true);
    this.state.uploads[hash(token)]={id:uploadId,org};
    return {id:uploadId,putUrl:new URL(`demo/uploads/${token}`,this.base).href,expiresAt};
  }
  verifyUpload(token: string, mime: string|undefined, buf: Buffer) {
    const marker=hash(token), item=this.state.uploads[marker];
    check(item,"Upload link is invalid.",404,"not_found");
    const row=this.get(`ORG#${item.org}`,`UPLOAD#${item.id}`);
    check(row.state==="PENDING" && this.now<row.uploadUntil,"Upload link expired or already used.");
    const valid=mime==="image/png" ? buf.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex")) :
      mime==="image/jpeg" ? buf.subarray(0,3).equals(Buffer.from("ffd8ff","hex")) :
      mime==="image/webp" && buf.subarray(0,4).toString()==="RIFF" && buf.subarray(8,12).toString()==="WEBP";
    check(valid && row.mime===mime && buf.length===row.sizeBytes,"Upload type, signature or size does not match.",400,"validation_error");
    this.touch(row,{state:"VERIFIED"});
    delete this.state.uploads[marker];
  }
  evidence(data: Fields) {
    if (data.uploadId) {
      check(this.get(`ORG#${this.actor.org}`,`UPLOAD#${data.uploadId}`).state==="VERIFIED",
            "Upload your photo before submitting.");
    }
    if (data.locationRef) this.owned(this.get(`LOC#${data.locationRef}`),"orgId");
  }
  createBatch(data: Fields) {
    this.evidence(data);
    check(data.source===(this.actor.role==="kitchen" ? "kitchen" : "external"),
          "Batch source must match the workspace.",400,"validation_error");
    if (data.serviceId) check(data.source==="kitchen" && this.rows("KitchenService")
      .some(r=>r.orgId===this.actor.org && r.serviceId===data.serviceId),"Kitchen service not found.",404,"not_found");
    const batchId=id();
    const row=this.insert("Batch",`BATCH#${batchId}`,"META",{
      ...data,batchId,org:this.actor.org,zone:"SD",available:data.qty,reserved:0,delivered:0,diverted:0,state:"HOLD",
    },true);
    this.event(batchId,"BatchSubmitted","Donation is awaiting review.",[row.org]);
    return view(row,"batchId",batchFields);
  }
  batch(id: string) { return this.get(`BATCH#${id}`); }
  getBatch(_: Fields,params: Fields) { return view(this.owned(this.batch(params.id)),"batchId",batchFields); }
  listBatches() {
    return {items:this.rows("Batch").filter(r=>this.actor.role==="admin" || r.org===this.actor.org)
                                    .map(r=>view(r,"batchId",batchFields))};
  }
  addEvidence(data: Fields,params: Fields) {
    const row=this.owned(this.batch(params.id)), {version,...evidence}=data;
    this.version(row,version);
    check(["HOLD","NEEDS_EVIDENCE"].includes(row.state),"Batch is no longer accepting evidence.");
    check(Object.keys(evidence).length,"Supply at least one evidence field.",400,"validation_error");
    this.evidence(evidence);
    this.touch(row,{...evidence,state:"HOLD"});
    this.event(row.batchId,"EvidenceSubmitted","Donor added evidence.",[row.org]);
    return ack(row,"batchId");
  }
  listReviews(_: Fields,params: Fields) {
    const batch=this.owned(this.batch(params.id));
    return {items:this.rows("Review").filter(r=>r.batchId===batch.batchId)
                      .map(r=>view(r,"reviewId",["decision","missing","reason","createdAt"]))};
  }
  reviewBatch(data: Fields,params: Fields) {
    const batch=this.batch(params.id), {version,...review}=data;
    this.version(batch,version);
    check(["HOLD","NEEDS_EVIDENCE"].includes(batch.state),"Batch has already been reviewed.");
    const decision=review.decision;
    check(decision!=="HOLD","Choose an explicit review decision.",400,"validation_error");
    if (decision==="NEEDS_EVIDENCE") check(review.missing.length,"List the missing evidence.",400,"validation_error");
    const deadlines: Fields={};
    if (decision==="APPROVED") {
      check(batch.unit==="meal" && batch.storage && batch.locationRef && batch.cookedAt && !review.missing.length,
            "Add preparation, handling and pickup evidence before approving.");
      check(this.get(`ORG#${batch.org}`).verified,"Donor organization is unverified.");
      check(batch.cookedAt<=this.now,"Preparation time cannot be in the future.");
      check(this.now<review.cutoffAt && review.cutoffAt<review.useBy,
            "Approval requires a future cutoff before the use-by time.",400,"validation_error");
      Object.assign(deadlines,{cutoffAt:review.cutoffAt,useBy:review.useBy});
    }
    const reviewId=id();
    const row=this.insert("Review",batch.PK,`REVIEW#${this.now}#${reviewId}`,
      {...review,reviewId,batchId:batch.batchId,reviewerSub:this.actor.subject,ruleVersion:"demo-1"});
    this.touch(batch,{state:decision,latestReviewId:reviewId,...deadlines});
    this.event(batch.batchId,"ReviewRecorded",review.reason,[batch.org]);
    return ack(row,"reviewId");
  }
  request(id: string) { return this.get(`REQ#${id}`); }
  createRequest(data: Fields) {
    this.owned(this.get(`LOC#${data.locationRef}`),"orgId");
    check(data.receiveFrom<data.closeAt && this.now<data.closeAt,
          "Enter a valid future receiving window.",400,"validation_error");
    const requestId=id();
    const row=this.insert("Request",`REQ#${requestId}`,"META",{
      ...data,requestId,org:this.actor.org,zone:"SD",reserved:0,received:0,openQty:data.requested,
      state:"OPEN",confirmedAt:this.now,
    },true);
    return view(row,"requestId",requestFields);
  }
  updateRequest(data: Fields,params: Fields) {
    const row=this.owned(this.request(params.id)), {version,...changes}=data;
    this.version(row,version);
    if (changes.locationRef) this.owned(this.get(`LOC#${changes.locationRef}`),"orgId");
    check(!row.reserved || Object.keys(changes).every(k=>k==="requested"),
          "Release current allocations before changing delivery constraints.");
    const requested=changes.requested??row.requested;
    check(requested>=row.received+row.reserved,"Quantity cannot be less than received plus reserved.");
    check((changes.receiveFrom??row.receiveFrom)<(changes.closeAt??row.closeAt),
          "Enter a valid receiving window.",400,"validation_error");
    this.touch(row,{...changes,openQty:requested-row.received-row.reserved,
                    state:requested===row.received ? "FULFILLED" : "OPEN",confirmedAt:this.now});
    return view(row,"requestId",requestFields);
  }

  approved(batch: Row) {
    check(batch.state==="APPROVED" && batch.unit==="meal" && this.now<batch.cutoffAt && batch.cutoffAt<batch.useBy,
          "Batch is not available for dispatch before its cutoff.");
  }
  route(batch: Row, stops: Omit<Stop,"eta"|"handoffMinutes">[], pickup: string): {stops:Stop[]; route:Route} {
    let travelMinutes=0, elapsed=0, pickupBy=batch.cutoffAt;
    const scheduled=stops.map((stop,index)=>{
      const travel=index===0 ? 12 : 10;
      travelMinutes+=travel;
      elapsed+=travel;
      const eta=addMinutes(pickup,elapsed);
      const request=this.request(stop.requestId);
      check(eta>=request.receiveFrom,"A shelter is not open at the expected arrival.");
      elapsed+=3;
      check(addMinutes(pickup,elapsed)<=request.closeAt,"A shelter closes before its handoff can finish.");
      pickupBy=[pickupBy,addMinutes(request.closeAt,-elapsed)].sort()[0];
      return {...stop,eta,handoffMinutes:3};
    });
    const completion=addMinutes(pickup,elapsed+25);
    check(completion<=batch.useBy,"Route exceeds the consumption deadline.");
    pickupBy=[pickupBy,addMinutes(batch.useBy,-elapsed-25)].sort()[0];
    check(pickup<=pickupBy,"Pickup cutoff has passed.");
    return {stops:scheduled,route:{travelMinutes,servingMinutes:15,bufferMinutes:10,pickupBy,
            slackMinutes:Math.floor(minutesBetween(completion,batch.useBy)),source:"matrix"}};
  }
  simulatedPickup() { return [addMinutes(this.now,5),`${this.now.slice(0,10)}T14:45:00Z`].sort()[1]; }
  proposePlan(data: Fields) {
    const batch=this.batch(data.batchId);
    this.approved(batch);
    const capacities=this.rows("Shift").filter(s=>s.available && s.zone===batch.zone &&
      s.shiftDate===this.now.slice(0,10) && !s.activeTripId).map(s=>Number(s.capacity));
    check(capacities.length,"No driver is currently available.");
    const allergens=new Set<string>(batch.allergens.map((a:string)=>a.toLowerCase()));
    const priority: Record<string,number>={critical:0,high:1,normal:2};
    const requests=this.rows("Request").filter(r=>r.state==="OPEN" && r.openQty>0 && r.zone===batch.zone &&
      r.closeAt>this.now && (r.diet==="unspecified" || r.diet===batch.diet) &&
      !r.allergenExclusions.some((a:string)=>allergens.has(a.toLowerCase())))
      .sort((a,b)=>priority[a.urgency]-priority[b.urgency] ||
                    a.closeAt.localeCompare(b.closeAt) || a.requestId.localeCompare(b.requestId)).slice(0,20);
    const capacity=Math.min(batch.available,Math.max(...capacities));
    const orders=requests.flatMap(a=>[[a],...requests.filter(b=>b!==a).map(b=>[a,b])]);
    const candidates=[];
    for (const order of orders) {
      let remaining=capacity;
      const proposed=order.map(r=>{
        const qty=Math.min(remaining,r.openQty);
        remaining-=qty;
        return {allocationId:id(),requestId:r.requestId,qty};
      });
      if (proposed.some(s=>!s.qty)) continue;
      try {
        const result=this.route(batch,proposed,this.simulatedPickup());
        const counts=[0,0,0];
        order.forEach((r,i)=>{counts[priority[r.urgency]]+=proposed[i].qty;});
        candidates.push({result,counts});
      } catch (e) {
        if (!(e instanceof DomainError) || e.status!==409) throw e;
      }
    }
    candidates.sort((a,b)=>b.counts[0]-a.counts[0] || b.counts[1]-a.counts[1] ||
                          b.counts[2]-a.counts[2] || a.result.route.travelMinutes-b.result.route.travelMinutes);
    check(candidates.length,"No compatible route fits the available quantities and deadlines.");
    const {stops,route}=candidates[0].result, planId=id();
    const proposal=this.insert("RoutePlan",`PLAN#${planId}`,"META",{
      planId,batchId:batch.batchId,zone:batch.zone,stops,route,
      reason:"Selected compatible open shelter requests by urgency and receiving window.",
      requestVersions:Object.fromEntries(stops.map(s=>[s.requestId,this.request(s.requestId).version])),
      batchVersion:batch.version,expiresAt:[addMinutes(this.now,10),route.pickupBy].sort()[0],state:"PROPOSED",
    },true);
    return view(proposal,"planId",["batchId","stops","route","reason"]);
  }
  reservePlan(data: Fields) {
    const plan=this.get(`PLAN#${data.planId}`);
    check(plan.state==="PROPOSED" && this.now<plan.expiresAt,"Proposal has expired or was committed.");
    const batch=this.batch(plan.batchId);
    this.approved(batch);
    this.version(batch,plan.batchVersion);
    this.version(batch,data.batchVersion);
    const {stops,route}=this.route(batch,plan.stops,this.simulatedPickup());
    const total=stops.reduce((sum,s)=>sum+s.qty,0);
    check(batch.available>=total,"Batch quantity changed.");
    check(this.rows("Shift").some(s=>s.available && !s.activeTripId && s.zone===batch.zone &&
      s.shiftDate===this.now.slice(0,10) && s.capacity>=total),"No driver can currently carry the reserved quantity.");
    const tripId=id();
    for (const {requestId,qty,allocationId} of stops) {
      const request=this.request(requestId);
      this.version(request,plan.requestVersions[requestId]);
      check(request.state==="OPEN" && request.openQty>=qty,"Shelter demand changed.");
      this.touch(request,{reserved:request.reserved+qty,openQty:request.openQty-qty});
      const allocation=this.insert("Allocation",batch.PK,`ALLOC#${allocationId}`,{
        allocationId,batchId:batch.batchId,req:requestId,tripId,qty,state:"RESERVED",cutoffAt:route.pickupBy,
      },true);
      this.insert("IdLookup",`LOOKUP#ALLOC#${allocationId}`,"META",{
        publicId:allocationId,targetPK:allocation.PK,targetSK:allocation.SK,ownerOrg:request.org,
      });
    }
    this.touch(batch,{available:batch.available-total,reserved:batch.reserved+total});
    this.touch(plan,{state:"COMMITTED"});
    const trip=this.insert("Trip",`TRIP#${tripId}`,"META",{
      tripId,batchId:batch.batchId,zone:batch.zone,state:"OFFERED",claimVersion:1,stops,route,
    },true);
    this.event(tripId,"TripReserved",`Reserved ${total} meals across ${stops.length} stops.`,[batch.org]);
    return ack(trip,"tripId");
  }
  allocations(trip: Row): Row[] {
    return (trip.stops as Stop[]).map(s=>this.get(`BATCH#${trip.batchId}`,`ALLOC#${s.allocationId}`));
  }
  shift(subject: string) { return this.get(`USER#${subject}`,`SHIFT#${this.now.slice(0,10)}`); }
  updateAvailability(data: Fields) {
    const shift=this.shift(this.actor.subject);
    check(!shift.activeTripId,"Finish or cancel the active trip before changing availability.");
    this.touch(shift,{...data,lastSeen:this.now});
    return view(shift,"sub",["version"]);
  }
  tripView(trip: Row): Fields {
    const {role,subject,org}=this.actor;
    const result=view(trip,"tripId",tripFields);
    if (role==="admin") return result;
    if (role==="volunteer") {
      const declined=this.state.declined[trip.tripId]??[];
      check(trip.driverSub===subject || (trip.state==="OFFERED" && !declined.includes(subject)),
            "Trip is assigned to a different volunteer.",403,"forbidden");
      return result;
    }
    const stops=(trip.stops as Stop[]).filter(s=>this.request(s.requestId).org===org);
    check(stops.length,"Trip has no stop for your organization.",403,"forbidden");
    return {...result,stops};
  }
  getTrip(_: Fields,params: Fields) { return this.tripView(this.get(`TRIP#${params.id}`)); }
  detach(trip: Row) {
    const driver=trip.driverSub;
    delete trip.driverSub;
    delete trip.claimUntil;
    if (driver) {
      const shift=this.shift(driver);
      delete shift.activeTripId;
      this.touch(shift);
    }
    return driver as string|undefined;
  }
  release(trip: Row,batch: Row,allocations: Row[]) {
    let total=0;
    for (const allocation of allocations) {
      const request=this.request(allocation.req), qty=allocation.qty;
      this.touch(request,{reserved:request.reserved-qty,openQty:request.openQty+qty});
      this.touch(allocation,{state:"RELEASED",releasedQty:qty});
      total+=qty;
    }
    this.touch(batch,{reserved:batch.reserved-total,available:batch.available+total});
    this.touch(trip,{state:"CANCELLED",claimVersion:trip.claimVersion+1});
  }
  changeTrip(data: Fields,params: Fields) {
    const trip=this.get(`TRIP#${params.id}`), action=params.action;
    this.version(trip,data.version);
    const allocations=this.allocations(trip), batch=this.batch(trip.batchId);
    const {role,subject}=this.actor;
    const declined=this.state.declined[trip.tripId]??=[];
    if (action==="accept" || action==="decline") {
      check(role==="volunteer","A volunteer must accept or decline the offer.",403,"forbidden");
      check(trip.state==="OFFERED" && this.now<=trip.route.pickupBy && !declined.includes(subject),
            "This trip is no longer offered to this volunteer.");
    } else {
      check(role==="admin" || trip.driverSub===subject,"This volunteer does not hold the current claim.",403,"forbidden");
    }
    switch (action) {
      case "accept": {
        this.approved(batch);
        const shift=this.shift(subject);
        check(shift.available && !shift.activeTripId && shift.capacity>=allocations.reduce((sum,a)=>sum+a.qty,0),
              "Volunteer is unavailable or capacity is insufficient.");
        this.touch(shift,{activeTripId:trip.tripId});
        this.touch(trip,{state:"CLAIMED",driverSub:subject,claimUntil:trip.route.pickupBy,claimVersion:trip.claimVersion+1});
        allocations.forEach(a=>this.touch(a,{state:"CLAIMED"}));
        break;
      }
      case "decline":
        declined.push(subject);
        this.touch(trip);
        break;
      case "pickup":
        check(role==="volunteer","The assigned volunteer must confirm pickup.",403,"forbidden");
        check(trip.state==="CLAIMED" && this.now<=trip.claimUntil,"The pickup claim has expired.");
        this.approved(batch);
        this.touch(trip,{...this.route(batch,trip.stops,this.now),state:"IN_TRANSIT",custodyAt:this.now});
        allocations.forEach(a=>this.touch(a,{state:"IN_TRANSIT"}));
        break;
      case "cancel": {
        check(["CLAIMED","OFFERED"].includes(trip.state),"After pickup report a delay to the dispatcher.");
        check(data.reason,"Provide a cancellation reason.",400,"validation_error");
        const driver=this.detach(trip);
        if (driver) declined.push(driver);
        if (role==="admin") this.release(trip,batch,allocations);
        else {
          this.touch(trip,{state:"OFFERED",claimVersion:trip.claimVersion+1,reason:data.reason});
          allocations.forEach(a=>this.touch(a,{state:"RESERVED"}));
        }
        break;
      }
      case "delay":
        check(trip.state==="IN_TRANSIT","Only an in-transit trip can enter a custody hold.");
        check(data.reason,"Provide a delay reason.",400,"validation_error");
        this.touch(trip,{state:"CUSTODY_HOLD",reason:data.reason});
        allocations.filter(a=>a.state==="IN_TRANSIT").forEach(a=>this.touch(a,{state:"CUSTODY_HOLD"}));
        break;
      default:
        throw new DomainError(400,"validation_error","Unknown trip action.");
    }
    this.event(trip.tripId,"TripChanged",`${action} → ${trip.state}.`,
      [batch.org,subject,...allocations.map(a=>this.request(a.req).org)]);
    return ack(trip,"tripId");
  }
  confirmReceipt(data: Fields) {
    const reference=this.owned(this.get(`LOOKUP#ALLOC#${data.allocationId}`),"ownerOrg");
    const allocation=this.get(reference.targetPK,reference.targetSK);
    const batch=this.batch(allocation.batchId), request=this.owned(this.request(allocation.req));
    const trip=this.get(`TRIP#${allocation.tripId}`), receiptId=allocation.allocationId, qty=data.acceptedQty;
    const sk=`RECEIPT#${receiptId}`, existing=this.state.records[key(batch.PK,sk)];
    if (existing) {
      check(qty===existing.acceptedQty,"This allocation already has a different receipt.");
      return view(existing,"receiptId",receiptFields);
    }
    check(trip.state==="IN_TRANSIT" && allocation.state==="IN_TRANSIT",
          "A delivery can only be confirmed after pickup and outside a custody hold.");
    check(qty===allocation.qty,"Partial acceptance needs dispatcher review.");
    const stops=trip.stops as Stop[], index=stops.findIndex(s=>s.allocationId===receiptId);
    check(index>=0 && this.allocations(trip).slice(0,index).every(a=>a.state==="DELIVERED"),"Confirm the prior stop first.");
    const stop=stops[index];
    check(this.now>=addMinutes(stop.eta,stop.handoffMinutes) && request.receiveFrom<=this.now &&
          this.now<=request.closeAt && addMinutes(this.now,25)<=batch.useBy,
          "Handoff is outside the feasible receiving window.");
    this.touch(allocation,{state:"DELIVERED",acceptedQty:qty});
    this.touch(batch,{reserved:batch.reserved-qty,delivered:batch.delivered+qty});
    const received=request.received+qty;
    this.touch(request,{received,reserved:request.reserved-qty,state:received===request.requested ? "FULFILLED" : "OPEN"});
    const receipt=this.insert("Receipt",batch.PK,sk,{
      receiptId,allocationId:receiptId,batchId:batch.batchId,requestId:request.requestId,shelterOrg:request.org,
      acceptedQty:qty,recipientSub:this.actor.subject,eventId:id(),confirmedAt:this.now,
    });
    if (this.allocations(trip).every(a=>a.state==="DELIVERED")) {
      const shift=this.shift(trip.driverSub);
      delete shift.activeTripId;
      this.touch(shift);
      this.touch(trip,{state:"COMPLETED"});
    }
    this.event(receiptId,"DeliveryConfirmed",`Shelter confirmed ${qty} meals.`,[batch.org,request.org]);
    return view(receipt,"receiptId",receiptFields);
  }

  recovery(id: string) {
    const row=this.rows("Recovery").find(r=>r.recoveryId===id);
    check(row,"Recovery record not found.",404,"not_found");
    return this.owned(row,"facility");
  }
  getRecovery(_: Fields,params: Fields) { return view(this.recovery(params.id),"recoveryId",recoveryFields); }
  requestRecovery(data: Fields) {
    const batch=this.batch(data.batchId);
    check(batch.state==="RECOVERY_ONLY" && batch.unit==="g" && data.estimatedGrams<=batch.available &&
          data.material===batch.material,"Choose an eligible, available recovery-only batch measured in grams.");
    check(!this.rows("Recovery").some(r=>r.batchId===batch.batchId && r.state!=="DECLINED"),
          "A recovery record already exists for the batch.");
    const facility=this.rows("Organization").find(o=>o.kind==="recovery" && o.zone===batch.zone && o.verified &&
      o.acceptedMaterials.includes(data.material) && o.capacityGrams>=data.estimatedGrams);
    check(facility,"No configured facility accepts this material.");
    const recoveryId=id();
    const row=this.insert("Recovery",batch.PK,`RECOVERY#${recoveryId}`,{
      ...data,recoveryId,facility:facility.orgId,zone:batch.zone,state:"REQUESTED",
    },true);
    this.insert("IdLookup",`LOOKUP#RECOVERY#${recoveryId}`,"META",
      {publicId:recoveryId,targetPK:row.PK,targetSK:row.SK,ownerOrg:facility.orgId});
    this.event(recoveryId,"RecoveryRequested","Recovery partner can review the material.",[facility.orgId]);
    return ack(row,"recoveryId");
  }
  changeRecovery(data: Fields,params: Fields) {
    const row=this.recovery(params.id), facility=this.get(`ORG#${row.facility}`);
    this.version(row,data.version);
    switch(params.action) {
      case "accept":
        check(row.state==="REQUESTED" && facility.capacityGrams>=row.estimatedGrams &&
              facility.acceptedMaterials.includes(row.material),"Facility cannot accept the collection.");
        this.touch(facility,{capacityGrams:facility.capacityGrams-row.estimatedGrams});
        this.touch(row,{state:"ACCEPTED"});
        break;
      case "decline":
        check(["REQUESTED","ACCEPTED"].includes(row.state),"Collection custody has already changed.");
        check(data.reason,"Provide a reason.",400,"validation_error");
        if (row.state==="ACCEPTED") this.touch(facility,{capacityGrams:facility.capacityGrams+row.estimatedGrams});
        this.touch(row,{state:"DECLINED",reason:data.reason});
        break;
      case "collect": {
        check(row.state==="ACCEPTED" && data.grams,"Accept the collection and enter measured grams.");
        const batch=this.get(row.PK);
        check(batch.state==="RECOVERY_ONLY" && batch.available>=row.estimatedGrams,"Batch is no longer available for recovery.");
        const extra=data.grams-row.estimatedGrams;
        check(facility.capacityGrams>=extra,"Actual weight exceeds remaining facility capacity.");
        this.touch(facility,{capacityGrams:facility.capacityGrams-extra});
        this.touch(batch,{available:batch.available-row.estimatedGrams,diverted:batch.diverted+row.estimatedGrams});
        this.touch(row,{state:"COLLECTED",collectedGrams:data.grams,collectedAt:this.now});
        break;
      }
      case "process":
        check(row.state==="COLLECTED" && data.grams>0 && data.grams<=row.collectedGrams,
              "Processed grams must be positive and cannot exceed collected grams.");
        this.touch(facility,{capacityGrams:facility.capacityGrams+data.grams});
        this.touch(row,{state:"PROCESSED",processedGrams:data.grams,processedAt:this.now});
        break;
      default: throw new DomainError(400,"validation_error","Unknown recovery action.");
    }
    if (data.proofRef) row.proofRef=data.proofRef;
    this.event(row.recoveryId,"RecoveryChanged",`Recovery is ${row.state.toLowerCase()}.`,[row.facility]);
    return ack(row,"recoveryId");
  }
  getImpact() {
    const {role,org}=this.actor, source=["donor","kitchen"].includes(role);
    const receipts=this.rows("Receipt").filter(r=>role==="admin" || (role==="shelter" && r.shelterOrg===org) ||
      (source && this.get(r.PK).org===org));
    const recovery=this.rows("Recovery").filter(r=>role==="admin" || (role==="recovery" && r.facility===org) ||
      (source && this.get(r.PK).org===org));
    return {mealsDelivered:receipts.reduce((sum,r)=>sum+r.acceptedQty,0),
            gramsCollected:recovery.reduce((sum,r)=>sum+(r.collectedGrams??0),0),
            gramsProcessed:recovery.reduce((sum,r)=>sum+(r.processedGrams??0),0)};
  }
  getOperations(_: Fields,params: Fields) {
    const {role,org,subject}=this.actor;
    if (params.zone && params.zone!=="SD") {
      return {batches:[],requests:[],trips:[],recovery:[],events:[],
              impact:{mealsDelivered:0,gramsCollected:0,gramsProcessed:0}};
    }
    const trips=[];
    if (["admin","shelter","volunteer"].includes(role)) {
      for (const trip of this.rows("Trip")) {
        try { trips.push(this.tripView(trip)); }
        catch(e) { if (!(e instanceof DomainError) || e.status!==403) throw e; }
      }
    }
    const events=this.rows("Event").filter(r=>role==="admin" ||
      (this.state.eventAudience[r.eventId]??[]).some(x=>x===subject || x===org))
      .map(r=>({id:r.eventId,type:r.eventType,resourceId:r.resourceId,at:r.createdAt,reason:r.reason}))
      .sort((a,b)=>b.at.localeCompare(a.at));
    return {
      batches:this.listBatches().items,requests:this.rows("Request").filter(r=>role==="admin" || r.org===org)
                                                    .map(r=>view(r,"requestId",requestFields)),
      trips,recovery:this.rows("Recovery").filter(r=>role==="admin" || r.facility===org)
                                          .map(r=>view(r,"recoveryId",recoveryFields)),
      events,impact:this.getImpact(),
    };
  }
  advanceClock(clock: string) {
    check(this.now<=clock && clock.slice(0,10)===this.now.slice(0,10),
          "The clock moves forward within the demo date. Reset to start over.",400,"validation_error");
    this.touch(this.get("DEMO#01","READY"),{clock});
    for (const trip of this.rows("Trip")) {
      if (["OFFERED","CLAIMED"].includes(trip.state) && clock>trip.route.pickupBy) {
        const driver=this.detach(trip);
        this.release(trip,this.batch(trip.batchId),this.allocations(trip));
        this.event(trip.tripId,"TripExpired","Pickup cutoff passed and reservations were released.",driver?[driver]:[]);
      }
    }
    return {clock:this.now};
  }
}
