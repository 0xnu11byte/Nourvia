import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DynamoLedger, ZONE_INDEX } from "../src/db/ledger.ts";
import type { Fields,Row } from "../src/models/model.ts";

test("DynamoDB ledger conditions existing updates and inserts in a single write",async()=>{
  const calls:{name:string;params:Fields}[]=[];
  const row:Row={PK:"BATCH#abc",SK:"META",version:2,entity:"Batch",id:"abc",available:15};
  const ledger=new DynamoLedger("test-only-ledger",async(name,params)=>{
    calls.push({name,params});
    if(name==="Query")return {Items:[{PK:{S:"BATCH#abc"},SK:{S:"META"}}]};
    if(name==="GetItem")return {Item:{PK:{S:"BATCH#abc"},SK:{S:"META"},G1PK:{S:"ZONE#area#Batch"},
      version:{N:"2"},entity:{S:"Batch"}}};
    return {};
  });
  const result=await ledger.list("ZONE#area#Batch");
  assert.equal(result.length,1);
  assert.equal(calls[0].params.IndexName,ZONE_INDEX);
  assert.equal(calls[1].params.ConsistentRead,true);
  await ledger.commit([{row,expect:1},{row:{PK:"OP#abc",SK:"META",version:1,entity:"Operation"}}]);
  const write=calls.at(-1)!;
  assert.equal(write.name,"TransactWriteItems");
  assert.equal(write.params.TransactItems.length,2);
  assert.equal(write.params.TransactItems[0].Put.ExpressionAttributeValues[":expected"].N,"1");
  assert.equal(write.params.TransactItems[1].Put.ConditionExpression,"attribute_not_exists(PK)");
});

test("CloudFormation index names and Lambda IAM query permissions match the ledger",()=>{
  const template=JSON.parse(readFileSync(new URL("../aws/production.json",import.meta.url),"utf8"));
  const indexes=template.Resources.Ledger.Properties.GlobalSecondaryIndexes;
  const names=indexes.map((index:{IndexName:string})=>index.IndexName);
  assert.deepEqual(names,["GSI1","GSI2"]);
  for (const name of names) assert.match(name,/^[\w.-]{3,255}$/);
  assert.equal(new Set(names).size,names.length);
  assert(names.includes(ZONE_INDEX));
  const iam=template.Resources.Runtime.Properties.Policies[0].PolicyDocument.Statement;
  const queryPolicy=iam.find((p:{Action:string[]})=>p.Action.includes("dynamodb:Query"));
  assert(queryPolicy.Resource.some((r:Record<string,string>)=>r["Fn::Sub"]==="${Ledger.Arn}/index/"+ZONE_INDEX));
  assert.deepEqual(indexes.map((index:{KeySchema:{AttributeName:string}[]})=>index.KeySchema.map(k=>k.AttributeName)),
    [["G1PK","G1SK"],["G2PK","G2SK"]]);
});
