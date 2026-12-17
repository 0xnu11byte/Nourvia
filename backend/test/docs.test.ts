import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contract } from "../src/contracts/openapi.ts";
import { handler } from "../src/lambda.ts";

test("GET /docs serves the OpenAPI reference without initializing AWS providers", async () => {
  const response = await handler({
    version: "2.0",
    rawPath: "/docs",
    requestContext: { http: { method: "GET" } },
  });

  assert.equal(response.statusCode, 200);
  assert.equal(response.headers["content-type"], "text/html; charset=utf-8");
  assert.match(response.body, /Nourvia API reference/);
  for (const [path, methods] of Object.entries(contract.paths)) {
    for (const method of Object.keys(methods)) {
      assert.ok(response.body.includes(`>${method.toUpperCase()}</span> <code>${path}</code>`), `${method} ${path}`);
    }
  }
});

test("OPTIONS /health returns no content without initializing AWS providers", async () => {
  const response = await handler({
    version: "2.0",
    rawPath: "/health",
    requestContext: { http: { method: "OPTIONS" } },
    headers: { origin: "https://nourvia-web.amplify.app", "access-control-request-method": "GET" },
  });

  assert.equal(response.statusCode, 204);
  assert.equal(response.body, "");
});

test("CloudFormation exposes public account entry points, docs and preflight without JWT authorization", () => {
  const { Resources }: { Resources: Record<string, {
    Type: string;
    Properties: { AuthorizationType?: string; RouteKey?: string; Target?: unknown };
  }> } = JSON.parse(readFileSync(new URL("../aws/production.json", import.meta.url), "utf8"));
  const anonymousRoutes = Object.values(Resources).filter((resource) =>
    resource.Type === "AWS::ApiGatewayV2::Route" && resource.Properties.AuthorizationType === "NONE");

  assert.deepEqual(anonymousRoutes, [Resources.LoginRoute, Resources.LoginChallengeRoute, Resources.RegisterRoute,
    Resources.RegisterConfirmationRoute, Resources.CorsPreflightRoute, Resources.DocsRoute]);
  assert.equal(Resources.LoginRoute.Properties.RouteKey, "POST /auth/login");
  assert.equal(Resources.LoginChallengeRoute.Properties.RouteKey, "POST /auth/challenge");
  assert.equal(Resources.RegisterRoute.Properties.RouteKey, "POST /auth/register");
  assert.equal(Resources.RegisterConfirmationRoute.Properties.RouteKey, "POST /auth/register/confirm");
  assert.equal(Resources.CorsPreflightRoute.Properties.RouteKey, "OPTIONS /{proxy+}");
  assert.deepEqual(Resources.CorsPreflightRoute.Properties.Target, Resources.AnyProtected.Properties.Target);
  assert.equal(Resources.DocsRoute.Properties.RouteKey, "GET /docs");
  assert.deepEqual(Resources.DocsRoute.Properties.Target, Resources.AnyProtected.Properties.Target);
  assert.equal(Resources.AnyProtected.Properties.AuthorizationType, "JWT");
});
