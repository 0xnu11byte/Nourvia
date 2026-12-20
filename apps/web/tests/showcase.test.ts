import test from "node:test";
import assert from "node:assert/strict";
import { seedShowcase, sample } from "../lib/fixtures";
import { active, apply, impact, open } from "../lib/api";
import type { Command } from "../lib/api";
import type { Role } from "../lib/types";
test("showcase history and live rescue remain consistent", () => {
  let s = seedShowcase();
  assert.deepEqual(impact(s), { meals: 60, kg: 24 });
  assert.equal(s.receipts.length, 3);
  assert.equal(s.batches.filter(b => b.state === "HOLD").length, 2);
  assert.equal(active(s).length, 0);
  assert.deepEqual(s.requests.map(open), [0, 30, 15]);
  const go = (c: Command, role: Role = "admin", actor: string = role) => { s = apply(s,c,role,actor); };
  go({op:"batches",data:sample},"donor");
  const id = s.batches[0].id;
  go({op:"reviews",id,version:1,reason:"Simulated logs reviewed",cutoffAt:30,useBy:75,decision:"Approved"});
  go({op:"plans",id});
  go({op:"reservations"});
  go({op:"trips",action:"Accept"},"volunteer","V1");
  go({op:"trips",action:"Pickup"},"volunteer","V1");
  for (const a of active(s)) {
    go({op:"match",id:a.id},"shelter",a.req);
    go({op:"receipts",id:a.id},"shelter",a.req);
  }
  for (const action of ["Schedule","Collected","Received","Processed"] as const)
    go({op:"recovery",action,weight:"8",data:s.facility},"recovery");
  assert.deepEqual(impact(s),{meals:105,kg:32});
  assert.equal(s.receipts.length,5);
  assert.deepEqual(s.requests.map(open),[0,0,0]);
});
