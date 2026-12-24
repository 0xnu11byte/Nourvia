import { useEffect, useRef, useState } from "react";
import maplibre, { type Map as GLMap } from "maplibre-gl";
import FleetReplay from "./FleetReplay";
import data from "./shanghai.json";

type XY = [number, number];
const rides = data as (Omit<(typeof data)[number], "points"> & {
  points: XY[];
})[];
const geo = ([x, y]: XY): XY => [121.444 + x / 95000, 31.246 - y / 111500];
const corners: XY[] = [
  [0, 0],
  [5000, 0],
  [5000, 3200],
  [0, 3200],
];
const extent = (points: XY[]) =>
  points.reduce((b, p) => b.extend(geo(p)), new maplibre.LngLatBounds());
const bounds = extent(rides.flatMap((r) => r.points));
const fit = (m: GLMap, b = bounds) =>
  m.fitBounds(b, { padding: 44, maxZoom: 16, duration: 0 });

export default function Shanghai() {
  const ref = useRef<HTMLDivElement>(null);
  const map = useRef<GLMap | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, fail] = useState(false);
  const [index, select] = useState(0);
  const ride = rides[index];
  useEffect(() => {
    if (!ref.current) return;
    let m: GLMap;
    try {
      m = new maplibre.Map({
        container: ref.current,
        attributionControl: false,
        scrollZoom: false,
        dragRotate: false,
        touchPitch: false,
        maxZoom: 16.6,
        center: [121.472, 31.231],
        zoom: 14,
        maxBounds: extent(corners),
        style: {
          version: 8,
          sources: {
            city: {
              type: "image",
              url: "/shanghai.webp",
              coordinates: corners.map(geo) as [XY, XY, XY, XY],
            },
            roads: {
              type: "geojson",
              data: {
                type: "FeatureCollection",
                features: rides.map((r, i) => ({
                  type: "Feature",
                  properties: { i, color: r.color },
                  geometry: {
                    type: "LineString",
                    coordinates: r.points.map(geo),
                  },
                })),
              },
            },
          },
          layers: [
            { id: "base", source: "city", type: "raster" },
            {
              id: "outline",
              source: "roads",
              type: "line",
              paint: { "line-width": 9, "line-color": "white" },
            },
            {
              id: "routes",
              source: "roads",
              type: "line",
              paint: {
                "line-width": 4,
                "line-color": ["get", "color"],
                "line-opacity": 0.64,
              },
            },
            {
              id: "focus",
              source: "roads",
              type: "line",
              layout: { "line-join": "round", "line-cap": "round" },
              paint: { "line-width": 6, "line-color": ["get", "color"] },
            },
          ],
        },
      });
    } catch {
      queueMicrotask(() => fail(true));
      return;
    }
    map.current = m;
    m.addControl(new maplibre.NavigationControl({ showCompass: false }));
    m.on("error", () => fail(true));
    m.on("load", () => {
      fit(m);
      setReady(true);
    });
    m.on("click", "routes", (e) => {
      const id = e.features?.[0]?.properties.i;
      if (typeof id === "number") select(id);
    });
    const observer = new ResizeObserver(() => {
      m.resize();
      fit(m);
    });
    observer.observe(ref.current);
    return () => {
      observer.disconnect();
      m.remove();
      map.current = null;
    };
  }, []);
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    m.setFilter("focus", ["==", ["get", "i"], index]);
    const pins = [ride.points[0], ride.points[ride.points.length - 1]].map(
      (p, i) => {
        const el = document.createElement("span");
        el.className = "nvStop";
        el.style.background = ride.color;
        el.textContent = i ? "B" : "A";
        el.title = i ? ride.name : ride.start;
        const tag = document.createElement("span");
        tag.textContent = el.title
          .replace("Natural History Museum", "History Museum")
          .replace("Yuyuan Garden Station", "Yuyuan Station");
        tag.className = "nvPlace";
        el.appendChild(tag);
        return new maplibre.Marker({ element: el }).setLngLat(geo(p)).addTo(m);
      },
    );
    const place = () => {
      const { clientWidth: w, clientHeight: h } = m.getContainer();
      pins.forEach((pin, i) => {
        const { x, y } = m.project(pin.getLngLat());
        const tag = pin.getElement().firstElementChild as HTMLElement;
        const pad = tag.offsetWidth / 2 + 5;
        tag.style.left =
          12 + Math.max(pad - x, Math.min(0, w - pad - x)) + "px";
        tag.style.top =
          y < 50 || (i === 1 && index !== 0 && y < h - 70) ? "30px" : "-30px";
      });
    };
    place();
    m.on("move", place);
    return () => {
      m.off("move", place);
      pins.forEach((pin) => pin.remove());
    };
  }, [ready, index, ride]);
  return (
    <article className="mapBox">
      <div className="row">
        <strong>Shanghai · China</strong>
        <div className="actions">
          <button type="button" onClick={() => map.current && fit(map.current)}>
            All routes
          </button>
          <button
            type="button"
            onClick={() => map.current && fit(map.current, extent(ride.points))}
          >
            Fit route
          </button>
        </div>
      </div>
      <div className="nvCity">
        <div className="map" ref={ref} hidden={failed} />
        <a
          href="https://www.openstreetmap.org/copyright"
          target="_blank"
          rel="noreferrer"
        >
          © OpenStreetMap contributors
        </a>
      </div>
      {failed ? (
        <p>City map unavailable. Switch to River District to continue.</p>
      ) : (
        ready && (
          <FleetReplay
            mapRef={map}
            zone=""
            route="[]"
            geo={geo}
            city={rides}
            selectedRide={index}
            onSelect={select}
          />
        )
      )}
      <div className="nvJourney">
        <b style={{ color: ride.color }}>A</b> {ride.start} →{" "}
        <b style={{ color: ride.color }}>B</b> {ride.name}{" "}
        <strong>{ride.km} km</strong>
      </div>
      <p>
        Simulated trips near landmarks · No GPS or partner locations · Routes
        via OSRM
      </p>
      <details className="nvContext">
        <summary>Why Shanghai?</summary>
        <p>
          UNEP estimates that households across China wasted 108.7 million
          tonnes of food in 2022. Shanghai illustrates how local deliveries
          could work. The national estimate covers households, including
          inedible parts, and does not measure recoverable meals in this city.
        </p>
        <a
          href="https://brasil.un.org/sites/default/files/2024-03/food_waste_index_report_2024_0.pdf#page=184"
          target="_blank"
          rel="noreferrer"
        >
          UNEP · Food Waste Index Report 2024 ↗
        </a>
      </details>
    </article>
  );
}
