import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { fixtures } from "./http-fixtures";
import { roles } from "../lib/fixtures";
import { routes, type Operation } from "../lib/contracts";
const base = process.env.BASE || "http://127.0.0.1:4173/";
const api = "https://nourvia.example";
const config = {
  mode: "api",
  apiUrl: api,
  userPoolId: "eu-north-1_TestPool",
  userPoolClientId: "testclient",
  region: "eu-north-1",
  zoneClaim: "area",
};
function token(use: string, role: string) {
  const now = Math.floor(Date.now() / 1000);
  return (
    [
      { alg: "none" },
      {
        sub: "fixture",
        username: "fixture",
        "cognito:groups": [role],
        area: "Gwalior",
        iat: now,
        exp: now + 3600,
        token_use: use,
      },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".test"
  );
}
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME,
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  try {
    for (const role of roles) {
      const page = await browser.newPage({
        serviceWorkers: "block",
        viewport: { width: 390, height: 844 },
        reducedMotion: "reduce",
      });
      page.setDefaultTimeout(8000);
      const errors: string[] = [],
        calls: string[] = [];
      const access = token("access", role);
      let reject = false,
        version = 1;
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("requestfailed", (req) => console.log(req.url(), req.failure()));
      page.on("console", (m) => {
        if (m.type() === "error") console.log(m.text().slice(0, 200));
      });
      await page.route("**/*", async (r) => {
        const req = r.request(),
          url = new URL(req.url());
        if (url.href === base + "config.json")
          return r.fulfill({ json: config });
        if (url.origin === new URL(base).origin) return r.continue();
        const headers = {
          "access-control-allow-origin": "*",
          "access-control-allow-headers":
            "Authorization,Content-Type,Idempotency-Key,*",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,OPTIONS",
        };
        if (req.method() === "OPTIONS")
          return r.fulfill({ headers, status: 204 });
        if (url.hostname.startsWith("cognito-idp.")) {
          const action = req.headers()["x-amz-target"]?.split(".").pop();
          return r.fulfill({
            headers,
            json:
              action === "InitiateAuth"
                ? {
                    ChallengeName: "PASSWORD_VERIFIER",
                    ChallengeParameters: {
                      USER_ID_FOR_SRP: "fixture",
                      USERNAME: "fixture",
                      SRP_B: "123456789abcdef",
                      SALT: "1234",
                      SECRET_BLOCK: "YWJj",
                    },
                    Session: "fixture",
                  }
                : {
                    AuthenticationResult: {
                      AccessToken: access,
                      IdToken: token("id", role),
                      RefreshToken: "fixture",
                      TokenType: "Bearer",
                      ExpiresIn: 3600,
                    },
                  },
          });
        }
        if (url.origin !== api) return r.abort();
        const op = (Object.keys(routes) as Operation[]).find(
          (k) =>
            routes[k].path.replace("{id}", "lot") === url.pathname &&
            routes[k].method === req.method(),
        );
        if (!op) {
          errors.push("Unexpected " + url.pathname);
          return r.abort();
        }
        calls.push(op);
        if (
          req.headers().authorization !== "Bearer " + access ||
          !routes[op].roles.includes(role) ||
          url.search !== (routes[op].zone ? "?zone=Gwalior" : "")
        )
          errors.push("Incorrect " + op + " request");
        if (role === "donor" && op === "updateEvidence") {
          const payload = req.postDataJSON();
          if (
            payload.version !== version ||
            payload.storage.storage !== "New draft"
          )
            errors.push("Wrong evidence payload");
          if (version === 1) {
            version++;
            return r.fulfill({
              status: 409,
              headers,
              json: {
                code: "VERSION",
                message: "Record changed",
                requestId: "conflict1",
              },
            });
          }
        }
        if (role === "donor" && op === "batches")
          return r.fulfill({
            headers,
            json: { items: [{ ...fixtures.batch[1], version }] },
          });
        if (role === "donor" && op === "batch")
          return r.fulfill({
            headers,
            json: { ...fixtures.batch[1], version },
          });
        if (reject)
          return r.fulfill({
            status: 500,
            headers,
            json: {
              code: "FAIL",
              message: "Unavailable",
              requestId: "trace-browser",
            },
          });
        return r.fulfill({
          headers,
          status: routes[op].status,
          json: fixtures[op][1],
        });
      });
      await page.goto(base + "signin/");
      await page.getByLabel("Username").fill("fixture");
      await page.getByLabel("Password").fill("fixture");
      await page.getByRole("button", { name: "Sign in" }).click();
      try {
        await page.waitForURL(base + role + "/");
        await page.getByText("Recent activity").waitFor();
        assert.ok(calls.includes("health") && calls.includes("operations"));
        assert.equal(calls.includes("impact"), role !== "volunteer");
        if (role === "donor") {
          await page
            .getByRole("button", { name: "Details", exact: true })
            .click();
          const storage = page.getByLabel("Storage", { exact: true }).last();
          const save = page.getByRole("button", { name: "Update evidence" });
          await save.waitFor();
          await storage.fill("New draft");
          await save.click();
          await page.getByText(/conflict1/).waitFor();
          assert.equal(await save.isDisabled(), true);
          await page.getByRole("button", { name: "Reload evidence" }).click();
          await page.getByText(/Rice · v2/).waitFor();
          assert.equal(await storage.inputValue(), "New draft");
          await save.click();
          await page.getByText(/Evidence updated/).waitFor();
          assert.equal(calls.filter((x) => x === "updateEvidence").length, 2);
        }
        if (role === "volunteer") {
          await page.getByLabel("Carrying capacity").fill("12");
          reject = true;
          await page.getByRole("button", { name: "Set availability" }).click();
          await page.getByText(/trace-browser/).waitFor();
          assert.equal(
            await page.getByLabel("Carrying capacity").inputValue(),
            "12",
          );
          reject = false;
          await page.getByRole("button", { name: "Set availability" }).click();
          await page.getByText(/Shift recorded/).waitFor();
        }
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "mobile overflow",
        );
        assert.deepEqual(errors, []);
        console.log(role, calls.join(","));
      } catch (e) {
        console.log(
          (await page.locator("body").innerText()).slice(0, 650),
          errors,
        );
        throw e;
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
