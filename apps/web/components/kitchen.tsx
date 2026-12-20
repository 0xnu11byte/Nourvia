import { useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { demoPath } from "@/lib/demoPaths";
import { features } from "@/lib/fixtures";
import { useDemo, Field, PanelProps, Stats, Empty, Badge } from "./shared";
import { Button } from "./ui/button";
import { estimateDemand } from "@/lib/api";
const Chart = dynamic(() => import("./chart"), {
  ssr: false,
  loading: () => <div className="skeleton" />,
});
export default function Kitchen({ send }: PanelProps) {
  const { s } = useDemo(),
    f = s.forecast,
    k = s.service;
  const [data, set] = useState(
    s.forecast
      ? (Object.fromEntries(
          Object.keys(features).map((key) => [
            key,
            s.forecast![key as keyof typeof features],
          ]),
        ) as typeof features)
      : features,
  );
  const [plan, edit] = useState(k?.planned ?? f?.planned ?? 0),
    [rice, r] = useState(80),
    [dal, d] = useState(45);
  const [actual, record] = useState({
    cooked: k?.cooked ?? 180,
    served: k?.served ?? 172,
    unmet: k?.unmet ?? 0,
    leftover: k?.leftover ?? 8,
  });
  const current = estimateDemand(data),
    view = f ?? {
      ...data,
      estimate: current,
      low: Math.max(0, current - 10),
      high: Math.min(data.registered, current + 10),
      planned: current + 8,
      modelVersion: "Comparable dinners · mock v1",
    };
  const planned = plan || view.planned,
    changed =
      f &&
      Object.keys(features).some(
        (k) =>
          f[k as keyof typeof features] !== data[k as keyof typeof features],
      );
  return (
    <div className="twelve">
      <article className="span8 forecast">
        <div className="row">
          <Badge>{f ? "Simulated forecast" : "Illustrative preview"}</Badge>
          <small>Central Campus Kitchen</small>
        </div>
        <h2 key={view.estimate}>{view.estimate} diners</h2>
        <p>
          {view.modelVersion} · Range {view.low}–{view.high}
        </p>
        <Chart view={view} planned={planned} />
        <Stats
          items={{
            Registered: view.registered,
            Estimated: view.estimate,
            Planned: planned,
            Reserve: Math.max(0, planned - view.estimate),
          }}
        />
      </article>
      <div className="span4">
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (await send({ op: "forecasts", data })) edit(0);
          }}
        >
          <h3>Dinner service</h3>
          <Field
            label="Meal registrations"
            type="number"
            min={1}
            value={data.registered}
            on={(v) => set({ ...data, registered: +v })}
          />
          <Field
            label="Service date"
            type="date"
            value={data.date}
            on={(date) => set({ ...data, date })}
          />
          <Field
            label="Menu"
            value={data.menu}
            on={(menu) => set({ ...data, menu })}
            options={[
              features.menu,
              "Special grain bowl",
              "Pasta & vegetables",
              "Lentil & grain bowl",
            ]}
          />
          <div className="fields">
            <Field
              label="Forecast"
              value={data.weather}
              on={(weather) => set({ ...data, weather })}
              options={["Clear", "Rain"]}
            />
            <Field
              label="Event"
              value={data.event}
              on={(event) => set({ ...data, event })}
              options={["None", "Festival"]}
            />
          </div>
          {changed && (
            <p className="warning">
              Inputs changed. Recalculate to update the plan.
            </p>
          )}
          <Button type="submit">Estimate demand</Button>
        </form>
      </div>
      <article className="span5">
        <h3>Serving plan</h3>
        <div className="meter">
          <i
            style={{
              width:
                Math.min(100, (view.estimate / Math.max(1, planned)) * 100) +
                "%",
            }}
          />
        </div>
        <p>
          {planned} planned · {Math.max(0, planned - view.estimate)} reserve
        </p>
        <Field
          label="Planned servings"
          type="number"
          min={1}
          value={planned}
          on={(v) => edit(Math.max(0, Math.round(+v)))}
        />
        <h3>Recipe yields</h3>
        <div className="fields">
          <Field
            label="Rice · g / meal"
            type="number"
            value={rice}
            on={(v) => r(Math.max(0, +v))}
          />
          <Field
            label="Lentils · g / meal"
            type="number"
            value={dal}
            on={(v) => d(Math.max(0, +v))}
          />
        </div>
        <p>
          Rice {((planned * rice) / 1000).toFixed(2)} kg · Lentils{" "}
          {((planned * dal) / 1000).toFixed(2)} kg
        </p>
      </article>
      <div className="span7">
        {f && !changed && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send({ op: "services", data: { ...actual, planned } });
            }}
          >
            <h3>Log completed service</h3>
            <div className="fields">
              {(Object.keys(actual) as (keyof typeof actual)[]).map((x) => (
                <Field
                  key={x}
                  label={x}
                  type="number"
                  value={actual[x]}
                  on={(v) => record({ ...actual, [x]: +v })}
                />
              ))}
            </div>
            <Button type="submit">Record service</Button>
          </form>
        )}
        {k && (
          <article>
            <Badge>Recorded</Badge>
            <h3>{k.leftover} surplus portions</h3>
            {k.leftover > 0 &&
              !s.batches.some((b) => b.serviceRef === k.id) && (
                <Button asChild>
                  <Link href={`${demoPath("donor")}?source=kitchen`}>Report surplus</Link>
                </Button>
              )}
          </article>
        )}
        <article>
          <small>Offline benchmark · 420 simulated dinners</small>
          <h3>Prediction error</h3>
          <p>Median baseline · MAE 19.54 portions · WAPE 12.10%</p>
          <p>Random forest · MAE 8.21 portions · WAPE 5.08%</p>Both
          underestimated demand on 34 of 63 test days.
        </article>
      </div>
    </div>
  );
}
