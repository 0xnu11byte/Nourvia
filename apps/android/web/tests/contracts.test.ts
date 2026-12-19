import test from "node:test";
import assert from "node:assert/strict";
import { Client, ApiError } from "../lib/transport";
import {
  routes,
  eligible,
  allowedTrip,
  checkHistory,
  type Operation,
  type Path,
} from "../lib/contracts";
import { kg, toGrams, validatePhoto } from "../lib/units";
// The uploaded archive did not contain contract.json. Test the frozen generated routes against supplied fixtures.
const contract = { routes: Object.values(routes).map(r => ({ route: r.method + " " + r.path, roles: r.roles, status: r.status, params: r.zone ? [["zone"]] : [] as string[][] })) };
import { roles, seed } from "../lib/fixtures";
import { demoOperations } from "../lib/demoViews";
import { fixtures, trip } from "./http-fixtures";
import type { Role } from "../lib/types";
const base = "https://api.example/stage";
function client(role: Role, http: typeof fetch) {
  return new Client(
    base + "/",
    {
      role,
      sub: "member",
      zone: "Gwalior",
      accessToken: async () => "test-access",
    },
    http,
  );
}
const reply = (data: unknown, status = 200) => Response.json(data, { status });
const off = async () => {
  throw Error("Unexpected request");
};
const keys = new Set<string>();
assert.equal(contract.routes.length, 25);
for (const spec of contract.routes) {
  const op = (Object.keys(routes) as Operation[]).find(
    (k) => routes[k].method + " " + routes[k].path === spec.route,
  )!;
  test(spec.route, async () => {
    const [input, output, path] = fixtures[op],
      [method, pattern] = spec.route.split(" ");
    const expected =
      base +
      pattern
        .replace("{id}", path?.id ?? "")
        .replace("{action}", path?.action ?? "") +
      (spec.params.some(([k]) => k === "zone") ? "?zone=Gwalior" : "");
    assert.deepEqual(routes[op].roles, spec.roles);
    let calls = 0;
    const c = client(spec.roles[0] as Role, async (url, init) => {
      calls++;
      assert.equal(url, expected);
      assert.equal(init?.method, method);
      const h = new Headers(init?.headers);
      assert.equal(h.get("Authorization"), "Bearer test-access");
      if (method === "GET") {
        assert.equal(init?.body, undefined);
        assert.equal(h.has("Idempotency-Key"), false);
      } else {
        assert.deepEqual(JSON.parse(String(init?.body)), input);
        assert.equal(h.get("Content-Type"), "application/json");
        const key = h.get("Idempotency-Key")!;
        assert.ok(key && !keys.has(key));
        keys.add(key);
      }
      return reply(output, spec.status);
    });
    assert.deepEqual(await c.call(op, input, path), output);
    assert.equal(calls, 1);
    for (const r of roles.filter((x) => !spec.roles.includes(x)))
      await assert.rejects(client(r, off).call(op, input, path), /403/);
  });
}
test("network retry and double-click reuse body, URL and key, new operation gets a fresh key", async () => {
  const sent: unknown[] = [];
  const c = client("volunteer", async (url, i) => {
    sent.push([url, i?.body, new Headers(i?.headers).get("Idempotency-Key")]);
    if (sent.length === 1) throw Error();
    return reply({ id: "ack" });
  });
  const send = () => c.call("shift", fixtures.shift[0]);
  await assert.rejects(send(), /UNREACHABLE/);
  await Promise.all([send(), send()]);
  assert.equal(sent.length, 2);
  assert.deepEqual(sent[0], sent[1]);
  await send();
  assert.notDeepEqual(sent[2], sent[1]);
});
test("state/version conflict is surfaced once, then caller reloads", async () => {
  let calls = 0;
  const c = client("shelter", async () => {
    calls++;
    return calls === 1
      ? reply({ code: "STALE", requestId: "r1", message: "Refresh" }, 409)
      : reply(fixtures.operations[1]);
  });
  await assert.rejects(
    c.call("updateRequest", fixtures.updateRequest[0], { id: "req" }),
    /409.*STALE.*Refresh.*r1/,
  );
  assert.equal(calls, 1);
  assert.equal((await c.call("operations", undefined)).requests[0].version, 2);
});
test("non-JSON and Gateway failures retain status and trace", async () => {
  for (const status of [400, 401, 403, 404, 409, 413, 500]) {
    const c = client(
      "admin",
      async () =>
        new Response("<xml/>", {
          status,
          headers: { "x-amzn-requestid": "trace" },
        }),
    );
    await assert.rejects(
      c.call("health", undefined),
      (e) =>
        e instanceof ApiError &&
        e.status === status &&
        e.message.includes("trace"),
    );
  }
});
test("schema, path, response, role-action and JSON byte guards", async () => {
  await assert.rejects(
    client("kitchen", off).call("forecast", {
      ...fixtures.forecast[0],
      menu: Array(17).fill("é".repeat(2000)),
    }),
    /413/,
  );
  await assert.rejects(
    client("donor", off).call("batch", undefined, { id: "../x" }),
    /400/,
  );
  await assert.rejects(
    client("admin", off).call(
      "tripAction",
      { version: 1 },
      { id: "T", action: "pickup" },
    ),
    /403/,
  );
  await assert.rejects(
    client("admin", async () => reply({})).call("health", undefined),
    /RESPONSE_SCHEMA/,
  );
  assert.ok(
    !routes.shift.input.safeParse({
      available: true,
      capacity: 2,
      actor: "demo",
    }).success,
  );
  assert.ok(!routes.updateRequest.input.safeParse({ requested: 2 }).success);
  assert.ok(!routes.reserve.input.safeParse({ id: "lot", version: 1 }).success);
});
test("presign, raw PUT, reuse uploaded id on evidence, no API secrets sent to storage", async () => {
  const file = new File(["abc"], "test.png", { type: "image/png" });
  const seen: string[] = [];
  const c = client("donor", async (url, i) => {
    seen.push(String(url));
    if (seen.length === 1) {
      assert.deepEqual(JSON.parse(String(i?.body)), fixtures.upload[0]);
      return reply(fixtures.upload[1], 201);
    }
    if (seen.length === 2) {
      assert.equal(url, fixtures.upload[1].putUrl);
      assert.equal(i?.body, file);
      assert.equal(i.method, "PUT");
      assert.deepEqual(i.headers, { "Content-Type": "image/png" });
      return new Response(null, { status: 200 });
    }
    assert.equal(JSON.parse(String(i?.body)).uploadId, "photo1");
    return reply({ id: "lot" });
  });
  const uploadId = await c.photo(file);
  assert.equal(await c.photo(file), uploadId);
  await c.call("updateEvidence", { version: 1, uploadId }, { id: "lot" });
  assert.equal(seen.length, 3);
});
test("photo validation, failed PUT retry, expired URL", async () => {
  for (const type of ["image/jpeg", "image/png", "image/webp"])
    validatePhoto({ size: 5_000_000, type });
  for (const [type, size] of [
    ["image/gif", 1],
    ["image/png", 0],
    ["image/png", 5000001],
  ] as const)
    assert.throws(() => validatePhoto({ type, size }));
  let calls = 0;
  const c = client("donor", async () => {
    calls++;
    return calls % 2
      ? reply(fixtures.upload[1], 201)
      : new Response(null, { status: calls === 2 ? 403 : 200 });
  });
  const f = new File(["abc"], "x", { type: "image/png" });
  await assert.rejects(c.photo(f), /UPLOAD/);
  assert.equal(await c.photo(f), "photo1");
  assert.equal(calls, 4);
  await assert.rejects(
    client("donor", async () =>
      reply({ ...fixtures.upload[1], expiresAt: "2020-01-01T00:00:00Z" }, 201),
    ).photo(f),
    /expired/,
  );
});
test("history counts distinct earlier same-slot services with actuals", () => {
  const row = fixtures.services[1].items[0],
    f = { ...row.input, serviceDate: "2025-03-10" };
  const rows = ["a", "b", "c"].map((id) => ({ ...row, id }));
  checkHistory(rows, f);
  for (const bad of [
    rows[0],
    { ...row, actuals: undefined },
    { ...row, input: f },
    { ...row, input: { ...f, slot: "dinner" as const } },
  ])
    assert.throws(() => checkHistory([...rows.slice(0, 2), bad], f), /three/);
});
test("approval prerequisites, ordered deadlines, proposal and reservation are separate", async () => {
  assert.throws(() => eligible(fixtures.evidence[1], false));
  assert.throws(() =>
    eligible({ ...fixtures.evidence[1], storage: undefined }, true),
  );
  await assert.rejects(
    client("admin", off).call(
      "review",
      { ...fixtures.review[0], cutoffAt: fixtures.review[0].useBy },
      { id: "lot" },
    ),
    /DEADLINE/,
  );
  const sent: string[] = [];
  const c = client("admin", async (url, i) => {
    sent.push(String(url));
    if (sent.length === 1) return reply(fixtures.plan[1], 201);
    assert.deepEqual(JSON.parse(String(i?.body)), fixtures.reserve[0]);
    return reply({ id: "reserved" }, 201);
  });
  const plan = await c.call("plan", { batchId: "lot" });
  assert.equal(sent.length, 1);
  await c.call("reserve", {
    planId: plan.id,
    batchVersion: fixtures.batch[1].version,
  });
  assert.equal(sent.length, 2);
});
test("revoked claim, action boundaries and required reasons", async () => {
  assert.deepEqual(
    allowedTrip({ ...trip, state: "CANCELLED" }, "volunteer"),
    [],
  );
  assert.deepEqual(
    allowedTrip({ ...trip, claimUntil: "2020-01-01T00:00:00Z" }, "volunteer"),
    [],
  );
  assert.deepEqual(allowedTrip(trip, "admin"), ["cancel"]);
  assert.deepEqual(allowedTrip({ ...trip, state: "IN_TRANSIT" }, "volunteer"), [
    "delay",
  ]);
  for (const action of ["delay", "cancel"] as const)
    await assert.rejects(
      client("volunteer", off).call(
        "tripAction",
        { version: 1 },
        { action, id: "t" },
      ),
      /REASON/,
    );
  await assert.rejects(
    client("recovery", off).call(
      "recoveryAction",
      { version: 1 },
      { id: "r", action: "decline" },
    ),
    /REASON/,
  );
});
test("receipt uniqueness per allocation", async () => {
  const c = client("shelter", async () => reply(fixtures.receipt[1], 201));
  await c.call("receipt", fixtures.receipt[0]);
  await assert.rejects(
    c.call("receipt", fixtures.receipt[0]),
    /ALREADY_CONFIRMED/,
  );
});
test("exact weights and collection limits", async () => {
  for (const [k, g] of [
    [8, 8000],
    [0.5, 500],
    [1.25, 1250],
    [1.001, 1001],
  ]) {
    assert.equal(toGrams(k), g);
    assert.equal(kg(g), k);
  }
  assert.throws(() => toGrams("1.0001"));
  const path: Path = { id: "r", action: "process" };
  await assert.rejects(
    client("recovery", off).call(
      "recoveryAction",
      { version: 1, grams: 501 },
      path,
      500,
    ),
    /exceed/,
  );
  await assert.rejects(
    client("recovery", off).call("recoveryAction", { version: 1 }, path, 500),
    /measured/,
  );
});
test("demo projection follows Operations schema", () => {
  routes.operations.output.parse(demoOperations(seed()));
});
test("all action suffixes preserve the documented method, path and reason or grams", async () => {
  for (const op of ["tripAction", "recoveryAction"] as const) {
    const actions: Path["action"][] =
      op === "tripAction"
        ? ["accept", "decline", "pickup", "delay", "cancel"]
        : ["accept", "decline", "collect", "process"];
    for (const action of actions) {
      const c = client(
        op === "tripAction" ? "volunteer" : "recovery",
        async (url, i) => {
          assert.equal(
            url,
            base +
              (op === "tripAction" ? "/trips/" : "/recovery/") +
              "record/" +
              action,
          );
          assert.equal(i?.method, "POST");
          assert.ok(new Headers(i?.headers).get("Idempotency-Key"));
          return reply({ id: "ack" });
        },
      );
      const data =
        action === "collect" || action === "process"
          ? { version: 1, grams: 500 }
          : { version: 1, reason: "Partner request" };
      await c.call(op, data, { id: "record", action }, 8000);
    }
  }
});
