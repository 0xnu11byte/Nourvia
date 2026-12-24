import FleetReplay from "./FleetReplay";
import "maplibre-gl/dist/maplibre-gl.css";
import maplibre, { type Map as GLMap } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { useDemo, Badge } from "./shared";
import { active, open } from "@/lib/api";
import { orgs, time } from "@/lib/fixtures";
import { region } from "@/lib/region";
import { createRoot } from "react-dom/client";
import { ChefHat, Package, Truck, Recycle } from "lucide-react";
type XY = [number, number];
const geo = ([x, y]: XY): XY => [(x - 600) / 10000, (450 - y) / 10000];
const pins: XY[] = [
  [365, 445],
  [820, 342],
  [900, 645],
  [271, 566],
  [300, 260],
  [980, 458],
  [455, 610],
  [710, 238],
];
const names = [...orgs.map((o) => o.name), "Volunteer 1", "Volunteer 2"];
function fit(map: GLMap, points: XY[]) {
  const bounds = new maplibre.LngLatBounds();
  points.forEach((p) => bounds.extend(geo(p)));
  map.fitBounds(bounds, { padding: 48, duration: 0, maxZoom: 15 });
}
import Shanghai from "./Shanghai";
export default function MapView(props: { zone?: string; driver?: string }) {
  const [city, setCity] = useState(false);
  const available =
    !props.driver && (!props.zone || props.zone === region.name);
  const activeCity = available && city;
  return (
    <>
      {available && (
        <div className="nvSwitch" role="group" aria-label="Demo map">
          <button
            type="button"
            aria-pressed={!activeCity}
            onClick={() => setCity(false)}
          >
            {region.name}
          </button>
          <button
            type="button"
            aria-pressed={activeCity}
            onClick={() => setCity(true)}
          >
            Shanghai · City demo
          </button>
        </div>
      )}
      {activeCity ? <Shanghai /> : <District {...props} />}
    </>
  );
}
function District({
  zone = region.name,
  driver,
}: {
  zone?: string;
  driver?: string;
}) {
  const { s } = useDemo(),
    [selected, pick] = useState(3),
    [list, show] = useState(false),
    [failed, fail] = useState(false),
    [ready, set] = useState(false);
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<GLMap | null>(null);
  const plan = driver ? undefined : s.plan,
    trip = active(s).filter((a) => !driver || a.driverSub === driver),
    last = s.alloc.at(-1);
  const delivered =
    !plan &&
    !trip.length &&
    last?.state === "Delivered" &&
    (!driver || last.driverSub === driver);
  const stops = plan
    ? plan.stops.filter((x) => x.qty).map((x) => x.id)
    : (delivered ? s.alloc.filter((a) => a.tripId === last?.tripId) : trip).map(
        (x) => x.req,
      );
  const status = plan
    ? "Proposed"
    : trip[0]?.state ||
      (delivered
        ? "Delivered"
        : !driver && last?.state === "Released"
          ? "Released"
          : "No active route");
  const source = s.batches.find(
    (x) => x.id === (plan?.batch || trip[0]?.batch || last?.batch),
  )?.serviceRef
    ? 4
    : 3;
  const ids = stops.map((id) =>
    orgs.findIndex((o) => o.id === s.requests.find((r) => r.id === id)?.org),
  );
  const visible = names
    .map((_, i) => i)
    .filter((i) =>
      driver
        ? i === 5 + Number(driver[1]) ||
          ([...ids, source].includes(i) && !!ids.length)
        : zone === region.name ||
          (zone === "West" ? pins[i][0] < 600 : pins[i][0] >= 600),
    );
  const points = ids.length ? [pins[source], ...ids.map((i) => pins[i])] : [];
  const path = JSON.stringify(
    points.flatMap((p, i) =>
      i === 0
        ? [p]
        : i === 1 && ids[0] !== 0
          ? [
              [383, 585],
              [600, 580],
              [729, 578],
              ...(ids[0] === 1 ? [[807, 453]] : []),
              p,
            ]
          : [p],
    ),
  );
  const hold = s.batches.some((b) => b.state === "HOLD"),
    shown = visible.join(","),
    marks = ids.join(",");
  useEffect(() => {
    if (!ref.current) return;
    try {
      const m = new maplibre.Map({
        container: ref.current,
        attributionControl: false,
        center: [0, 0],
        zoom: 12,
        scrollZoom: false,
        minZoom: 9,
        maxZoom: 17,
        style: {
          version: 8,
          sources: {
            city: {
              type: "image",
              url: "/city.webp",
              coordinates: [
                [0, 0],
                [1200, 0],
                [1200, 900],
                [0, 900],
              ].map((p) => geo(p as XY)) as [XY, XY, XY, XY],
            },
          },
          layers: [
            {
              id: "bg",
              type: "background",
              paint: { "background-color": "#e4e8ef" },
            },
            { id: "city", type: "raster", source: "city" },
          ],
        },
      });
      map.current = m;
      m.addControl(new maplibre.NavigationControl({ showCompass: false }));
      const resize = () => {
        m.resize();
        fit(m, pins);
      };
      const obs = new ResizeObserver(resize);
      obs.observe(ref.current);
      m.on("load", () => {
        resize();
        set(true);
      });
      m.on("error", () => fail(true));
      return () => {
        obs.disconnect();
        m.remove();
        map.current = null;
      };
    } catch {
      queueMicrotask(() => fail(true));
    }
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const clean = shown
      .split(",")
      .map(Number)
      .map((i) => {
        const el = document.createElement("button");
        el.type = "button";
        el.title = names[i];
        el.setAttribute("aria-label", names[i]);
        el.className =
          "pin pin" +
          i +
          (marks.split(",").includes(String(i)) ? " routed" : "") +
          (hold && i === 3 ? " held" : "");
        const root = createRoot(el),
          Icon =
            i === 3 ? Package : i === 4 ? ChefHat : i === 5 ? Recycle : Truck;
        root.render(
          i < 3 ? (
            ["A", "B", "C"][i]
          ) : (
            <>
              <Icon size={17} />
              {i > 5 ? i - 5 : ""}
            </>
          ),
        );
        el.onclick = () => {
          pick(i);
          m.easeTo({
            center: geo(pins[i]),
            zoom: Math.max(13, m.getZoom()),
            duration: matchMedia("(prefers-reduced-motion: reduce)").matches
              ? 0
              : 350,
          });
        };
        const marker = new maplibre.Marker({ element: el })
          .setLngLat(geo(pins[i]))
          .addTo(m);
        return () => {
          marker.remove();
          queueMicrotask(() => root.unmount());
        };
      });
    return () => clean.forEach((fn) => fn());
  }, [ready, shown, marks, hold]);
  useEffect(() => {
    const m = map.current;
    if (!m || !ready) return;
    const pts: XY[] = JSON.parse(path);
    if (pts.length < 2) return;
    const color =
      status === "Replanning" || status === "Custody hold"
        ? "#b65720"
        : status === "Proposed"
          ? "#176b82"
          : "#087850";
    m.addSource("trip", {
      type: "geojson",
      lineMetrics: true,
      data: {
        type: "Feature",
        geometry: { type: "LineString", coordinates: pts.map(geo) },
        properties: {},
      },
    });
    m.addLayer({
      id: "trip",
      source: "trip",
      type: "line",
      layout: { "line-join": "round" },
      paint: {
        "line-width": 6,
        "line-color": color,
        ...(status === "Proposed" || status === "Replanning"
          ? { "line-dasharray": [2, 1] }
          : {}),
      },
    });
    let id = 0,
      start = 0;
    function animate(now: number) {
      start ||= now;
      const t = Math.min(1, (now - start) / 620);
      m!.setPaintProperty("trip", "line-gradient", [
        "step",
        ["line-progress"],
        color,
        t,
        "rgba(0,0,0,0)",
      ]);
      if (t < 1) id = requestAnimationFrame(animate);
    }
    if (
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      status !== "Proposed" &&
      status !== "Replanning"
    )
      id = requestAnimationFrame(animate);
    return () => {
      cancelAnimationFrame(id);
      if (map.current !== m) return;
      if (m.getLayer("trip")) m.removeLayer("trip");
      if (m.getSource("trip")) m.removeSource("trip");
    };
  }, [ready, path, status]);
  const idx = visible.includes(selected) ? selected : visible[0];
  const detail = (i: number) =>
    i < 3
      ? s.requests
          .filter((r) => r.org === orgs[i].id)
          .map((r) => open(r) + " open")
          .join(", ") +
        trip
          .filter(
            (a) => s.requests.find((r) => r.id === a.req)?.org === orgs[i].id,
          )
          .map((a) => " · " + a.qty + " at " + time(a.eta))
          .join("")
      : i === 3
        ? hold
          ? "Review pending"
          : "Caterer"
        : i === 4
          ? "Kitchen"
          : i === 5
            ? s.recovery.state
            : s.drivers[i - 6].available
              ? "Available"
              : "Unavailable";
  return (
    <article className="mapBox">
      <div className="row">
        <Badge>{status}</Badge>
        <div className="actions">
          <button
            type="button"
            disabled={failed || list}
            onClick={() => {
              if (map.current) fit(map.current, points.length ? points : pins);
            }}
          >
            {points.length ? "Fit trip" : "Fit area"}
          </button>
          <button type="button" aria-pressed={list} onClick={() => show(!list)}>
            {list ? "Show map" : "Show list"}
          </button>
        </div>
      </div>
      <div className="map" ref={ref} hidden={list || failed} />
      {ready && !list && !failed && !driver && (
        <FleetReplay
          key={JSON.stringify([path, zone, status])}
          mapRef={map}
          zone={zone}
          route={delivered ? path : "[]"}
          geo={geo}
        />
      )}
      {failed && <p>Map unavailable · Showing stops</p>}
      {list || failed ? (
        visible.map((i) => (
          <p key={i}>
            {names[i]} · {detail(i)}
          </p>
        ))
      ) : (
        <h3>
          {names[idx]} · {detail(idx)}
        </h3>
      )}
      <p>{region.name} · Fictional map and route, no GPS</p>
    </article>
  );
}
