import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { fixtures } from "./http-fixtures";
import { routes, type Operation } from "../lib/contracts";
const base = process.env.BASE || "http://127.0.0.1:4173/";
const api = "https://nourvia-auth.example";
const id = "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee";
const exp = Math.floor(Date.now() / 1000) + 3600;
const token = (role: string) =>
  "e30." +
  Buffer.from(
    JSON.stringify({
      sub: "fixture",
      "cognito:groups": [role],
      token_use: "access",
      exp,
    }),
  ).toString("base64url") +
  ".fixture";
async function main() {
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox", "--enable-unsafe-swiftshader"],
  });
  const password = "Valid-long-test-password-123";
  try {
    for (const [width, height] of [
      [1366, 768],
      [390, 844],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      const calls: string[] = [],
        errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      let selected = "donor",
        isChallenge = false,
        wrong = false;
      await page.route("**/*", async (r) => {
        const req = r.request(),
          u = new URL(req.url());
        if (u.href === base + "config.json")
          return r.fulfill({
            json: { mode: "api", apiUrl: api, novaEnabled: true },
          });
        if (u.origin === new URL(base).origin) return r.continue();
        if (u.origin !== api) return r.abort();
        const headers = {
          "access-control-allow-origin": "*",
          "access-control-allow-headers":
            "Authorization,Content-Type,Idempotency-Key,*",
          "access-control-allow-methods": "GET,POST,PUT,PATCH,OPTIONS",
        };
        if (req.method() === "OPTIONS")
          return r.fulfill({ headers, status: 204 });
        calls.push(u.pathname);
        const result = () => ({
          accessToken: token(selected),
          tokenType: "Bearer",
          expiresIn: 3600,
          role: selected,
          organization: "partner-test",
          zone: "Gwalior",
        });
        if (u.pathname.startsWith("/auth/")) {
          assert.equal(req.headers().authorization, undefined);
          assert.equal(req.headers()["content-type"], "application/json");
          const body = req.postDataJSON();
          if (u.pathname === "/auth/register") {
            assert.deepEqual(body, {
              email: "operator@example.org",
              password,
              role: "kitchen",
              organizationName: "Test kitchen",
            });
            selected = "kitchen";
            return r.fulfill({
              headers,
              status: 201,
              json: { registrationId: id, status: "confirmation_required" },
            });
          }
          if (u.pathname === "/auth/register/confirm") {
            assert.equal(body.registrationId, id);
            assert.equal(body.password, password);
            if (body.code !== "012345") {
              wrong = true;
              return r.fulfill({
                headers,
                status: 400,
                json: {
                  code: "validation_error",
                  message: "Wrong code",
                  requestId: "otp-trace",
                },
              });
            }
            return r.fulfill({ headers, json: result() });
          }
          if (u.pathname === "/auth/login") {
            assert.deepEqual(body, {
              username: "invited@example.org",
              password,
            });
            selected = "volunteer";
            isChallenge = true;
            return r.fulfill({
              headers,
              json: {
                challengeName: "NEW_PASSWORD_REQUIRED",
                session: "challenge-one",
                username: "canonical-id",
              },
            });
          }
          if (u.pathname === "/auth/challenge") {
            if (body.challengeName === "NEW_PASSWORD_REQUIRED") {
              assert.deepEqual(body, {
                username: "canonical-id",
                session: "challenge-one",
                challengeName: "NEW_PASSWORD_REQUIRED",
                response: password,
              });
              return r.fulfill({
                headers,
                json: {
                  challengeName: "SOFTWARE_TOKEN_MFA",
                  session: "challenge-two",
                  username: "canonical-id",
                },
              });
            }
            assert.deepEqual(body, {
              username: "canonical-id",
              session: "challenge-two",
              challengeName: "SOFTWARE_TOKEN_MFA",
              response: "123456",
            });
            return r.fulfill({ headers, json: result() });
          }
          throw Error("Unexpected auth route");
        }
        const op = (Object.keys(routes) as Operation[]).find(
          (k) =>
            routes[k].path === u.pathname && routes[k].method === req.method(),
        );
        assert.ok(op, "Unexpected protected route " + u.pathname);
        assert.equal(req.headers().authorization, "Bearer " + token(selected));
        return r.fulfill({
          headers,
          status: routes[op].status,
          json: fixtures[op][1],
        });
      });
      const noOverflow = async () =>
        assert.ok(
          await page.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
          "horizontal overflow",
        );
      await page.goto(base + "partner-access/");
      await page.getByRole("heading", { name: "Welcome back." }).waitFor();
      await noOverflow();
      await page.getByRole("link", { name: "Create account" }).click();
      await page.getByRole("heading", { name: "Join the network." }).waitFor();
      await noOverflow();
      assert.equal(await page.getByRole("radio").count(), 5);
      await page
        .getByLabel("Organization name", { exact: true })
        .fill("Test kitchen");
      await page
        .getByLabel("Email address", { exact: true })
        .fill("operator@example.org");
      await page
        .locator(".auth-roles label")
        .filter({ hasText: "Kitchen" })
        .click();
      assert.ok(
        await page
          .getByRole("radio", { name: "Kitchen", exact: true })
          .isChecked(),
      );
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Confirm password", { exact: true }).fill(password);
      await page
        .getByRole("button", { name: "Send verification code" })
        .click();
      await page.getByRole("heading", { name: "Verify your email." }).waitFor();
      await page
        .getByLabel("Verification code", { exact: true })
        .fill("000000");
      await page
        .getByLabel("Registration password", { exact: true })
        .fill(password);
      await page.getByRole("button", { name: "Verify and sign in" }).click();
      await page.getByText(/otp-trace/).waitFor();
      assert.ok(wrong);
      await page
        .getByLabel("Verification code", { exact: true })
        .fill("012345");
      await page.getByRole("button", { name: "Verify and sign in" }).click();
      await page.waitForURL(base + "kitchen/");
      await page.getByText("Recent activity").waitFor();
      await page.getByRole("button", { name: "Open NOVA assistant" }).waitFor();
      await noOverflow();
      assert.ok(
        calls.indexOf("/health") > calls.indexOf("/auth/register/confirm"),
      );
      const storage = await page.evaluate(() => ({
        local: Object.values(localStorage),
        session: Object.values(sessionStorage),
      }));
      assert.ok(!JSON.stringify(storage).includes(token(selected)));
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL(base + "partner-access/");
      await page
        .getByLabel("Username or email", { exact: true })
        .fill("invited@example.org");
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page
        .getByRole("heading", { name: "Set your new password." })
        .waitFor();
      await page.getByLabel("New password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Continue securely" }).click();
      await page
        .getByRole("heading", { name: "Verify your sign-in." })
        .waitFor();
      await page
        .getByLabel("Authenticator code", { exact: true })
        .fill("123456");
      await page.getByRole("button", { name: "Continue securely" }).click();
      await page.waitForURL(base + "volunteer/");
      await page.getByText("Recent activity").waitFor();
      assert.ok(isChallenge);
      assert.deepEqual(errors, []);
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL(base + "partner-access/");
      await page.goto(base + "admin/");
      await page.getByRole("heading", { name: "Welcome back." }).waitFor();
      console.log(
        "Registration, invalid OTP, role routing, MFA chain, logout, protected route",
        width,
        "passed",
      );
      await page.close();
    }
    // Mock deployment never submits real credentials and keeps its original demo selector.
    const preview = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    await preview.route(base + "config.json", r => r.fulfill({json:{mode:"mock",apiUrl:"",novaEnabled:true}}));
    await preview.goto(base + "register/");
    await preview.getByText(/Preview only/).waitFor();
    assert.ok(
      await preview
        .getByRole("button", { name: "Send verification code" })
        .isDisabled(),
    );
    await preview.getByRole("link", { name: "Explore demo" }).click();
    await preview.getByText("Choose a workspace.").waitFor();
    await preview.waitForURL(base+"demo/");
    console.log("Demo preview remains separate from live accounts");
    await preview.close();
  } finally {
    await browser.close();
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
