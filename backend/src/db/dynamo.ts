import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { DomainError, hash, key, seed } from "../models/model.ts";
import type { Action, Fields, Repository, Row, State } from "../models/model.ts";

export const manifestKey=["DEMO_STORE#NOURVIA","MANIFEST"] as const;
const maps=["operations","uploads","declined","eventAudience"] as const;
type ItemKey=readonly [string,string];
type Wire=Record<string,Fields>;
type AwsOperation="GetItem"|"BatchGetItem"|"TransactWriteItems";
export interface DynamoTransport { call(name: AwsOperation,input: Fields): Promise<Fields> }
class RetryTransaction extends Error {}
const unavailable=(message:string)=>new DomainError(503,"storage_unavailable",message);

function encode(value: unknown): Fields {
  if (value===null) return {NULL:true};
  if (typeof value==="boolean") return {BOOL:value};
  if (typeof value==="number" && Number.isFinite(value)) return {N:String(value)};
  if (typeof value==="string") return {S:value};
  if (Array.isArray(value)) return {L:value.map(encode)};
  if (value && typeof value==="object") return {M:toWire(value as Fields)};
  throw new TypeError("Unsupported value for DynamoDB");
}
function decode(value: Fields): any {
  if ("S" in value) return value.S;
  if ("N" in value) return Number(value.N);
  if ("BOOL" in value) return value.BOOL;
  if ("NULL" in value) return null;
  if ("L" in value) return value.L.map(decode);
  if ("M" in value) return fromWire(value.M);
  throw new TypeError("Unsupported DynamoDB attribute value");
}
function toWire(row: Fields): Wire {
  return Object.fromEntries(Object.entries(row).filter(([,v])=>v!==undefined).map(([k,v])=>[k,encode(v)]));
}
function fromWire(row: Wire): Fields {
  return Object.fromEntries(Object.entries(row).map(([k,v])=>[k,decode(v)]));
}
const wireKey=([PK,SK]:ItemKey)=>toWire({PK,SK});
const rowKey=(row:Fields):ItemKey=>[row.PK,row.SK];
const identity=([pk,sk]:ItemKey)=>key(pk,sk);
const managed=new Set(["Batch","Request","Shift","Trip","Allocation","Receipt","Recovery","Event","Membership"]);

function indexed(row: Row,state: State): Row {
  if (!managed.has(row.entity)) return row;
  const out={...row};
  for (const field of ["G1PK","G1SK","G2PK","G2SK"]) delete out[field];
  const set=(name:string,pk:string,sk:string)=>{out[name+"PK"]=pk;out[name+"SK"]=sk;};
  const zone=row.zone??"SD", timestamp=row.createdAt;
  switch(row.entity) {
    case "Batch":
      set("G1",`${zone}#${row.state}`,`${row.state==="APPROVED"?row.cutoffAt:timestamp}#${row.batchId}`);
      set("G2",`ORG#${row.org}`,`BATCH#${timestamp}#${row.batchId}`);
      break;
    case "Request":
      set("G1",`${zone}#REQUEST`,`${row.closeAt}#${row.requestId}`);
      set("G2",`ORG#${row.org}`,`REQ#${row.requestId}`);
      break;
    case "Shift":
      if(row.available && !row.activeTripId) set("G1",`${zone}#DRIVER`,`${row.lastSeen}#${row.sub}`);
      break;
    case "Trip":
      set("G1",`${zone}#TRIP#${row.state}`,`${timestamp}#${row.tripId}`);
      if(row.driverSub) set("G2",`DRIVER#${row.driverSub}`,`TRIP#${timestamp}#${row.tripId}`);
      break;
    case "Allocation":
      set("G2",`REQ#${row.req}`,`ALLOC#${row.batchId}#${row.allocationId}`);
      break;
    case "Receipt": {
      const batch=state.records[key(row.PK,"META")];
      set("G1",`${batch.zone}#RECEIPT#${row.confirmedAt.slice(0,10)}`,`${row.confirmedAt}#${row.receiptId}`);
      set("G2",`ORG#${row.shelterOrg}`,`RECEIPT#${row.confirmedAt}#${row.receiptId}`);
      break;
    }
    case "Recovery":
      set("G1",`${zone}#RECOVERY#${row.state}`,`${timestamp}#${row.recoveryId}`);
      set("G2",`ORG#${row.facility}`,`RECOVERY#${timestamp}#${row.recoveryId}`);
      break;
    case "Event":
      set("G1",`${zone}#EVENT`,`${timestamp}#${row.eventId}`);
      break;
    case "Membership":
      set("G2",`ORG#${row.orgId}`,`MEMBER#${row.sub}`);
      break;
  }
  return out;
}
function flatten(state: State): Map<string, Fields> {
  const rows=new Map<string,Fields>();
  for (const item of Object.values(state.records)) {
    const row=indexed(item,state);
    rows.set(identity(rowKey(row)),row);
  }
  for (const collection of maps) for (const [name,value] of Object.entries(state[collection])) {
    const PK=`DEMO_META#${collection}`, SK=`ENTRY#${hash(name)}`;
    rows.set(key(PK,SK),{PK,SK,demoCollection:collection,demoKey:name,demoValue:value});
  }
  return rows;
}
function inflate(rows: Iterable<Fields>): State {
  const state: State={records:{},operations:{},uploads:{},declined:{},eventAudience:{}};
  for (const row of rows) {
    const collection=maps.find(name=>name===row.demoCollection);
    if (collection) Object.defineProperty(state[collection],row.demoKey,{
      value:row.demoValue,writable:true,enumerable:true,configurable:true,
    });
    else state.records[identity(rowKey(row))]=row as Row;
  }
  return state;
}
function sortedJSON(value: unknown): string {
  if (Array.isArray(value)) return "["+value.map(sortedJSON).join(",")+"]";
  if (value && typeof value==="object") return "{"+Object.entries(value)
    .filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b))
    .map(([k,v])=>JSON.stringify(k)+":"+sortedJSON(v)).join(",")+"}";
  return JSON.stringify(value);
}
function awsError(error: unknown): {name?:string; CancellationReasons?:{Code:string}[]} {
  return typeof error==="object" && error!==null ? error as ReturnType<typeof awsError> : {};
}

export class DynamoRepository implements Repository {
  readonly transport: DynamoTransport;
  readonly table: string;
  constructor(transport:DynamoTransport,table:string) {this.transport=transport;this.table=table;}

  async manifest() {
    const response=await this.transport.call("GetItem",{TableName:this.table,Key:wireKey(manifestKey),ConsistentRead:true});
    return response.Item ? fromWire(response.Item) : undefined;
  }
  async snapshot() {
    let manifest=await this.manifest();
    if (!manifest) {
      await this.save(undefined,new Map(),flatten(seed()));
      manifest=await this.manifest();
      if (!manifest) throw new RetryTransaction();
    }
    const keys=manifest.keys as ItemKey[];
    const rows=new Map<string,Fields>();
    for (let offset=0;offset<keys.length;offset+=100) {
      let pending: Fields={[this.table]:{Keys:keys.slice(offset,offset+100).map(wireKey),ConsistentRead:true}};
      for (let attempt=0;Object.keys(pending).length;attempt++) {
        if(attempt===6) throw unavailable("DynamoDB could not read the full demo snapshot.");
        const response=await this.transport.call("BatchGetItem",{RequestItems:pending});
        for (const wire of response.Responses?.[this.table]??[]) {
          const row=fromWire(wire);
          rows.set(identity(rowKey(row)),row);
        }
        pending=response.UnprocessedKeys??{};
        if(Object.keys(pending).length) await sleep(10*2**attempt);
      }
    }
    if ((await this.manifest())?.revision!==manifest.revision) throw new RetryTransaction();
    if (rows.size!==keys.length || keys.some(pair=>!rows.has(identity(pair)))) {
      throw unavailable("Demo catalog and records differ. Use an isolated demo table.");
    }
    return {manifest,rows};
  }
  async save(manifest: Fields|undefined,previous: Map<string,Fields>,current: Map<string,Fields>) {
    if(current.size>98) throw unavailable("The demo ledger is full. Reset it before adding records.");
    const [PK,SK]=manifestKey;
    const next={PK,SK,revision:randomUUID(),keys:[...current.values()].map(rowKey)};
    const guard=manifest ? {
      ConditionExpression:"#rev = :expected",ExpressionAttributeNames:{"#rev":"revision"},
      ExpressionAttributeValues:{":expected":encode(manifest.revision)},
    } : {ConditionExpression:"attribute_not_exists(PK)"};
    const writes: Fields[]=[{Put:{TableName:this.table,Item:toWire(next),...guard}}];
    for(const [name,row] of current) {
      if (sortedJSON(row)!==sortedJSON(previous.get(name))) writes.push({Put:{
        TableName:this.table,Item:toWire(row),...(!previous.has(name)?{ConditionExpression:"attribute_not_exists(PK)"}:{}),
      }});
    }
    for (const [name,row] of previous) if(!current.has(name)) writes.push({
      Delete:{TableName:this.table,Key:wireKey(rowKey(row))},
    });
    if (writes.length===1 && manifest) return;
    if(writes.length>100 || Buffer.byteLength(JSON.stringify(writes))>3_400_000) {
      throw unavailable("Demo mutation exceeds the supported atomic transaction size.");
    }
    try {
      await this.transport.call("TransactWriteItems",{TransactItems:writes,ClientRequestToken:randomUUID()});
    } catch (error) {
      const {name,CancellationReasons}=awsError(error);
      const codes=CancellationReasons?.map(r=>r.Code)??[];
      if(name==="TransactionCanceledException" && codes.includes("ConditionalCheckFailed")) {
        const actual=await this.manifest();
        if(actual?.revision===manifest?.revision) {
          throw unavailable(manifest ? "An item collides with data outside the demo ledger." :
                                       "Use a fresh demo table. Seed records already exist.");
        }
        throw new RetryTransaction();
      }
      if(name==="TransactionConflictException" || name==="TransactionInProgressException" ||
         (name==="TransactionCanceledException" && (!codes.length || codes.includes("TransactionConflict")))) {
        throw new RetryTransaction();
      }
      if(codes.some(code=>["ProvisionedThroughputExceeded","ThrottlingError"].includes(code))) {
        throw unavailable("DynamoDB throttled the demo write. Retry shortly.");
      }
      throw error;
    }
  }
  async run<T>(write: boolean,action: Action<T>): Promise<T> {
    for (let attempt=0;attempt<4;attempt++) {
      try {
        const {manifest,rows}=await this.snapshot();
        const state=inflate(structuredClone(rows).values());
        const result=action(state);
        if (write) await this.save(manifest,rows,flatten(state));
        return result;
      } catch (error) {
        if (error instanceof RetryTransaction) {
          await sleep(10*2**attempt+Math.random()*15);
          continue;
        }
        const name=awsError(error).name;
        if (["ThrottlingException","ProvisionedThroughputExceededException","RequestLimitExceeded"].includes(name??"")) {
          throw unavailable("DynamoDB temporarily throttled the request.");
        }
        if (["ResourceNotFoundException","AccessDeniedException","UnrecognizedClientException","CredentialsProviderError",
             "ValidationException","ExpiredTokenException","TimeoutError"].includes(name??"")) {
          throw unavailable("Check the DynamoDB table, credentials, permissions and connection.");
        }
        throw error;
      }
    }
    throw new DomainError(409,"state_conflict","The database changed during this operation. Reload and retry.");
  }
}

export async function dynamoFromEnvironment() {
  const table=process.env.NOURVIA_DYNAMODB_TABLE;
  if (!table) throw new Error("Set NOURVIA_DYNAMODB_TABLE to an isolated demo table.");
  // SQLite can run without installing the optional AWS SDK.
  const moduleName="@aws-sdk/client-dynamodb";
  let sdk;
  try {sdk=await import(moduleName);}
  catch (error) {throw new Error("Install the optional AWS SDK with npm install before enabling DynamoDB.",{cause:error});}
  const client=new sdk.DynamoDBClient({
    region:process.env.AWS_REGION??process.env.AWS_DEFAULT_REGION??"us-east-1",
    endpoint:process.env.NOURVIA_DYNAMODB_ENDPOINT,maxAttempts:3,
  });
  const commands={GetItem:sdk.GetItemCommand,BatchGetItem:sdk.BatchGetItemCommand,
                  TransactWriteItems:sdk.TransactWriteItemsCommand};
  return new DynamoRepository({call:(name,input)=>client.send(new commands[name](input))},table);
}
