import { readFileSync } from "node:fs";
import { DomainError } from "../models/model.ts";

export type Schema = {
  $ref?: string;
  type?: string;
  format?: string;
  pattern?: string;
  enum?: unknown[];
  minLength?: number;
  maxLength?: number;
  minimum?: number;
  maximum?: number;
  items?: Schema;
  properties?: Record<string, Schema>;
  required?: string[];
  additionalProperties?: boolean;
};
type Payload = { content: { "application/json": { schema: Schema } } };
export interface Operation {
  operationId: string;
  "x-nourvia-roles": string[];
  parameters?: {
    name: string;
    in: string;
    required?: boolean;
    schema: Schema;
  }[];
  requestBody?: Payload;
  responses: Record<string, Payload>;
}
type Contract = {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
};
export const contract: Contract = JSON.parse(
  readFileSync(new URL("../../openapi.json", import.meta.url), "utf8")
);

export function validate(value: unknown, schema: Schema, path = "value"): void {
  const fail = (message: string): never => {
    throw new DomainError(400, "validation_error", `${path} ${message}`);
  };
  if (schema.$ref) {
    const target = contract.components.schemas[schema.$ref.split("/").at(-1)!];
    if (!target) throw new Error("Unrecognized OpenAPI schema reference");
    return validate(value, target, path);
  }
  if (schema.enum && !schema.enum.includes(value))
    fail("contains an unsupported value.");
  if (schema.type === "object") {
    if (typeof value !== "object" || !value || Array.isArray(value))
      fail("must be an object.");
    const entries = value as Record<string, unknown>,
      allowed = schema.properties ?? {};
    for (const name of schema.required ?? [])
      if (!Object.hasOwn(entries, name)) fail(`requires ${name}.`);
    for (const [name, val] of Object.entries(entries)) {
      if (Object.hasOwn(allowed, name))
        validate(val, allowed[name], `${path}.${name}`);
      else if (schema.additionalProperties === false)
        fail(`contains an unknown field ${name}.`);
    }
  } else if (schema.type === "array") {
    if (!Array.isArray(value)) fail("must be an array.");
    if (schema.items)
      (value as unknown[]).forEach((item, i) =>
        validate(item, schema.items!, `${path}[${i}]`)
      );
  } else if (schema.type === "string") {
    if (typeof value !== "string") fail("must be a string.");
    const str = value as string;
    if (
      str.length < (schema.minLength ?? 0) ||
      str.length > (schema.maxLength ?? Infinity)
    )
      fail("has an invalid length.");
    if (schema.pattern && !new RegExp(schema.pattern).test(str))
      fail("has an invalid format.");
    if (schema.format === "date" || schema.format === "date-time") {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(str) && schema.format === "date";
      const timestamp = Date.parse(date ? str + "T00:00:00Z" : str);
      if (
        !Number.isFinite(timestamp) ||
        (schema.format === "date" && !date) ||
        !new Date(timestamp)
          .toISOString()
          .startsWith(date ? str : str.slice(0, 19))
      )
        fail("must be a valid calendar date.");
    }
    if (schema.format === "uri") {
      try {
        new URL(str);
      } catch {
        fail("must be a URI.");
      }
    }
  } else if (schema.type === "integer" || schema.type === "number") {
    if (
      typeof value !== "number" ||
      !Number.isFinite(value) ||
      (schema.type === "integer" && !Number.isSafeInteger(value))
    )
      fail(`must be a valid ${schema.type}.`);
    if (
      (value as number) < (schema.minimum ?? -Infinity) ||
      (value as number) > (schema.maximum ?? Infinity)
    )
      fail("is out of range.");
  } else if (schema.type === "boolean" && typeof value !== "boolean")
    fail("must be true or false.");
}
