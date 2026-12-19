import { createHash, randomUUID } from "node:crypto";
export type Fields = Record<string, any>;
export type Row = Fields & {
  PK: string;
  SK: string;
  entity: string;
  version: number;
};
export type Actor = { sub: string; org: string; zone: string; role: string };
export class DomainError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export function requireState(
  test: unknown,
  message: string,
  status = 409,
  code = "state_conflict"
): asserts test {
  if (!test) throw new DomainError(status, code, message);
}
export const uid = () => randomUUID();
export const hash = (value: string) =>
  createHash("sha256").update(value).digest("hex");
export const iso = (ms = Date.now()) =>
  new Date(ms).toISOString().replace(".000Z", "Z");
export const minutes = (at: string, count: number) =>
  iso(Date.parse(at) + 60_000 * count);
export const current = () => iso(Math.floor(Date.now() / 1000) * 1000);
export function view(row: Row, fields: string[]) {
  return {
    id: row.id,
    ...Object.fromEntries(
      fields
        .filter((key) => row[key] !== undefined)
        .map((key) => [key, row[key]])
    ),
  };
}

// Mirrors JSON.stringify: an object with a toJSON method (Date, for example)
// is replaced by that method's result before it is serialized.
function toPlain(value: unknown): unknown {
  if (
    value !== null &&
    typeof value === "object" &&
    typeof (value as { toJSON?: unknown }).toJSON === "function"
  ) {
    return (value as { toJSON: () => unknown }).toJSON();
  }
  return value;
}

function serializeCanonical(
  input: unknown,
  ancestors: Set<object>
): string | undefined {
  const value = toPlain(input);

  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (ancestors.has(value)) {
    throw new TypeError("Canonical JSON cannot serialize circular structures.");
  }
  ancestors.add(value);
  try {
    if (Array.isArray(value)) {
      const items = Array.from(
        value,
        (item) => serializeCanonical(item, ancestors) ?? "null"
      );
      return `[${items.join(",")}]`;
    }

    const record = value as Record<string, unknown>;
    const properties: string[] = [];
    for (const key of Object.keys(record).sort()) {
      const encoded = serializeCanonical(record[key], ancestors);
      if (encoded !== undefined) {
        properties.push(`${JSON.stringify(key)}:${encoded}`);
      }
    }
    return `{${properties.join(",")}}`;
  } finally {
    ancestors.delete(value);
  }
}

export function canonical(value: unknown): string {
  const encoded = serializeCanonical(value, new Set());
  if (encoded === undefined) {
    throw new TypeError(
      "Canonical JSON requires a serializable top-level value."
    );
  }
  return encoded;
}
