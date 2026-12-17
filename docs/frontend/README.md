# Nourvia V2 · API-aligned frontend

The default configuration runs the original local demo. For authenticated operation, see [FRONTEND_INTEGRATION.md](FRONTEND_INTEGRATION.md) and the 25-route [API_COMPATIBILITY_REPORT.md](API_COMPATIBILITY_REPORT.md). The API client has been exercised with intercepted responses. Live Cognito and AWS verification remains outstanding.

A frontend-only food intelligence simulation for AWS Winter Hacks 2026. The public story is independent of the in-memory operational replay shared by six workspaces. Only use fictional information. The application cannot assess food safety.

## Start on Windows

Install Node.js 24 LTS with npm. Extract the ZIP using **Extract All**, open the extracted folder containing this README in File Explorer, right-click an empty area and choose **Open in Terminal**. In PowerShell run the following commands.

```powershell
cd .\apps\web
node --version
npm.cmd ci
npm.cmd run dev
```

Open http://127.0.0.1:3000/ in a browser. If port 3000 is already occupied, use the address printed by Next.js. Stop the server with Ctrl+C. On macOS or Linux run `cd apps/web`, `npm ci`, then `npm run dev`. Installation requires npm registry access. No AWS account or environment file is needed.

## Explore the public simulation

Use **Explore the Ecosystem**, the previous and next buttons, or normal scrolling. In Predict, change the weather to compare estimates. Choose **Skip story** to go directly to the specialist diagram. Select a specialist, benchmark metric, reserve size, receipt or partner category to see how the handoffs work. A 2D control switches from the live scene to its rendered poster. Reduced-motion mode automatically uses the lightweight view.

The fictional River District uses UTC. For the original local fixture set `$env:NEXT_PUBLIC_REGION = "legacy"` before starting Next or building the export. This changes the display region, time zone, menu, donor and UTC clock anchor. The sequence still begins at 20:00 locally. For a new region edit apps/web/lib/region.ts and keep the local start at 20:00.

## Replay the dinner handoff

Keep one tab open. Use the role navigation within the app. Reloading the page or opening another tab starts a fresh replay. **Reset** clears the current run after confirmation.

1. Choose **Launch Interactive Demo → Kitchen** and **Estimate demand**. The 200 registrations produce a simulated 172 diners and a plan of 180 portions. Recording this service is optional. Its leftovers are unrelated to the caterer.
2. Go to **Donor → Use demo QR**. Inspect the prefilled 45 meals, then **Submit for review**. The direct path `/donor/?qr=45` also prefills without committing. Use only non-identifying pictures up to 5 MB.
3. In **Admin**, open **Review batch #45**. Enter a review reason such as “Fictional source and handling log checked”. Keep the 21:15 demo deadline. Click **Approve batch**, **Propose route #45**, then **Reserve & assign V1**. Check that A gets zero, B gets 30 and C gets 15. The clock advances to 20:03.
4. In **Volunteer**, accept as Volunteer 1, enter a trip reason, then **Cancel trip**. At 20:08 the old claim is revoked. In **Admin**, recheck the route and reserve for V2.
5. In **Volunteer**, select Volunteer 2 under Demo identity. Accept and confirm pickup at 20:15. The simulated drive, handoff, drive and handoff take 12, 3, 10 and 3 minutes respectively. Serving and buffer add 25 minutes. Completion at 21:08 leaves seven minutes.
6. In **Shelter**, start with B. Accept the match and confirm receipt at 20:27. Change the identity to C and repeat at 20:43. **Admin** shows 45 delivered meals and two unique receipts. B’s 40 earlier meals and 10 existing reservations belong to the seed balance.
7. In **Recovery**, declare capacity and schedule the separate 8 kg vegetable scrap batch. Record collection, then choose **Confirm recovery receipt**. Check that processed weight is still zero. Confirm processing, then inspect the Admin totals again.

## Try failure cases

- Use **Online** to simulate disconnection. The visible view stays in memory. Choose **Offline** to restore writes when connected.
- Under Donor → Review → Demo controls, enable the screening outage and submit. The batch stays on hold for manual review.
- Edit C’s capacity to zero between the proposal and reservation. The old proposal fails without modifying B. Propose again for a smaller route.
- Try expiry or **Simulate late arrival** before pickup, then recheck the route. A late stop must be dropped. A delay after pickup escalates custody to the reviewer. The simulation ends there for held food. Reset for another run.
- Enter a decline reason, reject recovery material and log disposal instead of processing.

## Verify and export

Run from apps/web with the dev server stopped.

```powershell
npm.cmd run typecheck
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

The build generates `out/` with trailing-slash routes. Serve that directory at the site root with directory indexes enabled. Opening HTML directly from disk will break navigation. Set NEXT_PUBLIC_SITE_URL to the public origin before building for correct social sharing links. No deployment is included.

For the optional browser test, serve the export locally with `py -m http.server 4173 --directory out` if Python is installed. In another terminal in apps/web run the following, adjusting the browser path if needed.

```powershell
$env:CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
node tests/browser.mjs
```

The browser script uses playwright-core and a separately installed Chromium browser. It checks all eight routes at eight widths from 360 to 1920 CSS pixels, then completes the replay. BASE can override the default test URL with a trailing slash. SHOTS can point to an existing directory for screenshots.

## Technology and boundaries

Next.js App Router, React, strict TypeScript, Tailwind CSS, a locally adapted shadcn-style Radix Slot and CVA button, native form controls, Lucide, MapLibre GL JS and Recharts. Three.js and React Three Fiber render the procedural model. Drei provides the camera. GSAP ScrollTrigger connects native scrolling to the chapter timeline, Motion handles workspace transitions, and Radix Dialog manages drawer focus. React Hook Form and Zod support the donor intake. DM Sans and Manrope come from local Fontsource dependencies. Photos are AI-generated for this fictional project. The logo and schematic network are local assets.

The demo supports one active delivery route, one independent recovery lot, two driver identities and a fixed replay date. Locations, collection slots, service estimates, eligibility checks and timing are illustrative. Map pins represent fictional sites against a schematic grid. Mock mode has no real directions, authentication, uploads, notifications, AI calls or backend writes. The manifest and production service worker cache selected public assets only. Offline mode allows inspection of already loaded views, not guaranteed cold starts or offline routing. The demo is neither an authorization boundary nor a safety determination. See FRONTEND_INTEGRATION.md for connection details.


## Additional verification

With the export served on port 4173 and CHROME configured, run `node tests/motion.mjs` for the WebGL chapters and controls, then `node tests/profile.mjs` for the mobile lab profile. Both scripts require a Chromium browser and the motion test requires working WebGL2. On Windows the optional shutter captures use an existing SHOTS directory. Use `$env:MOBILE="1"` for a shorter 360 px replay of tests/browser.mjs. Clear it with `Remove-Item Env:MOBILE` before the full suite.

Review PERFORMANCE_REPORT.md for measurements and caveats. ASSET_LICENSES.md covers supplied art, fonts and source data. The static export is regenerated by the build and excluded from the source ZIP.
