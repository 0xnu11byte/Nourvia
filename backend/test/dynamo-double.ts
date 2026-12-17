import type { DynamoTransport } from "../src/dynamo.ts";
import type { Fields } from "../src/model.ts";

const itemKey=(row:Fields)=>`${row.PK.S}|${row.SK.S}`;

export class DynamoDouble implements DynamoTransport {
  readonly rows=new Map<string,Fields>();
  readonly writes: number[]=[];
  deferRead=false;

  async call(name: Parameters<DynamoTransport["call"]>[0],input:Fields): Promise<Fields> {
    if (name==="GetItem") {
      if (!input.ConsistentRead) throw new Error("Expected a consistent read");
      return {Item:structuredClone(this.rows.get(itemKey(input.Key)))};
    }
    if (name==="BatchGetItem") {
      const table=Object.keys(input.RequestItems)[0];
      const request=input.RequestItems[table];
      if (this.deferRead) {
        this.deferRead=false;
        return {UnprocessedKeys:input.RequestItems};
      }
      if (!request.ConsistentRead || request.Keys.length>100) throw new Error("Invalid batch read");
      return {Responses:{[table]:request.Keys.map((item:Fields)=>this.rows.get(itemKey(item))).filter(Boolean)}};
    }
    const changes=input.TransactItems as Fields[];
    const keys=new Set();
    for (const tx of changes) {
      const action=tx.Put??tx.Delete;
      const key=itemKey(action.Item??action.Key);
      if (keys.has(key)) throw new Error("Two writes target the same row");
      keys.add(key);
      const existing=this.rows.get(key);
      if ((action.ConditionExpression==="attribute_not_exists(PK)" && existing) ||
          (action.ConditionExpression==="#rev = :expected" &&
          existing?.revision.S!==action.ExpressionAttributeValues[":expected"].S)) {
        throw Object.assign(new Error("Conditional write failed"),{
          name:"TransactionCanceledException",CancellationReasons:[{Code:"ConditionalCheckFailed"}],
        });
      }
    }
    for (const tx of changes) {
      if (tx.Put) this.rows.set(itemKey(tx.Put.Item),structuredClone(tx.Put.Item));
      else this.rows.delete(itemKey(tx.Delete.Key));
    }
    this.writes.push(changes.length);
    return {};
  }
}
