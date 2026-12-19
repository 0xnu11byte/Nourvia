// No floating point multiplication. One gram is the smallest display increment.
export function toGrams(input: string | number) {
  const match = /^(\d+)(?:\.(\d{1,3}))?$/.exec(String(input).trim());
  if (!match) throw Error("Enter kilograms with up to three decimal places.");
  const n = Number(match[1] + (match[2] ?? "").padEnd(3, "0"));
  if (!Number.isSafeInteger(n)) throw Error("Weight is out of range.");
  return n;
}
export function kg(grams: number) {
  if (!Number.isSafeInteger(grams) || grams < 0)
    throw Error("Invalid gram count.");
  return grams / 1000;
}
export const historyMessage =
  "At least three comparable services with recorded actuals are required to generate a forecast.";
export const photoLimit = 5_000_000;
export function validatePhoto(f: Pick<File, "type" | "size">) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(f.type) ||
    f.size <= 0 ||
    f.size > photoLimit
  )
    throw Error("Choose a non-empty JPEG, PNG or WebP up to 5 MB.");
}
