import { DomainError } from "../models/model.ts";
import type { Fields, Row } from "../models/model.ts";

export type Change = { row: Row; expect?: number };
export interface Ledger {
  get(pk: string, sk?: string): Promise<Row | undefined>;
  list(
    partition: string,
    options?: { kind?: string; limit?: number }
  ): Promise<Row[]>;
  commit(changes: Change[]): Promise<void>;
}
const encode = (v: any): Fields => {
  if (v === null) return { NULL: true };
  if (typeof v === "string") return { S: v };
  if (typeof v === "number" && Number.isFinite(v)) return { N: String(v) };
  if (typeof v === "boolean") return { BOOL: v };
  if (Array.isArray(v)) return { L: v.map(encode) };
  if (v && typeof v === "object") return { M: wire(v) };
  throw new Error("Unsupported attribute value");
};
const wire = (row: Fields) =>
  Object.fromEntries(
    Object.entries(row)
      .filter(([, v]) => v !== undefined)
      .map(([k, v]) => [k, encode(v)])
  );
const decode = (v: Fields): any => {
  if ("S" in v) return v.S;
  if ("N" in v) return Number(v.N);
  if ("BOOL" in v) return v.BOOL;
  if ("NULL" in v) return null;
  if ("L" in v) return v.L.map(decode);
  if ("M" in v) return unwire(v.M);
  throw new Error("Unsupported DynamoDB attribute");
};
const unwire = (row: Fields) =>
  Object.fromEntries(Object.entries(row).map(([k, v]) => [k, decode(v)]));

export const ZONE_INDEX = "GSI1";

// Cancellation reasons that mean another writer got there first.
const CONFLICT_CODES: ReadonlySet<string> = new Set([
  "ConditionalCheckFailed",
  "TransactionConflict",
]);

export class DynamoLedger implements Ledger {
  readonly call: (name: string, params: Fields) => Promise<Fields>;
  readonly table: string;
  constructor(
    table: string,
    call: (name: string, params: Fields) => Promise<Fields>
  ) {
    this.table = table;
    this.call = call;
  }
  async get(PK: string, SK = "META") {
    const response = await this.call("GetItem", {
      TableName: this.table,
      Key: wire({ PK, SK }),
      ConsistentRead: true,
    });
    return response.Item ? (unwire(response.Item) as Row) : undefined;
  }
  async list(
    partition: string,
    options: { kind?: string; limit?: number } = {}
  ) {
    // A partition beginning with ZONE# is a sparse GSI lookup; hydrate base rows.
    const isZone = partition.startsWith("ZONE#");
    const condition = options.kind
      ? "#k=:pk AND begins_with(SK,:prefix)"
      : "#k=:pk";
    const response = await this.call("Query", {
      TableName: this.table,
      ...(isZone ? { IndexName: ZONE_INDEX } : { ConsistentRead: true }),
      KeyConditionExpression: condition,
      ExpressionAttributeNames: { "#k": isZone ? "G1PK" : "PK" },
      ExpressionAttributeValues: {
        ":pk": encode(partition),
        ...(options.kind ? { ":prefix": encode(options.kind) } : {}),
      },
      ScanIndexForward: false,
      Limit: options.limit ?? 100,
    });
    const items = (response.Items ?? []).map(unwire);
    if (!isZone) return items as Row[];
    const rows = await Promise.all(
      items.map((v: Fields) => this.get(v.PK, v.SK))
    );
    return rows.filter(
      (row): row is Row => row !== undefined && row.G1PK === partition
    );
  }
  async commit(changes: Change[]) {
    if (changes.length === 0) return;
    if (changes.length > 100) {
      throw new DomainError(
        400,
        "invalid_batch",
        "Cannot commit more than 100 items in a single transaction."
      );
    }
    try {
      await this.call("TransactWriteItems", {
        TransactItems: changes.map(({ row, expect }) => ({
          Put: {
            TableName: this.table,
            Item: wire(row),
            ...(expect === undefined
              ? { ConditionExpression: "attribute_not_exists(PK)" }
              : {
                  ConditionExpression: "#ver=:expected",
                  ExpressionAttributeNames: { "#ver": "version" },
                  ExpressionAttributeValues: { ":expected": encode(expect) },
                }),
          },
        })),
      });
    } catch (error: any) {
      if (
        error?.name === "TransactionCanceledException" &&
        error.CancellationReasons?.some((r: Fields) =>
          CONFLICT_CODES.has(r.Code)
        )
      ) {
        throw new DomainError(
          409,
          "state_conflict",
          "The record changed. Refresh and retry."
        );
      }
      throw error;
    }
  }
}

export async function awsLedger(table: string): Promise<Ledger> {
  const sdk = await import("@aws-sdk/client-dynamodb");
  const client = new sdk.DynamoDBClient({});
  const commands = {
    GetItem: sdk.GetItemCommand,
    Query: sdk.QueryCommand,
    TransactWriteItems: sdk.TransactWriteItemsCommand,
  };
  return new DynamoLedger(table, (name, params) =>
    client.send(new commands[name as keyof typeof commands](params as never))
  );
}
