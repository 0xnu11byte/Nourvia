# Nourvia V2 performance and verification

## Test conditions

Linux x86-64 sandbox, Node 24.24.0, npm 11.21.3, Next.js 16.5.3 using webpack, headless Chromium 158 with software WebGL via SwiftShader. The exported files were served at the site root by Python's static HTTP server over loopback. No AWS calls, real traffic, CDN or production compression were involved.

The mobile lab profile in apps/web/tests/profile.mjs uses a 390 × 844 CSS viewport, disables the browser cache, blocks service workers, applies 2× CPU slowdown and requests 40 ms latency, 10 Mbps download and 4 Mbps upload through Chromium DevTools Protocol. It samples the landing page 5.5 seconds after load. LCP is the latest observed candidate. The shift value sums layout shifts without recent input, a conservative proxy rather than the full session-window algorithm. The JavaScript count sums encoded response bodies with .js in the resource name, including asynchronously loaded scripts. These are single-run lab observations.

## Baseline investigation

The submitted archive matched the prior build. All eight pages and the original replay were rerun before replacing the visual layer. The original export occupied about 3.7 MiB on disk. Its mobile lab trace showed LCP at 780 ms, shift sum 0.00006, three font requests and 516,419 bytes of script responses. The two observed long tasks took 195 ms and 148 ms.

The old mock API inserted 180 ms waits even for local lookups. The original map effect destroyed and rebuilt the instance when its route or zone changed. The marketing hero delivered a 141 KB handoff image. Dashboard navigation, map controls and the forecast empty state used the same visual emphasis. No hydration exception was observed in the original browser replay.

## Design and performance decisions

- The headline, navigation, story text and calls to action render independently of WebGL. The matching 102 KB transparent WebP is the initial scene. The browser imports the 3D chunk only after a capability and motion check. Loading the interactive scene increases total JavaScript compared with the old photographic page.
- One orthographic scene uses instanced geometry, shared shapes, a bounded pixel ratio and demand rendering. ScrollTrigger updates a mutable timeline. React state changes at chapter boundaries. The camera and route updates use the render loop. The scene stops requesting frames after settling and when offscreen or hidden. Slow frames trigger reduced resolution. Mobile omits dynamic shadows. Context loss returns to the illustrated fallback.
- Reduced motion, data saver, low reported memory or missing WebGL2 select the poster with HTML controls. The benchmark uses CSS bars. Recharts loads with the kitchen chart. MapLibre loads on the Admin and Volunteer routes, with a locally generated 245 KB fictional city image and a GeoJSON route. The map instance survives the ten-second read timer. Route cleanup now checks that its map still exists.
- No timer was retained for fake API latency. The 10-second administrative read is simulated, stops offline and cleans up on unmount. Service worker storage is allowlisted to the public shell. Demo data lives in the tab only.
- The static export does not contain node_modules. The package archive excludes the generated export and caches. Production hosting should use HTTPS, compression and immutable caching for hashed assets only.

## Reproduction and limits

Use the README commands in a clean extraction. With the production export on port 4173 and CHROME set, run the three browser scripts separately. tests/browser.mjs checks document width under reduced motion and exercises the role replay. tests/motion.mjs uses a 1366 × 768 viewport with WebGL and exercises the chapters, weather input, specialist selection, metric comparison, reserve and partner tabs. tests/profile.mjs adds two interactions after the load sample.

No field data, physical Android GPU results, installation on a physical phone, cross-browser matrix, exhaustive memory-leak analysis or formal accessibility audit was obtained. Event Timing samples cannot establish field INP. A software renderer cannot establish 60 FPS on desktop hardware or 30 FPS on a mid-range phone. Recheck those targets on intended devices. The detailed 3D experience remains the largest additional cost. The poster path keeps the narrative usable without it.

## Clean copy results

Extracted the source ZIP to a new directory. npm ci resolved 524 packages in 11 seconds. The inherited ESLint 9 package produced an end-of-support warning. npm also reported its install-script notice for esbuild. Neither blocked execution. The first plain Next development launch hit an OS network-interface enumeration restriction in the sandbox. The packaged dev script now binds explicitly to 127.0.0.1. The clean start returned HTTP 200 for the landing page. For LAN testing use a suitable explicit host in a trusted environment.

Lint and strict type checking passed. Ten automated state tests passed, including two separate delivery receipts, expired and revoked claims, stale requests, partial custody, missing evidence, idempotency, zero leftovers and recovery gating. Webpack reported compilation in 17.8 seconds and type checking in 5.0 seconds. All eight user-facing routes exported to disk. The clean export used about 5.1 MiB. The largest raw async chunk was about 1.04 MB for mapping. Three additional large chunks were about 445 KB, 386 KB and 368 KB. The build is served from out/ and does not require a Next server.

The exported browser replay passed. The 64 route/viewport combinations used 360 × 800, 390 × 844, 430 × 932, 768 × 1024, 1024 × 768, 1366 × 768, 1440 × 900 and 1920 × 1080. None exceeded the viewport width. The replay exercised invalid image bytes, QR prefill, reviewer approval, map/list switching, fit, cancellation, reallocation, offline write protection, pickup, both receipts and independent recovery. Browser assertions checked 45 meals, two receipts, 8 kg processed and no remaining held batches. Additional manual-script checks covered kitchen handoff, shelter request creation and drawer dismissal, recovery rejection and disposal, and switching the real-time view to 2D.

With software rendering, one short 390 × 844 sample during the transition to Predict yielded about 25.3 requestAnimationFrame callbacks per second over approximately 1.45 seconds. This is a scheduling proxy, not a measurement of unique presented frames. It is below the mobile target in this environment. The automatic resolution reduction and 2D mode are available for slower devices.

## Clean export trace

The WebGL motion script passed through the overview, seven chapters and final pullback. It verified the rainy forecast of 162 and the interactive technology, benchmark and partner controls.

| Mobile lab observation | Original | V2 |
| --- | ---: | ---: |
| LCP candidate | 780 ms | 540 ms |
| Layout shift sum | 0.00006 | 0.00143 |
| Script response bytes in sample | 516,419 | 1,566,825 |
| Font requests | 3 | 2 |
| Long tasks | 2 | 14 |
| Longest observed task | 195 ms | 308 ms |

Event Timing entries for the chapter and weather clicks were 16, 16, 16, 40, 40 and 40 ms. Multiple events can belong to one interaction. In this trace the early text and poster rendered within the LCP budget, while loading the 3D runtime increased total work and peak blocking. Avoid inferring an overall speedup from the single LCP sample. Use the lightweight mode for demonstrations on constrained machines.

## API-aligned build · 17 December 2026

The figures above are historical. A fresh comparison used three samples of the supplied V2 production export and three samples of the final API-aligned export in the same lab. The profile measures the public landing route. Actual Cognito, S3 and backend latency were not measured.

| Mobile metric | Supplied V2 | API-aligned |
| --- | ---: | ---: |
| LCP, all runs in ms | 512, 508, 512 | 516, 564, 508 |
| Median LCP | 512 ms | 516 ms |
| Median shift sum | 0.00164 | 0.00143 |
| Sampled script bytes | 1,566,774 | 1,576,910 |
| Font requests | 2 | 2 |
| Median count of long tasks | 16 | 14 |
| Longest tasks across the three runs | 219, 203, 221 ms | 288, 255, 228 ms |
| Largest sampled interaction durations | 40, 48, 48 ms | 48, 32, 32 ms |

Median LCP differed by 4 ms. Sampled JavaScript increased by 10,136 bytes, about 0.65%. The median longest task increased by 36 ms. Software WebGL startup remains a source of main-thread delay. These small samples do not establish real-device frame rates or field INP. The landing page skips configuration reads until a workspace opens. Amplify, API panels and validators load separately from the cinematic route. The 3D assets, scene code and animation settings are unchanged.

The production browser test covers eight routes at eight sizes, the 45-meal reassignment and delivery replay and the separate 8 kg recovery sequence. The motion test exercises navigation through the WebGL chapters. Authenticated-mode browser tests use network interception on a 390 × 844 viewport.
