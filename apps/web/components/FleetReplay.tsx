import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Map as GLMap } from "maplibre-gl";
import { Pause, Play, Crosshair } from "lucide-react";
import "./fleet.css";

type Point = [number, number];
type Ride = {
  name: string;
  color: string;
  points: Point[];
  seconds: number;
  offset: number;
};

// Fictional street loops on city.webp, independent of driver availability.
const west: Ride = {
  name: "West Park",
  color: "#147ba9",
  seconds: 31,
  offset: 0.12,
  points: [
    [270, 280],
    [322, 340],
    [279, 629],
    [409, 647],
    [540, 671],
    [409, 647],
    [279, 629],
    [322, 340],
    [270, 280],
  ],
};
const east: Ride = {
  name: "East Bank",
  color: "#008166",
  seconds: 34,
  offset: 0.57,
  points: [
    [1080, 219],
    [1098, 363],
    [1093, 575],
    [1057, 670],
    [1093, 575],
    [1098, 363],
    [1080, 219],
    [845, 261],
    [828, 337],
    [819, 408],
    [1089, 384],
    [1098, 363],
    [1080, 219],
  ],
};

function track(ride: Ride) {
  const lengths = ride.points
    .slice(1)
    .map(([x, y], i) =>
      Math.hypot(x - ride.points[i][0], y - ride.points[i][1]),
    );
  const total = lengths.reduce((sum, l) => sum + l, 0);
  return (time: number) => {
    let d = ((time / ride.seconds + ride.offset) % 1) * total;
    for (let i = 0; i < lengths.length; i++) {
      const l = lengths[i];
      if (d <= l && l > 0) {
        const [x, y] = ride.points[i],
          [u, v] = ride.points[i + 1];
        return {
          point: [x + ((u - x) * d) / l, y + ((v - y) * d) / l] as Point,
          bearing: (Math.atan2(v - y, u - x) * 180) / Math.PI,
          progress: ((time / ride.seconds + ride.offset) % 1) * 100,
        };
      }
      d -= l;
    }
    return { point: ride.points[0], bearing: 0, progress: 0 };
  };
}

export default function FleetReplay({
  mapRef,
  zone,
  city,
  selectedRide,
  onSelect,
  route,
  geo,
}: {
  mapRef: RefObject<GLMap | null>;
  zone: string;
  city?: Ride[];
  selectedRide?: number;
  onSelect?: (id: number) => void;
  route: string;
  geo: (p: Point) => Point;
}) {
  const [map, setMap] = useState<GLMap | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [local, setLocal] = useState(0);
  const selected = selectedRide ?? local;
  const select = onSelect ?? setLocal;
  const [following, follow] = useState(false);
  const elapsed = useRef(0);
  const layer = useRef<HTMLDivElement>(null);
  const progress = useRef<HTMLSpanElement>(null);
  const [rides] = useState(() => {
    if (city) return city.map((r) => ({ ...r, at: track(r) }));
    const points: Point[] = JSON.parse(route);
    const items = [west, east].filter(
      (r) => (zone !== "West" && zone !== "East") || r.name.startsWith(zone),
    );
    if (points.length > 1 && zone !== "West" && zone !== "East")
      items.unshift({
        name: "Route replay",
        points,
        color: "#ed640e",
        seconds: 19,
        offset: 0.43,
      });
    return items.map((r) => ({ ...r, at: track(r) }));
  });
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setPlaying(!media.matches);
    const init = requestAnimationFrame(() => {
      setMap(mapRef.current);
      update();
    });
    media.addEventListener("change", update);
    return () => {
      cancelAnimationFrame(init);
      media.removeEventListener("change", update);
    };
  }, [mapRef]);
  useEffect(() => {
    if (!map || !layer.current) return;
    const elements = Array.from(layer.current.children) as HTMLElement[];
    const draw = () => {
      rides.forEach((r, i) => {
        const { point, bearing, progress: p } = r.at(elapsed.current);
        const { x, y } = map.project(geo(point));
        const el = elements[i];
        el.style.transform = `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`;
        el.style.opacity =
          city || r.name === "Route replay"
            ? String(Math.min(1, p / 3, (100 - p) / 3))
            : "1";
        el.style.setProperty("--heading", bearing - map.getBearing() + "deg");
        if (i === selected && progress.current)
          progress.current.style.width = p + "%";
      });
    };
    let frame = 0,
      previous = 0;
    function tick(now: number) {
      if (previous)
        elapsed.current += (Math.min(now - previous, 100) * speed) / 1000;
      previous = now;
      if (following)
        map!.jumpTo(
          { center: geo(rides[selected].at(elapsed.current).point) },
          { fleetCamera: true },
        );
      draw();
      if (playing) frame = requestAnimationFrame(tick);
    }
    const stop = (event: object) => {
      if (!("fleetCamera" in event)) follow(false);
    };
    map.on("move", draw);
    map.on("movestart", stop);
    draw();
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      map.off("move", draw);
      map.off("movestart", stop);
    };
  }, [map, rides, selected, speed, playing, following, geo, city]);
  if (!map) return null;
  return (
    <>
      {createPortal(
        <div className="nvFleet" ref={layer}>
          {rides.map((r, i) => (
            <button
              type="button"
              key={r.name}
              aria-label={"Track " + r.name}
              title={"Track " + r.name}
              aria-pressed={i === selected}
              onClick={() => {
                select(i);
                follow(true);
              }}
              style={{ color: r.color }}
            >
              <span className="nvVan">
                <i />
                <b />
              </span>
            </button>
          ))}
        </div>,
        map.getContainer(),
      )}
      <section className="nvBar" aria-label="Simulated vehicle playback">
        <div className="nvCaption">
          <strong>Demo fleet</strong>
          <small>Simulation · No GPS</small>
        </div>
        <div className="nvOptions">
          {rides.map((r, i) => (
            <button
              key={r.name}
              type="button"
              onClick={() => select(i)}
              aria-pressed={i === selected}
            >
              <i style={{ background: r.color }} />
              {r.name}
              {i === selected && (
                <span ref={progress} style={{ background: r.color }} />
              )}
            </button>
          ))}
        </div>
        <div className="nvControls">
          <button
            type="button"
            aria-pressed={following}
            onClick={() => follow(!following)}
          >
            <Crosshair size={16} />
            {following ? "Following" : "Follow"}
          </button>
          <button
            type="button"
            title="Change playback speed"
            onClick={() => setSpeed(speed === 1 ? 2 : speed === 2 ? 4 : 1)}
          >
            {speed}×
          </button>
          <button type="button" onClick={() => setPlaying(!playing)}>
            {playing ? (
              <>
                <Pause size={15} />
                Pause
              </>
            ) : (
              <>
                <Play size={15} />
                Play
              </>
            )}
          </button>
        </div>
      </section>
    </>
  );
}
