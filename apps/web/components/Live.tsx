"use client";
import {
  useState,
  useRef,
  useEffect,
  useCallback,
  type ReactNode,
} from "react";
import { useRouter, usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";
import { connect, signOut, type Config } from "@/lib/cognito";
import { Client, ApiError } from "@/lib/transport";
import {
  allowedTrip,
  checkHistory,
  eligible,
  type Result,
  type Input,
  type Path,
} from "@/lib/contracts";
import { kg, toGrams } from "@/lib/units";
import { roles, titles } from "@/lib/fixtures";
import type {Role} from "@/lib/types";
import { Logo, icons, Badge, Stats, Empty } from "./shared";
import { Button } from "./ui/button";
import dynamic from "next/dynamic";
const Nova=dynamic(()=>import("./assistant/Launcher"),{ssr:false});

const msg = (e: unknown) =>
  e instanceof Error ? e.message : "Request failed.";
export default function Live({ config }: { config: Config }) {
  const [client, set] = useState<Client>(),
    [err, error] = useState(""),
    [busy, wait] = useState(false);
  const router = useRouter(),
    path = usePathname();
  const role = client?.identity.role;
  useEffect(() => {
    if (role && path.split("/")[1] !== role) router.replace("/" + role + "/");
  }, [path, role, router]);
  const exit = useCallback(
    async (reason: string) => {
      set(undefined);
      error(reason);
      wait(true);
      try {
        await signOut();
      } catch {
        error("Sign out incomplete. Reload this page.");
      } finally {
        wait(false);
      }
      router.replace("/signin/");
    },
    [router],
  );
  if (client) return <Desk client={client} exit={exit} novaEnabled={config.novaEnabled!==false}/>;
  return (
    <main className="signin">
      <Logo />
      <section>
        <small>Nourvia · Cognito</small>
        <h1>Sign in</h1>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy) return;
            const d = new FormData(e.currentTarget);
            wait(true);
            error("");
            try {
              set(
                await connect(
                  config,
                  String(d.get("username")),
                  String(d.get("password")),
                ),
              );
            } catch (e) {
              error(msg(e));
            } finally {
              wait(false);
            }
          }}
        >
          <label>
            Username
            <input name="username" autoComplete="username" required />
          </label>
          <label>
            Password
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <Button type="submit" disabled={busy}>
            Sign in
          </Button>
        </form>
        <p role="alert">{err}</p>
      </section>
    </main>
  );
}
type Snapshot = {
  ops: Result<"operations">;
  batches: Result<"batches">["items"];
  services: Result<"services">["items"];
};
async function snapshot(c: Client): Promise<Snapshot> {
  const { role } = c.identity;
  const [ops, impact, batches, services] = await Promise.all([
    c.call("operations", undefined),
    role === "volunteer" ? undefined : c.call("impact", undefined),
    ["admin", "donor", "kitchen"].includes(role)
      ? c.call("batches", undefined)
      : undefined,
    role === "kitchen" ? c.call("services", undefined) : undefined,
  ]);
  return {
    ops: { ...ops, impact: impact ?? ops.impact },
    batches: batches?.items ?? [],
    services: services?.items ?? [],
  };
}
type Run = (fn: () => Promise<string>, refresh?: boolean) => Promise<boolean>;
type Props = { c: Client; run: Run; data: Snapshot };
function novaEvent(data:Snapshot|undefined,role:Role){
 if(!data)return undefined;
 const o=data.ops;
 const batch=o.batches.find(b=>b.state==="HOLD"||b.state==="NEEDS_EVIDENCE");
 if(role==="admin"&&batch)return "Batch "+batch.id+" · awaiting review (v"+batch.version+")";
 if(["donor","kitchen"].includes(role)&&batch?.state==="NEEDS_EVIDENCE")return "Additional evidence requested · "+batch.id+" (v"+batch.version+")";
 const trip=o.trips.find(t=>t.state==="OFFERED");
 if((role==="admin"||role==="volunteer")&&trip)return "Trip "+trip.id+" · assignment available (v"+trip.version+")";
 const delivery=o.trips.find(t=>t.state==="IN_TRANSIT");
 if(role==="shelter"&&delivery)return "Delivery in transit · "+delivery.id+" (v"+delivery.version+")";
 const item=o.recovery.find(r=>r.state!=="PROCESSED"&&r.state!=="DECLINED");
 if(role==="recovery"&&item)return "Recovery "+item.id+" · "+item.state+" (v"+item.version+")";
 return undefined;
}
function Desk({
  client: c,
  exit,novaEnabled,
}: {
  client: Client; novaEnabled:boolean;
  exit: (reason: string) => void;
}) {
  const { role, zone, org } = c.identity,
    i = roles.indexOf(role),
    Icon = icons[i],
    reduce = useReducedMotion();
  const [data, set] = useState<Snapshot>(),
    [busy, wait] = useState(false),
    [notice, tell] = useState(""),
    [err, fail] = useState(""),
    [stale, block] = useState(false);
  const lock = useRef(false);
  const run: Run = async (fn, refresh = true) => {
    if (lock.current) return false;
    lock.current = true;
    wait(true);
    fail("");
    tell("");
    let done = false;
    try {
      const result = await fn();
      done = true;
      tell(result);
      if (refresh) {
        set(await snapshot(c));
        block(false);
      }
    } catch (e) {
      if (
        e instanceof ApiError &&
        e.code !== "UPLOAD" &&
        [401, 403].includes(e.status)
      ) {
        exit(msg(e));
        return false;
      }
      fail((done ? "Action completed. Refresh failed. " : "") + msg(e));
      if (done || (e instanceof ApiError && e.status === 409)) {
        block(true);
        if (!done)
          try {
            set(await snapshot(c));
            block(false);
            tell("Records refreshed. Review changes before resubmitting.");
          } catch (other) {
            fail(msg(e) + " · " + msg(other));
          }
      }
    } finally {
      lock.current = false;
      wait(false);
    }
    return done;
  };
  useEffect(() => {
    let disposed = false;
    snapshot(c)
      .then((x) => {
        if (!disposed) set(x);
      })
      .catch((e) => {
        if (disposed) return;
        if (e instanceof ApiError && [401, 403].includes(e.status))
          exit(msg(e));
        else fail(msg(e));
      });
    return () => {
      disposed = true;
    };
  }, [c, exit]);
  const impact = data?.ops.impact;
  return (
    <main className={"workspace " + role}>
      <aside>
        <Logo />
        <nav>
          <a href="#work" aria-current="page" aria-label={role}>
            <i />
            <Icon size={20} />
            <span>{role}</span>
          </a>
        </nav>
      </aside>
      <div className="desk" id="work">
        <header>
          <span>
            API · {zone || "Assigned area"} {org} · UTC
          </span>
          <button
            disabled={busy}
            onClick={() => run(async () => "Records refreshed")}
          >
            Refresh
          </button>
          <button disabled={busy} onClick={() => exit("")}>
            Sign out
          </button>
        </header>
        <div className="bar">
          <div>
            <small>{role}</small>
            <h1>{titles[i]}</h1>
          </div>
        </div>
        <div className="liveStatus" aria-live="polite">
          {busy ? "Working…" : notice}
          {err && (
            <p className="warning" role="alert">
              {err}
            </p>
          )}
        </div>
        {data && impact ? (
          <fieldset disabled={busy || stale} aria-busy={busy}>
            <motion.div
              className="twelve"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: reduce ? 0 : 0.22 }}
            >
              <div className="span8">
                {role === "kitchen" && <Kitchen c={c} run={run} data={data} />}
                {["donor", "admin", "kitchen"].includes(role) && (
                  <Batches c={c} run={run} data={data} />
                )}
                {role === "shelter" && <Requests c={c} run={run} data={data} />}
                {["volunteer", "shelter", "admin"].includes(role) && (
                  <Trips c={c} run={run} data={data} />
                )}
                {["recovery", "admin"].includes(role) && (
                  <Recovery c={c} run={run} data={data} />
                )}
              </div>
              <div className="span4">
                <article>
                  <h3>Impact</h3>
                  <Stats
                    items={{
                      Delivered: impact.mealsDelivered,
                      "Collected kg": String(kg(impact.gramsCollected)),
                      "Processed kg": String(kg(impact.gramsProcessed)),
                    }}
                  />
                </article>
                <article>
                  <h3>Recent activity</h3>
                  {data.ops.events.map((x) => (
                    <p key={x.id}>
                      {x.at} · {x.type} · {x.resourceId} {x.reason}
                    </p>
                  ))}
                </article>
              </div>
            </motion.div>
          </fieldset>
        ) : (
          !err && <Empty>Loading authorized records…</Empty>
        )}
      </div>
      {novaEnabled&&<Nova role={role} mode="api" disabled={busy||!data||stale}
        event={novaEvent(data,role)}
        agent={{
          chat:async input=>{try{return await c.nova("/ai/chat",input)}catch(e){if(e instanceof ApiError&&e.status===401)exit(msg(e));throw e}},
          confirm:async id=>{try{const reply=await c.nova("/ai/proposals/confirm",{},id);await run(async()=> "NOVA action recorded");return reply}catch(e){if(e instanceof ApiError&&e.status===401)exit(msg(e));if(e instanceof ApiError&&e.status===409)await run(async()=> "Records refreshed");throw e}},
          screen:role==="admin"?undefined:async file=>{try{const uploadId=await c.photo(file);return await c.nova("/ai/screen",{uploadId})}catch(e){if(e instanceof ApiError&&e.status===401)exit(msg(e));throw e}},
          screenBatch:async batchId=>{try{return await c.nova("/ai/screen",{batchId})}catch(e){if(e instanceof ApiError&&e.status===401)exit(msg(e));throw e}},
          applyDish:["donor","kitchen"].includes(role)?dish=>{const field=document.querySelector<HTMLInputElement>('input[name="dish"]');if(field){field.value=dish;field.focus();field.scrollIntoView({block:"center",behavior:"smooth"})}}:undefined
        }}/>}
    </main>
  );
}

type Values = (key: string) => string;
function Form({
  run,
  title,
  children,
  save,
  refresh = true,
  reset = false,
}: {
  run: Run;
  title: string;
  children?: ReactNode;
  save: (v: Values, d: FormData) => Promise<string>;
  refresh?: boolean;
  reset?: boolean;
}) {
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const el = e.currentTarget,
          d = new FormData(el, (e.nativeEvent as SubmitEvent).submitter);
        if (
          (await run(
            () => save((k) => String(d.get(k) ?? "").trim(), d),
            refresh,
          )) &&
          reset
        )
          el.reset();
      }}
    >
      {children}
      <div className="actions">
        <Button type="submit">{title}</Button>
      </div>
    </form>
  );
}
function field(
  name: string,
  label: string,
  type: string | string[] = "text",
  optional = false,
  value?: string | number,
) {
  return (
    <label key={name}>
      {label}
      {Array.isArray(type) ? (
        <select name={name} defaultValue={value} required={!optional}>
          {type.map((x) => (
            <option key={x} value={x}>
              {x || "—"}
            </option>
          ))}
        </select>
      ) : (
        <input
          name={name}
          type={type}
          defaultValue={value}
          required={!optional}
          min={type === "number" ? 0 : undefined}
          step={type === "datetime-local" ? 1 : undefined}
        />
      )}
    </label>
  );
}
const list = (s: string) =>
  s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
function utc(s: string) {
  return s ? (s.length === 16 ? s + ":00" : s) + "Z" : undefined;
}
const diet = () => field("diet", "Diet", ["veg", "non_veg", "unspecified"]);
const reason = () => field("reason", "Reason");
const weight = () => field("kg", "Measured weight · kg");
function Kitchen({ c, run, data: { services } }: Props) {
  const [result, set] = useState<Result<"forecast">>(),
    reduce = useReducedMotion();
  return (
    <>
      <Form
        run={run}
        title="Record service"
        save={async (v, d) => {
          const input: Input<"forecast"> = {
            serviceDate: v("date"),
            slot: v("slot") as Input<"forecast">["slot"],
            registered: +v("registered"),
            menu: list(v("menu")),
            weather: v("weather") || undefined,
            event: v("event") || undefined,
          };
          if (d.has("forecast")) {
            checkHistory(services, input);
            set(await c.call("forecast", input));
            return "Forecast generated";
          }
          if (["cooked", "served", "unmet", "leftover"].some((k) => !v(k)))
            throw Error("Enter all four actual counts.");
          const ack = await c.call("service", {
            input,
            actuals: {
              cooked: +v("cooked"),
              served: +v("served"),
              unmet: +v("unmet"),
              leftover: +v("leftover"),
              leftoverGrams: v("kg") ? toGrams(v("kg")) : undefined,
              overrideReason: v("override") || undefined,
            },
          });
          return "Service recorded · " + ack.id;
        }}
      >
        <h3>Plan a service</h3>
        <div className="fields">
          {field("date", "Service date", "date")}
          {field("slot", "Meal", ["breakfast", "lunch", "dinner"])}
          {field("registered", "Registered", "number")}
          {field("menu", "Menu · comma separated")}
          {field("weather", "Weather", "text", true)}
          {field("event", "Event", "text", true)}
        </div>
        <Button type="submit" name="forecast" value="yes">
          Generate forecast
        </Button>
        {result && (
          <>
            <Stats
              items={{
                Low: result.low,
                High: result.high,
                Initial: result.initial,
                Reserve: result.reserve,
              }}
            />
            <ResponsiveContainer width="100%" height={200}>
              <AreaChart
                data={["low", "initial", "high"].map((k) => ({
                  name: k,
                  meals: result[k as "low" | "high" | "initial"],
                }))}
              >
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Area
                  dataKey="meals"
                  stroke="#126443"
                  fill="#a9edab"
                  isAnimationActive={!reduce}
                />
                <ReferenceLine y={result.initial} stroke="#ab6012" />
              </AreaChart>
            </ResponsiveContainer>
            <p>
              {result.modelVersion} · {result.reason}
            </p>
          </>
        )}
        <h3>Actuals</h3>
        <div className="fields">
          {["cooked", "served", "unmet", "leftover"].map((k) =>
            field(k, k, "number", true),
          )}
          {field("kg", "Leftover kg", "text", true)}
          {field("override", "Override reason", "text", true)}
        </div>
      </Form>
      <article>
        <h3>Service history</h3>
        {services.map((x) => (
          <p key={x.id}>
            {x.input.serviceDate} · {x.input.slot} ·{" "}
            {x.actuals ? x.actuals.served + " served" : "Awaiting actuals"}
          </p>
        ))}
      </article>
    </>
  );
}
function Handling({ e }: { e?: Result<"evidence"> }) {
  return (
    <>
      <div className="fields">
        {field(
          "cookedAt",
          "Prepared · UTC",
          "datetime-local",
          true,
          e?.cookedAt?.slice(0, -1),
        )}
        {field(
          "locationRef",
          "Pickup location ID",
          "text",
          true,
          e?.locationRef,
        )}
        {field("storage", "Storage", "text", true, e?.storage?.storage)}
        {field("packaging", "Packaging", "text", true, e?.storage?.packaging)}
        {field(
          "served",
          "Previously served",
          ["", "yes", "no"],
          true,
          e?.storage ? (e.storage.previouslyServed ? "yes" : "no") : "",
        )}
        {field(
          "temperature",
          "Temperature note",
          "text",
          true,
          e?.storage?.temperatureNote,
        )}
      </div>
      <label>
        Photo · JPEG, PNG or WebP up to 5 MB
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
        />
      </label>
    </>
  );
}
async function handling(c: Client, v: Values, d: FormData) {
  const file = d.get("photo");
  const storage = ["storage", "packaging", "served", "temperature"].some((k) =>
    v(k),
  );
  if (storage && (!v("storage") || !v("packaging") || !v("served")))
    throw Error(
      "Provide storage, packaging and prior serving status together.",
    );
  return {
    storage: storage
      ? {
          storage: v("storage"),
          previouslyServed: v("served") === "yes",
          packaging: v("packaging"),
          temperatureNote: v("temperature") || undefined,
        }
      : undefined,
    cookedAt: utc(v("cookedAt")),
    locationRef: v("locationRef") || undefined,
    uploadId:
      file instanceof File && file.name ? await c.photo(file) : undefined,
  };
}
type Detail = {
  batch: Result<"batch">;
  e: Result<"evidence">;
  history: Result<"reviews">;
};
function Photo({ e }: { e: Detail["e"] }) {
  const [expired, set] = useState(false);
  useEffect(() => {
    if (e.photoExpiresAt) {
      const timer = setTimeout(
        () => set(true),
        Math.max(0, Date.parse(e.photoExpiresAt) - Date.now()),
      );
      return () => clearTimeout(timer);
    }
  }, [e]);
  if (!e.photoUrl) return <p>No photo supplied.</p>;
  return expired || !e.photoUrl.startsWith("https://") ? (
    <p>Photo unavailable. Reload evidence for a fresh link.</p>
  ) : (
    <img
      className="evidence"
      referrerPolicy="no-referrer"
      src={e.photoUrl}
      onError={() => set(true)}
      alt="Batch evidence"
    />
  );
}
function Batches({ c, run, data: { batches, services } }: Props) {
  const admin = c.identity.role === "admin",
    kitchen = c.identity.role === "kitchen";
  const [detail, show] = useState<Detail>(),
    [plan, propose] = useState<Result<"plan">>();
  const current =
    detail && batches.some((b) => b.id === detail.batch.id)
      ? detail
      : undefined;
  const changed =
    current &&
    batches.some(
      (b) => b.id === current.batch.id && b.version !== current.batch.version,
    );
  function load(id: string) {
    run(async () => {
      const [batch, e, history] = await Promise.all([
        c.call("batch", undefined, { id }),
        c.call("evidence", undefined, { id }),
        c.call("reviews", undefined, { id }),
      ]);
      if (batch.id !== id) throw Error("Batch details do not match.");
      propose(undefined);
      show({ batch, e, history });
      return "Evidence loaded";
    });
  }
  const b = current?.batch,
    e = current?.e,
    waiting = b && ["HOLD", "NEEDS_EVIDENCE"].includes(b.state);
  return (
    <>
      {!admin && (
        <Form
          title="Submit for review"
          run={run}
          reset
          save={async (v, d) => {
            const batch = await c.call("createBatch", {
              source: kitchen ? "kitchen" : "external",
              dish: v("dish"),
              qty: +v("qty"),
              unit: v("unit") as "meal" | "g",
              diet: v("diet") as Input<"createBatch">["diet"],
              allergens: list(v("allergens")),
              serviceId: v("service") || undefined,
              ...(await handling(c, v, d)),
            });
            if (batch.state !== "HOLD")
              throw new ApiError(
                409,
                "UNEXPECTED_STATE",
                "Expected HOLD. Check the batch before continuing.",
              );
            return batch.id + " · HOLD";
          }}
        >
          <h3>Surplus intake</h3>
          <div className="fields">
            {field("dish", "Dish")}
            {field("qty", "Quantity", "number")}
            {field("unit", "Unit", ["meal", "g"])}
            {diet()}
            {field("allergens", "Allergens · comma separated", "text", true)}
            {kitchen &&
              field(
                "service",
                "Source service",
                ["", ...services.map((x) => x.id)],
                true,
              )}
          </div>
          <Handling />
        </Form>
      )}
      <article>
        <h3>Batch history</h3>
        {batches.length === 0 && <Empty>No visible batches</Empty>}
        {batches.map((x) => (
          <div key={x.id} className="row">
            <p>
              {x.dish} · {x.qty} {x.unit} · {x.id}
            </p>
            <Badge>{x.state}</Badge>
            <Button variant="outline" onClick={() => load(x.id)}>
              {b?.id === x.id ? "Reload evidence" : "Details"}
            </Button>
          </div>
        ))}
      </article>
      {b && e && (
        <fieldset key={b.id} disabled={changed}>
          {changed && (
            <p role="alert" className="warning">
              Batch changed. Reload evidence and compare the latest record with
              your draft.
            </p>
          )}
          <article>
            <h3>
              {b.dish} · v{b.version}
            </h3>
            <p>
              {e.diet} · Allergens {e.allergens.join(", ") || "none listed"}
            </p>
            <p>
              {e.cookedAt || "Missing preparation time"} ·{" "}
              {e.locationRef || "Missing pickup"}
            </p>
            <p>
              {e.storage
                ? [
                    e.storage.storage,
                    e.storage.packaging,
                    e.storage.previouslyServed
                      ? "Previously served"
                      : "Unserved",
                    e.storage.temperatureNote,
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : "Missing handling details"}
            </p>
            <p>
              {e.cutoffAt} {e.useBy}
            </p>
            <Photo key={e.photoUrl + String(e.photoExpiresAt)} e={e} />
            <h3>Review history</h3>
            {current.history.items.map((r) => (
              <p key={r.id}>
                {r.createdAt} · {r.decision} · {r.reason} {r.missing.join(", ")}
              </p>
            ))}
          </article>
          {waiting && !admin && (
            <Form
              run={run}
              title="Update evidence"
              save={async (v, d) => {
                const update = await handling(c, v, d);
                if (!Object.values(update).some(Boolean))
                  throw Error("Provide at least one evidence field.");
                await c.call(
                  "updateEvidence",
                  { version: b.version, ...update },
                  { id: b.id },
                );
                show(undefined);
                return "Evidence updated. Reopen details to view.";
              }}
            >
              <Handling e={e} />
            </Form>
          )}
          {waiting && admin && (
            <Form
              run={run}
              title="Record review"
              save={async (v) => {
                const decision = v("decision") as Input<"review">["decision"],
                  approve = decision === "APPROVED";
                if (approve) eligible(e, !!v("verified"));
                await c.call(
                  "review",
                  {
                    decision,
                    version: b.version,
                    reason: v("reason"),
                    missing: list(v("missing")),
                    cutoffAt: approve ? utc(v("cutoff")) : undefined,
                    useBy: approve ? utc(v("useBy")) : undefined,
                  },
                  { id: b.id },
                );
                show(undefined);
                return "Review recorded";
              }}
            >
              {field("decision", "Human review", [
                "NEEDS_EVIDENCE",
                "APPROVED",
                "RECOVERY_ONLY",
                "DECLINED",
              ])}
              {reason()}
              {field(
                "missing",
                "Missing details · comma separated",
                "text",
                true,
              )}
              <label>
                <input name="verified" type="checkbox" /> I confirmed the donor
                organization is verified
              </label>
              {field("cutoff", "Pickup cutoff · UTC", "datetime-local", true)}
              {field("useBy", "Use by · UTC", "datetime-local", true)}
            </Form>
          )}
          {admin && b.state === "APPROVED" && (
            <article>
              <Button
                onClick={() =>
                  run(async () => {
                    propose(undefined);
                    const p = await c.call("plan", { batchId: b.id });
                    if (p.batchId !== b.id)
                      throw Error("Wrong batch returned.");
                    propose(p);
                    return "Proposed only · awaiting reservation";
                  }, false)
                }
              >
                Propose route
              </Button>
              {plan && plan.batchId === b.id && (
                <>
                  <p>
                    {plan.reason} · {plan.route.slackMinutes} min slack · Pickup
                    by {plan.route.pickupBy}
                  </p>
                  {plan.stops.map((s) => (
                    <p key={s.allocationId}>
                      {s.requestId} · {s.qty} · {s.eta}
                    </p>
                  ))}
                  <Button
                    onClick={() =>
                      run(async () => {
                        try {
                          const fresh = await c.call("batch", undefined, {
                            id: b.id,
                          });
                          same(b, fresh);
                          if (fresh.state !== "APPROVED")
                            throw new ApiError(409);
                          const ack = await c.call("reserve", {
                            planId: plan.id,
                            batchVersion: b.version,
                          });
                          propose(undefined);
                          show(undefined);
                          return "Reserved · " + ack.id;
                        } catch (e) {
                          if (e instanceof ApiError && e.status === 409)
                            propose(undefined);
                          throw e;
                        }
                      })
                    }
                  >
                    Reserve plan
                  </Button>
                </>
              )}
            </article>
          )}
          {admin && b.state === "RECOVERY_ONLY" && (
            <Form
              run={run}
              title="Request recovery"
              save={async (v) => {
                const ack = await c.call("startRecovery", {
                  batchId: b.id,
                  estimatedGrams: toGrams(v("kg")),
                  material: v("material") as Input<"startRecovery">["material"],
                });
                show(undefined);
                return "Recovery requested · " + ack.id;
              }}
            >
              {field("material", "Material", [
                "food_scraps",
                "produce",
                "prepared_food",
                "mixed_organic",
              ])}
              {field("kg", "Estimated kg")}
            </Form>
          )}
        </fieldset>
      )}
    </>
  );
}
function same(
  a: { id: string; version: number },
  b: { id: string; version: number },
) {
  if (a.id !== b.id || a.version !== b.version)
    throw new ApiError(409, "STALE_RECORD");
}
function Requests({ c, run, data: { ops } }: Props) {
  return (
    <>
      <Form
        title="Open request"
        run={run}
        reset
        save={async (v) => {
          const receiveFrom = utc(v("from"))!,
            closeAt = utc(v("until"))!;
          if (Date.parse(receiveFrom) >= Date.parse(closeAt))
            throw Error("Closing time must follow opening time.");
          const x = await c.call("request", {
            requested: +v("qty"),
            diet: v("diet") as Input<"request">["diet"],
            allergenExclusions: list(v("exclude")),
            urgency: v("urgency") as Input<"request">["urgency"],
            receiveFrom,
            closeAt,
            locationRef: v("location"),
          });
          return "Request opened · " + x.id;
        }}
      >
        <div className="fields">
          {field("qty", "Requested meals", "number")}
          {diet()}
          {field(
            "exclude",
            "Allergen exclusions · comma separated",
            "text",
            true,
          )}
          {field("urgency", "Urgency", ["normal", "high", "critical"])}
          {field("location", "Receiving location ID")}
          {field("from", "Receive from · UTC", "datetime-local")}
          {field("until", "Close · UTC", "datetime-local")}
        </div>
      </Form>
      {ops.requests.map((x) => (
        <article key={x.id}>
          <h3>
            {x.id} · {x.state}
          </h3>
          <Stats
            items={{
              Requested: x.requested,
              Reserved: x.reserved,
              Received: x.received,
              Open: x.requested - x.received - x.reserved,
            }}
          />
          {x.state === "OPEN" && (
            <Form
              title="Update request"
              run={run}
              save={async (v) => {
                if (+v("qty") < x.received + x.reserved)
                  throw Error(
                    "Quantity cannot fall below received plus reserved.",
                  );
                await c.call(
                  "updateRequest",
                  {
                    version: x.version,
                    requested: +v("qty"),
                    urgency: (v("urgency") ||
                      undefined) as Input<"updateRequest">["urgency"],
                    closeAt: utc(v("until")),
                    receiveFrom: utc(v("from")),
                    locationRef: v("location") || undefined,
                    diet: (v("diet") ||
                      undefined) as Input<"updateRequest">["diet"],
                    allergenExclusions: v("clear")
                      ? []
                      : v("exclude")
                        ? list(v("exclude"))
                        : undefined,
                  },
                  { id: x.id },
                );
                return "Request updated";
              }}
            >
              {field("qty", "New quantity", "number", false, x.requested)}
              {field(
                "urgency",
                "Change urgency",
                ["", "normal", "high", "critical"],
                true,
              )}
              <details>
                <summary>Change receiving details</summary>
                {field("from", "Change start · UTC", "datetime-local", true)}
                {field("until", "Change close · UTC", "datetime-local", true)}
                {field("location", "Change location ID", "text", true)}
                {field(
                  "diet",
                  "Change diet",
                  ["", "veg", "non_veg", "unspecified"],
                  true,
                )}
                {field("exclude", "Replace allergen exclusions", "text", true)}
                <label>
                  <input type="checkbox" name="clear" /> Clear allergen
                  exclusions
                </label>
              </details>
            </Form>
          )}
        </article>
      ))}
    </>
  );
}
function Trips({ c, run, data: { ops } }: Props) {
  const { role } = c.identity;
  const [receipts, set] = useState<Result<"receipt">[]>([]);
  return (
    <>
      {role === "volunteer" && (
        <Form
          title="Set availability"
          run={run}
          save={async (v) => {
            await c.call("shift", {
              available: v("available") === "yes",
              capacity: +v("capacity"),
              vehicle: v("vehicle") || undefined,
            });
            return "Shift recorded";
          }}
        >
          {field("available", "Available", ["yes", "no"])}
          {field("capacity", "Carrying capacity", "number")}
          {field("vehicle", "Vehicle", "text", true)}
        </Form>
      )}
      <h3>Delivery routes</h3>
      {!ops.trips.length && <Empty>No current trips</Empty>}
      {ops.trips.map((t) => {
        const actions = allowedTrip(t, role),
          id = t.id;
        async function read() {
          const fresh = await c.call("trip", undefined, { id });
          same(t, fresh);
          return fresh;
        }
        return (
          <article key={id}>
            <h3>
              {id} · {t.state}
            </h3>
            <p>
              Pickup by {t.route.pickupBy} · {t.route.slackMinutes} min slack
            </p>
            {t.claimUntil && <p>Claim until {t.claimUntil}</p>}
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  await read();
                  return "Trip refreshed";
                })
              }
            >
              Reload trip
            </Button>
            {t.stops.map((s) => {
              const req = ops.requests.find((r) => r.id === s.requestId),
                received = receipts.find(
                  (r) => r.allocationId === s.allocationId,
                );
              return (
                <div key={s.allocationId}>
                  <p>
                    {s.requestId} · {s.qty} meals · {s.eta}
                  </p>
                  {received ? (
                    <Badge>
                      Confirmed · {received.acceptedQty} ·{" "}
                      {received.confirmedAt}
                    </Badge>
                  ) : (
                    role === "shelter" &&
                    req &&
                    req.reserved >= s.qty &&
                    t.state === "IN_TRANSIT" && (
                      <Form
                        title="Confirm delivery"
                        run={run}
                        save={async (v) => {
                          const fresh = await read();
                          if (
                            fresh.state !== "IN_TRANSIT" ||
                            !fresh.stops.some(
                              (x) =>
                                x.allocationId === s.allocationId &&
                                x.requestId === req.id,
                            )
                          )
                            throw new ApiError(409);
                          if (+v("qty") > s.qty)
                            throw Error(
                              "Accepted quantity exceeds allocation.",
                            );
                          const r = await c.call("receipt", {
                            allocationId: s.allocationId,
                            acceptedQty: +v("qty"),
                            code: v("code") || undefined,
                          });
                          set((old) => [...old, r]);
                          return "Receipt confirmed · " + r.id;
                        }}
                      >
                        {field("qty", "Accepted meals", "number", false, s.qty)}
                        {field("code", "Code", "text", true)}
                      </Form>
                    )
                  )}
                </div>
              );
            })}
            {actions.map((action) => (
              <Form
                key={action}
                run={run}
                title={action!}
                save={async (v) => {
                  const fresh = await read();
                  if (!allowedTrip(fresh, role).includes(action))
                    throw new ApiError(409, "CLAIM_CHANGED");
                  await c.call(
                    "tripAction",
                    {
                      version: fresh.version,
                      reason: v("reason") || undefined,
                    },
                    { id, action },
                  );
                  return "Trip updated";
                }}
              >
                {["cancel", "delay"].includes(action!) && reason()}
              </Form>
            ))}
          </article>
        );
      })}
    </>
  );
}
function Recovery({ c, run, data: { ops } }: Props) {
  return (
    <>
      <h3>Material recovery</h3>
      {!ops.recovery.length && <Empty>No assigned lots</Empty>}
      {ops.recovery.map((r) => {
        const id = r.id,
          actions: Path["action"][] =
            r.state === "REQUESTED"
              ? ["accept", "decline"]
              : r.state === "ACCEPTED"
                ? ["collect"]
                : r.state === "COLLECTED"
                  ? ["process"]
                  : [];
        async function read() {
          const fresh = await c.call("recovery", undefined, { id });
          same(r, fresh);
          return fresh;
        }
        return (
          <article key={id}>
            <h3>
              {id} · {r.material}
            </h3>
            <Badge>{r.state}</Badge>
            <Stats
              items={{
                "Estimated kg": String(kg(r.estimatedGrams)),
                "Collected kg": String(kg(r.collectedGrams ?? 0)),
                "Processed kg": String(kg(r.processedGrams ?? 0)),
              }}
            />
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  await read();
                  return "Recovery refreshed";
                })
              }
            >
              Reload recovery
            </Button>
            {actions.map((action) => (
              <Form
                key={action}
                run={run}
                title={action!}
                save={async (v) => {
                  const fresh = await read();
                  if (fresh.state !== r.state) throw new ApiError(409);
                  await c.call(
                    "recoveryAction",
                    {
                      version: fresh.version,
                      reason: v("reason") || undefined,
                      grams: v("kg") ? toGrams(v("kg")) : undefined,
                      proofRef: v("proof") || undefined,
                    },
                    { id, action },
                    fresh.collectedGrams,
                  );
                  return "Recovery updated";
                }}
              >
                {action === "decline" && reason()}
                {(action === "collect" || action === "process") && (
                  <>
                    {weight()}
                    {field("proof", "Proof reference", "text", true)}
                  </>
                )}
              </Form>
            ))}
          </article>
        );
      })}
    </>
  );
}
