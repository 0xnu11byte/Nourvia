import type { z } from "zod";
import type { Role } from "./types";
import { routes } from "./generated";
import { historyMessage } from "./units";
export * from "./generated";
export type Operation = keyof typeof routes;
export type Input<K extends Operation> = z.input<(typeof routes)[K]["input"]>;
export type Result<K extends Operation> = z.output<
  (typeof routes)[K]["output"]
>;
export type Path = {
  id?: string;
  action?:
    | "accept"
    | "decline"
    | "cancel"
    | "delay"
    | "pickup"
    | "collect"
    | "process";
};
export function checkHistory(
  rows: Result<"services">["items"],
  data: Input<"forecast">,
) {
  const today = new Date().toISOString().slice(0, 10);
  if (
    new Set(
      rows
        .filter(
          (s) =>
            s.input.serviceDate < data.serviceDate &&
            s.input.serviceDate < today &&
            s.input.slot === data.slot &&
            s.actuals,
        )
        .map((s) => s.id),
    ).size < 3
  )
    throw Error(historyMessage);
}
export function allowedTrip(t: Result<"trip">, role: Role): Path["action"][] {
  const volunteer = role === "volunteer";
  if (!volunteer && role !== "admin") return [];
  if (t.state === "IN_TRANSIT") return ["delay"];
  if (t.claimUntil && Date.parse(t.claimUntil) <= Date.now()) return [];
  if (t.state === "OFFERED")
    return volunteer ? ["accept", "decline"] : ["cancel"];
  if (t.state === "CLAIMED")
    return volunteer ? ["pickup", "cancel"] : ["cancel"];
  return [];
}
export function eligible(e: Result<"evidence">, verified: boolean) {
  if (
    !verified ||
    !e.locationRef?.trim() ||
    !e.storage?.storage.trim() ||
    !e.storage.packaging.trim() ||
    !e.cookedAt
  )
    throw Error(
      "Verify the organization, preparation time, handling and pickup details before approval.",
    );
}
export function checkWeight(
  action: Path["action"],
  grams: number | undefined,
  collected?: number | null,
) {
  if (action === "collect" || action === "process") {
    if (!Number.isSafeInteger(grams) || !grams || grams < 1)
      throw Error("Enter the measured weight in kilograms.");
    if (action === "process" && (!collected || grams > collected))
      throw Error("Processed weight cannot exceed collected weight.");
  }
}
