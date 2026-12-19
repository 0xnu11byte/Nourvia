export const legacyRegion = {
  name: "South Delhi",
  zone: "Asia/Kolkata",
  epoch: "2026-12-17T14:30:00Z",
  menu: "Dal, rice & vegetables",
  donor: "South Delhi · Caterer",
};
export const globalRegion = {
  name: "River District",
  zone: "UTC",
  epoch: "2026-12-17T20:00:00Z",
  menu: "Roasted vegetables & rice",
  donor: "Riverside Catering",
};
export const region =
  process.env.NEXT_PUBLIC_REGION === "legacy" ? legacyRegion : globalRegion;
const format = new Intl.DateTimeFormat("en-GB", {
  timeZone: region.zone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export const iso = (m: number) =>
  new Date(Date.parse(region.epoch) + m * 60000).toISOString();
export const time = (m: number) =>
  Number.isFinite(m) ? format.format(new Date(iso(m))) : "";
