import { Suspense, useState, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { UploadCloud, Camera } from "lucide-react";
import { api } from "@/lib/api";
import { sample } from "@/lib/fixtures";
import { Donation } from "@/lib/types";
import { useDemo, PanelProps, Badge, Empty } from "./shared";
import { Button } from "./ui/button";
const phases = ["Photograph", "Food details", "Handling", "Review"];
const complete = z.object({
  qty: z.number().int().positive(),
  handling: z.string().trim().min(1),
  packaging: z.string().trim().min(1),
  location: z.string().trim().min(1),
  cookedAt: z.string().min(1),
  evidenceKey: z.string().min(1),
});
export default function Donor(p: PanelProps) {
  return (
    <Suspense fallback={<div className="skeleton" />}>
      <Intake {...p} />
    </Suspense>
  );
}
function Intake({ send }: PanelProps) {
  const { s } = useDemo(),
    params = useSearchParams(),
    k = params.get("source") === "kitchen" ? s.service : undefined;
  const prefill = k
    ? {
        ...sample,
        qty: k.leftover,
        serviceRef: k.id,
        location: "Central Campus Kitchen",
      }
    : sample;
  const blank = {
    ...sample,
    handling: "",
    location: "",
    packaging: "",
    evidenceKey: "",
  };
  const { register, control, reset, setValue, handleSubmit } =
    useForm<Donation>({
      defaultValues: k || params.has("qr") ? prefill : blank,
    });
  // Subscribe only inside the active form and its preview.
  const data = useWatch({ control });
  const [step, next] = useState(0),
    [loading, wait] = useState(false),
    [error, fail] = useState("");
  const file = useRef<HTMLInputElement>(null),
    camera = useRef<HTMLInputElement>(null);
  async function load(f?: File) {
    if (!f || loading) return;
    wait(true);
    fail("");
    try {
      setValue("evidenceKey", await api.uploads(f));
    } catch (e) {
      setValue("evidenceKey", "");
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const rows = {
    "Meal quantity": data.qty ? data.qty + " " + data.unit : "",
    Diet: data.diet,
    Prepared: data.cookedAt,
    Location: data.location,
    Handling: data.handling,
    Packaging: data.packaging,
  };
  return (
    <div className="twelve">
      <div className="span8">
        <form
          onSubmit={handleSubmit(async (d) => {
            fail("");
            if (!d.evidenceKey) return fail("Add a photo to continue.");
            if (step < 3) {
              next(step + 1);
              return;
            }
            if (!complete.safeParse(d).success)
              return fail(
                "Check the quantity and complete all handling details.",
              );
            if (await send({ op: "batches", data: d })) {
              reset(blank);
              next(0);
            }
          })}
        >
          <div className="row">
            <h3>{data.serviceRef ? "Kitchen surplus" : "Report a batch"}</h3>
            <Button
              variant="outline"
              disabled={loading}
              onClick={() => {
                reset(prefill);
                fail("");
                next(3);
              }}
            >
              Use demo QR
            </Button>
          </div>
          <div className="phases">
            {phases.map((x, i) => (
              <button
                type="button"
                key={x}
                disabled={i > step}
                aria-current={i === step ? "step" : undefined}
                onClick={() => next(i)}
              >
                {i + 1}. {x}
              </button>
            ))}
          </div>
          <div className="stageBox" key={step}>
            {!step && (
              <>
                {[0, 1].map((i) => (
                  <input
                    key={i}
                    ref={i ? camera : file}
                    type="file"
                    hidden
                    capture={i ? "environment" : undefined}
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => {
                      load(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                ))}
                <button
                  type="button"
                  className="drop"
                  disabled={loading}
                  onClick={() => file.current?.click()}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (!e.currentTarget.matches(":disabled"))
                      load(e.dataTransfer.files[0]);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                >
                  {data.evidenceKey ? (
                    <img src={data.evidenceKey} alt="Batch preview" />
                  ) : (
                    <UploadCloud size={42} />
                  )}
                  {loading ? (
                    <progress />
                  ) : data.evidenceKey ? (
                    "Replace photo"
                  ) : (
                    "Drop or select a photo · up to 5 MB"
                  )}
                </button>
                <Button
                  variant="outline"
                  onClick={() => camera.current?.click()}
                >
                  <Camera size={18} />
                  Take photo
                </Button>
                <p>
                  Use fictional evidence only. A photo cannot establish safety.
                </p>
              </>
            )}
            {step === 1 && (
              <>
                <div className="fields">
                  <label>
                    Quantity
                    <input
                      required
                      type="number"
                      min={1}
                      {...register("qty", { valueAsNumber: true })}
                    />
                  </label>
                  <label>
                    Unit
                    <select {...register("unit")}>
                      <option>Meals</option>
                      <option>Portions</option>
                    </select>
                  </label>
                </div>
                <label>
                  Diet
                  <select {...register("diet")}>
                    <option>Vegetarian</option>
                    <option>Non-vegetarian</option>
                  </select>
                </label>
                <label>
                  Preparation time
                  <input type="time" required {...register("cookedAt")} />
                </label>
              </>
            )}
            {step === 2 && (
              <>
                {(["handling", "packaging", "location"] as const).map((x) => (
                  <label key={x}>
                    {x === "handling" ? "Handling and temperature" : x}
                    <input required {...register(x)} />
                  </label>
                ))}
              </>
            )}
            {step === 3 && (
              <>
                <h3>Check evidence before submission</h3>
                <p>
                  Your batch will be held for authorized review. Use the steps
                  above to edit the details.
                </p>
                <details>
                  <summary>Demo controls</summary>
                  <label className="check">
                    <input type="checkbox" {...register("manual")} />
                    Simulate screening outage
                  </label>
                </details>
              </>
            )}
          </div>
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            {step > 0 && (
              <Button variant="outline" onClick={() => next(step - 1)}>
                Back
              </Button>
            )}
            <Button disabled={loading} type="submit">
              {step === 3 ? "Submit for review" : "Continue"}
            </Button>
          </div>
        </form>
        <article>
          <small>Donation history</small>
          {!s.batches.length && (
            <Empty>Use demo QR to prefill the 45-meal example.</Empty>
          )}
          {s.batches.map((b) => (
            <section className="line" key={b.id}>
              <h3>
                #{b.id} · {b.qty} {b.unit}
              </h3>
              <Badge>
                {b.state === "HOLD"
                  ? "HOLD — Awaiting authorized review."
                  : b.state}
              </Badge>
              <p>
                {b.location} · {b.reserved} reserved · {b.available} available
              </p>
              {s.reviews
                .filter((r) => r.batch === b.id)
                .map((r) => (
                  <p key={r.at + r.decision + r.reason}>
                    {r.decision} · {r.reason}
                  </p>
                ))}
              {["HOLD", "NEEDS_EVIDENCE"].includes(b.state) && (
                <details>
                  <summary>Correct evidence</summary>
                  <form
                    onSubmit={(ev) => {
                      ev.preventDefault();
                      const d = new FormData(ev.currentTarget);
                      send({
                        op: "evidence",
                        id: b.id,
                        version: b.version,
                        handling: String(d.get("handling")),
                        location: String(d.get("location")),
                        packaging: String(d.get("packaging")),
                      });
                    }}
                  >
                    {(["handling", "location", "packaging"] as const).map(
                      (k) => (
                        <label key={k}>
                          {k}
                          <input required name={k} defaultValue={b[k]} />
                        </label>
                      ),
                    )}
                    <Button type="submit">Update evidence</Button>
                  </form>
                </details>
              )}
              {s.alloc
                .filter((a) => a.batch === b.id)
                .map((a) => (
                  <p key={a.id}>
                    {a.qty} meals · {a.state}
                  </p>
                ))}
            </section>
          ))}
        </article>
      </div>
      <article className="span4 batch">
        <small>Batch preview</small>
        {data.evidenceKey && (
          <img
            className="evidence"
            src={data.evidenceKey}
            alt="Submitted food"
          />
        )}
        <progress
          max={7}
          value={
            Object.values(rows).filter(Boolean).length +
            Number(!!data.evidenceKey)
          }
        />
        {Object.entries(rows).map(([key, v]) => (
          <div className="line" key={key}>
            <small>{key}</small>
            {v || "Pending"}
          </div>
        ))}
      </article>
    </div>
  );
}
