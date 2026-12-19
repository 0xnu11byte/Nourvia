import test from "node:test";
import assert from "node:assert/strict";
import {
  AuthGateway,
  registerInput,
  confirmationInput,
  challengeInput,
  loginInput,
  loginResponse,
  type Config,
} from "../lib/cognito";
import { ApiError } from "../lib/transport";
const config: Config = {
  mode: "api",
  apiUrl: "https://nourvia.example/stage/",
};
const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const token = (role = "kitchen", extra: Record<string, unknown> = {}) =>
  [
    "e30",
    Buffer.from(
      JSON.stringify({
        sub: "subject",
        token_use: "access",
        "cognito:groups": [role],
        exp: Math.floor(Date.now() / 1000) + 3600,
        ...extra,
      }),
    ).toString("base64url"),
    "signature",
  ].join(".");
const session = (role = "kitchen", extra: Record<string, unknown> = {}) => ({
  accessToken: token(role),
  tokenType: "Bearer",
  expiresIn: 3600,
  role,
  organization: "partner-one",
  zone: "Gwalior",
  ...extra,
});
const json = (x: unknown, status = 200) => Response.json(x, { status });
function gateway(
  replies: Array<{
    path: string;
    body?: unknown;
    result: unknown;
    status?: number;
    auth?: string;
  }>,
) {
  let index = 0;
  const instance = new AuthGateway(config, async (url, init) => {
    const r = replies[index++];
    assert.ok(r, "Unexpected request");
    assert.equal(url, "https://nourvia.example/stage" + r.path);
    const h = new Headers(init?.headers);
    assert.equal(h.get("authorization"), r.auth ?? null);
    if (r.path.startsWith("/auth/")) {
      assert.equal(init?.method, "POST");
      assert.equal(h.get("content-type"), "application/json");
      assert.equal(h.get("idempotency-key"), null);
      assert.deepEqual(JSON.parse(String(init?.body)), r.body);
    }
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.cache, "no-store");
    assert.equal(init?.redirect, "error");
    return json(r.result, r.status);
  });
  return { instance, done: () => assert.equal(index, replies.length) };
}
test("Login exact request, verified access token and membership scope", async () => {
  const data = session();
  const { instance, done } = gateway([
    {
      path: "/auth/login",
      body: { username: "partner", password: "test" },
      result: data,
    },
    {
      path: "/health",
      auth: "Bearer " + data.accessToken,
      result: { authenticated: true, seeded: false },
    },
  ]);
  const reply = await instance.login("partner", "test");
  assert.equal(reply.kind, "authenticated");
  if (reply.kind === "authenticated") {
    assert.equal(reply.session.client.identity.role, "kitchen");
    assert.equal(reply.session.client.identity.zone, "Gwalior");
    assert.equal(reply.session.client.identity.org, "partner-one");
    assert.equal(
      await reply.session.client.identity.accessToken(),
      data.accessToken,
    );
    reply.session.clear();
    await assert.rejects(
      reply.session.client.identity.accessToken(),
      /expired/i,
    );
  }
  done();
});
test("Partner registration and confirmation use exact contract", async () => {
  const registration = {
    email: "x@example.org",
    password: "long-password-123",
    role: "donor" as const,
    organizationName: "Partner",
  };
  const data = session("donor");
  const { instance, done } = gateway([
    {
      path: "/auth/register",
      body: registration,
      result: { registrationId: id, status: "confirmation_required" },
      status: 201,
    },
    {
      path: "/auth/register/confirm",
      body: {
        registrationId: id,
        code: "012345",
        password: registration.password,
      },
      result: data,
    },
    {
      path: "/health",
      auth: "Bearer " + data.accessToken,
      result: { authenticated: true, seeded: false },
    },
  ]);
  assert.equal((await instance.register(registration)).registrationId, id);
  const reply = await instance.confirm(id, "012345", registration.password);
  assert.equal(reply.kind, "authenticated");
  if (reply.kind === "authenticated")
    assert.equal(reply.session.client.identity.role, "donor");
  done();
});
test("Chained temporary password and software MFA, server canonical user", async () => {
  const data = session("admin"),
    pass = {
      username: "canonical",
      session: "first",
      challengeName: "NEW_PASSWORD_REQUIRED" as const,
    },
    mfa = {
      username: "canonical",
      session: "second",
      challengeName: "SOFTWARE_TOKEN_MFA" as const,
    };
  const { instance, done } = gateway([
    {
      path: "/auth/login",
      body: { username: "email@example.org", password: "temporary" },
      result: pass,
    },
    {
      path: "/auth/challenge",
      body: { ...pass, response: "new-pass" },
      result: mfa,
    },
    {
      path: "/auth/challenge",
      body: { ...mfa, response: "123456" },
      result: data,
    },
    {
      path: "/health",
      auth: "Bearer " + data.accessToken,
      result: { authenticated: true, seeded: false },
    },
  ]);
  assert.deepEqual(await instance.login("email@example.org", "temporary"), {
    kind: "challenge",
    challenge: pass,
  });
  assert.deepEqual(
    await instance.challenge({ ...pass, response: "new-pass" }),
    { kind: "challenge", challenge: mfa },
  );
  assert.equal(
    (await instance.challenge({ ...mfa, response: "123456" })).kind,
    "authenticated",
  );
  done();
});
test("Registration disallows admin, short password, injected zone and blank org; leading zero OTP allowed", () => {
  const input = {
    email: "x@example.org",
    password: "long-password-123",
    role: "donor",
    organizationName: "A",
  };
  assert.ok(registerInput.safeParse(input).success);
  for (const bad of [
    { role: "admin" },
    { password: "short" },
    { zone: "other" },
    { organizationName: "  " },
    { email: "bad" },
  ])
    assert.equal(registerInput.safeParse({ ...input, ...bad }).success, false);
  assert.ok(
    confirmationInput.safeParse({
      registrationId: id,
      code: "012345",
      password: "x",
    }).success,
  );
  assert.equal(
    confirmationInput.safeParse({
      registrationId: id,
      code: "1234",
      password: "x",
    }).success,
    false,
  );
  assert.equal(
    challengeInput.safeParse({
      username: "x",
      session: "s",
      challengeName: "SMS_MFA",
      response: "123456",
    }).success,
    false,
  );
  assert.equal(
    loginInput.safeParse({ username: "x", password: "x", role: "admin" })
      .success,
    false,
  );
  assert.equal(
    loginResponse.safeParse({ accessToken: "a", unexpected: "x" }).success,
    false,
  );
});
for (const [name, body] of [
  ["missing membership", { accessToken: token() }],
  [
    "ID token",
    session("donor", { accessToken: token("donor", { token_use: "id" }) }),
  ],
  ["wrong group", session("admin", { accessToken: token("donor") })],
  [
    "expired JWT",
    session("donor", { accessToken: token("donor", { exp: 1 }) }),
  ],
  ["zero expiresIn", session("donor", { expiresIn: 0 })],
  [
    "unsupported challenge",
    { challengeName: "SMS_MFA", username: "u", session: "s" },
  ],
  [
    "incomplete challenge",
    { challengeName: "NEW_PASSWORD_REQUIRED", username: "u" },
  ],
  [
    "ambiguous challenge",
    {
      ...session(),
      challengeName: "SOFTWARE_TOKEN_MFA",
      username: "u",
      session: "s",
    },
  ],
  ["wrong token type", session("donor", { tokenType: "Basic" })],
] as const)
  test("Rejects " + name, async () => {
    const { instance, done } = gateway([
      {
        path: "/auth/login",
        body: { username: "u", password: "p" },
        result: body,
      },
    ]);
    await assert.rejects(instance.login("u", "p"), ApiError);
    done();
  });
test("Backend error code, message and request ID preserved", async () => {
  const { instance, done } = gateway([
    {
      path: "/auth/login",
      body: { username: "u", password: "p" },
      result: {
        code: "unauthorized",
        message: "Sign-in could not be completed.",
        requestId: "trace-1",
      },
      status: 401,
    },
  ]);
  await assert.rejects(
    instance.login("u", "p"),
    (e: unknown) =>
      e instanceof ApiError &&
      e.code === "unauthorized" &&
      e.requestId === "trace-1",
  );
  done();
});
test("Failed protected health check never grants a session", async () => {
  const data = session();
  const { instance, done } = gateway([
    {
      path: "/auth/login",
      body: { username: "u", password: "p" },
      result: data,
    },
    {
      path: "/health",
      auth: "Bearer " + data.accessToken,
      result: { authenticated: false, seeded: false },
    },
  ]);
  await assert.rejects(instance.login("u", "p"), ApiError);
  done();
});
test("Production transport rejects HTTP and demo auth", () => {
  assert.throws(
    () => new AuthGateway({ ...config, apiUrl: "http://example.org" }),
  );
  assert.throws(() => new AuthGateway({ ...config, mode: "mock" }));
});
