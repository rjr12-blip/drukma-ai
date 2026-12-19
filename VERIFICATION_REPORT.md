# DRUKMA Integration Verification Report

## Backend CI — passed

Latest successful GitHub Actions run: `49966454240`  
Branch: `feature/drukma-full-personality-test`  
Commit: `a88c1070c1dfd78f732b46c4669964246d9d38bd`

Checks in the CI workflow:

- `npm install --no-audit --no-fund` — passed.
- `npm test` — 5/5 mocked Worker regression tests passed.
- `npm run dry-run:test` — Wrangler 4.174.0 bundle succeeded; no deployment occurred.
- Backend source artifact uploaded successfully.

Mocked Worker regression coverage:

1. Health/root/CORS diagnostics; secret is not exposed.
2. Invalid WebSocket requests rejected before contacting Gemini.
3. Setup pinned to `gemini-4-live` and `AUDIO`; client-supplied model/system prompt/tools cannot override the server prompt; queued PCM is released after setupComplete.
4. Invalid setup and queue overflow close safely.
5. Upstream handshake errors return 502 and redact key-like values from logs.
6. The latest backend also explicitly sets Worker WebSocket `binaryType` to `arraybuffer` before `accept()` and converts a Blob fallback to ArrayBuffer before forwarding. The current regression test asserts the binary type and verifies Blob conversion.

## Frontend local checks — passed

- Inline JavaScript syntax check — passed.
- `assets/pcm-processor.js` syntax check — passed.
- HTML parsing and duplicate-ID check — passed.
- All HTML/CSS asset references resolve — passed.
- All nine original local assets match the original integration ZIP byte-for-byte — passed.
- Frontend API base points to the isolated test Worker — passed.
- CSS `<style>` block SHA-256 matches the original frontend exactly: `d6f91a9434fff1d103cb2a88c32c035a66c62c2fa165cd247521a7d6afab49a6`.
- Markup before the first script is byte-for-byte identical to the original frontend.
- Frontend protocol simulation passed: duplicate connection attempts share one socket; setup frame matches Worker contract; success promotes the socket; early close and timeout clear pending state; recording disconnect stops capture; frames are not silently dropped; PCM JSON envelope is correct.

## Not verified — do not overclaim

- No Cloudflare deployment was made.
- No live Gemini upstream handshake or real audio turn was completed.
- No live EdgeOne page fetch was possible from this execution environment.
- No physical Infinix Android/Chrome microphone, speaker, or Bluetooth route test was completed.
- Current active EdgeOne origin must be confirmed before setting `ALLOWED_ORIGINS`.
- The `My Ashna` identity trigger is phrase-based and model-interpreted, not biometric voice recognition or secure authentication.
- The automatic spoken welcome is source-level and mocked-test verified only; no live Gemini handshake or physical Android audio test was completed.

## Historical failure evidence

Earlier production Worker logs showed `/health` returning 200 while repeated `/ws` requests returned 502. Those logs belong to `drukma-ai-api`, not the isolated `drukma-ai-live-test` Worker. They establish that a health check alone is insufficient; they do not identify the exact upstream cause of those historical 502 responses.

Two previous Cloudflare build attempts failed at `npm install` because the repository had no root `package.json`. The test branch now has a package manifest, lockfile in this source package, explicit test-only scripts, CI regression tests, and a successful dry-run build.

## First-visit welcome update — local checks passed

- Existing first-visit dialog was reused; no new onboarding system or backend endpoint was introduced.
- The approved short greeting is present, including Dzongkha, the any-language invitation, and the welcome line.
- The existing browser-local first-visit gate remains in place, with the current versioned key (`drukma-welcome-seen-v10`) so this revised greeting is shown once to browsers that may have dismissed v8 or v9.
- Added four welcome regression tests: first visit opens; closing stores the flag; returning visit stays hidden; a separate browser with no flag receives its own welcome. Greeting copy assertion also passes.
- The full frontend Node test suite passed: the existing protocol test file plus five welcome checks (6 top-level Node tests total).
- This remains a source-level test only; it does not replace an actual Android browser check.

## Packaging follow-up (2026-12-17)
The prior delivered archive nested the static site under `frontend/`, which could fail when a static host used the repository root as its document root. The corrected full-project archive moves `index.html` and `assets/` to the project root while preserving backend source and tests. It also advances the one-time welcome localStorage key to v10 so previous v8/v9 flags do not hide the revised overlay. Follow-up results: frontend 9/9 passed; backend 5/5 passed; syntax checks and SHA-256 checks passed. Backend tests were run directly with Node 22.16.0; Wrangler installation/dry-run should be run by CI using the pinned Node 22.19.0 runtime.


## Automatic Gemini Live welcome and identity-trigger update

- On a first visit, the existing written welcome card remains unchanged visually. Tapping “Let’s talk” closes the card and starts the spoken welcome through the existing Gemini Live WebSocket session.
- The tap resumes/creates the Web Audio context before the first network await, then waits for the Live setup handshake, sends one `clientContent` text turn with `turnComplete: true`, and waits for the existing streamed PCM playback/turn-completion path.
- The greeting is generated by Gemini Live (`responseModalities: ["AUDIO"]`); no browser `speechSynthesis` fallback is used, and no microphone permission is requested for the opening greeting.
- The “I’d rather write” action and passive dialog dismissal do not start the spoken welcome. Preview mode does not contact Gemini. A failed welcome can be retried through the existing error-recovery control.
- Typed text chat now uses the documented `clientContent` completed-turn envelope rather than `realtimeInput.text`. Microphone audio remains on the existing `realtimeInput.audio` path.
- Server-side personality instructions now use “My Ashna” as the intentional phrase trigger for Rajan's personal recognition and exclusive fictional relationship; ordinary name, developer, creator, boyfriend, or girlfriend claims do not activate it. Other users retain DRUKMA's normal friendly, playful personality. This is not secure speaker authentication.
- New frontend regression coverage checks first-visit click gating, audio-unlock/connect/send/wait ordering, text-turn shape, Preview-mode no-network behavior, and no microphone request. Backend regression coverage asserts the phrase-trigger rules are present in the server-owned prompt.
- These tests do not replace a live upstream Gemini session. The current configured model remains `gemini-4-live`; its availability with the project's actual API key and the deployed test Worker must be verified by a real handshake. No deployment was made.


## Final local verification for this ZIP revision

- Frontend tests: 13/13 passed (`node --test tests/frontend/*.test.mjs`).
- Backend mocked Worker tests: 5/5 passed (`node --test backend/tests/*.test.mjs`).
- Backend Worker source syntax: passed (`node --check backend/src/index.js`).
- PCM AudioWorklet syntax: passed (`node --check assets/pcm-processor.js`).
- Inline frontend JavaScript syntax: passed.
- CSS SHA-256 remains `d6f91a9434fff1d103cb2a88c32c035a66c62c2fa165cd247521a7d6afab49a6`, matching the previous package's recorded stylesheet hash.
- The automatic welcome function contains no `getUserMedia()` or `speechSynthesis` call. Its test verifies audio-context unlock → Live connection → completed `clientContent` turn → wait for model turn completion.
- Wrangler dry-run was not run in this local environment: installed Node is v22.16.0, while the locked Wrangler 4.174.0 requires Node >=22.19.0, and the extracted package does not include installed Wrangler executables. The repository workflow is pinned to Node 22.19.0 and will run the dry-run when the updated source is pushed to that test branch.
- No real Gemini API handshake, spoken response, or physical Android/Chrome playback test was performed. These require the deployed test Worker, valid secret/model access, correct allowed origin, and a real device browser session.


## Re-audit and root-layout integration correction

- Confirmed the package's frontend API base, derived WebSocket route, root Wrangler Worker name, and Worker health service identity all target `drukma-ai-live-test`.
- Promoted the Worker entry point/configuration and pinned package manifest to the project root. This matches Cloudflare Workers Builds' repository-root deployment model while keeping `index.html` and `assets/` at the static-host root.
- Added an automated regression test that fails if the frontend URL, WebSocket route, Wrangler Worker name, or Worker service identity drift apart.
- Added a single root `npm test` command covering both frontend and Worker suites.
- Preserved the existing HTML/CSS, original visual assets, welcome behaviour, audio worklet, and Worker personality logic.
- The current dashboard `ALLOWED_ORIGINS` value was recorded as the Worker URL. That is not the eventual frontend origin. Because the static site is not yet hosted, the correct frontend origin cannot be determined in this archive; it must be set after hosting.
- `APP_ACCESS_PIN` is not referenced by this frontend or Worker source and does not provide authentication.

### Gemini model/API verification

The Worker uses `https://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent`, i.e. the Gemini Developer API. Google's current model documentation identifies `gemini-4-live` as a stable Live API model for the Gemini Developer API (released 2026-12-02); `gemini-3.8-live` is listed for Agent Platform. The previous addendum's uncertainty about whether `gemini-4-live` was a supported Developer API model is superseded by this documentation. A real handshake with the project's key is still required to verify account access, quota, and runtime behaviour.

### Local verification in this re-audit

- Frontend suite: 15 tests passed after adding the endpoint/configuration checks.
- Worker suite: 5 tests passed.
- Worker and audio worklet JavaScript syntax checks passed.
- All package checksums passed after regeneration.
- No Cloudflare deploy, Worker setting change, GitHub commit, or branch update was performed.


## Follow-up source audit — PCM resampling and repository secret hygiene

- A deeper review found that the PCM AudioWorklet resampler could advance beyond a 128-frame browser render quantum and then subtract the unbounded position from the current block length. At common 48 kHz input this reset the resampling phase at every block and generated too many output samples. The processor now clamps consumed input samples to the current joined buffer length and carries the overshoot into the next block.
- Added regression tests for 48 kHz and 44.1 kHz input using 128-frame render blocks, checking output count and sample-position continuity.
- Added a root `.gitignore` covering `node_modules`, Wrangler state, local `.dev.vars*` and `.env*` files, and common build/OS artifacts. This reduces accidental secret commits but does not replace checking Git status before pushing.
- This correction is source-level and simulated at the AudioWorklet algorithm boundary; it is not a physical Android microphone/playback test.


## Final deep-audit verdict — 2026-12-17 revision

### Corrected in this revision
- Fixed the AudioWorklet resampler's render-quantum phase carry and added 44.1 kHz / 48 kHz regression tests.
- Added `.gitignore` protections for local secret files, dependencies, Wrangler state, and build outputs.
- Final direct Node test run: 17 frontend tests and 5 mocked Worker tests passed (22 total). Worker, AudioWorklet, and inline frontend JavaScript syntax checks passed.

### Remaining release blockers / limitations
- The Worker currently relies on an allowlisted `Origin` header only. That is not authentication; non-browser clients can forge it. There is no user authentication, per-user quota, or rate limiting. The public Worker can therefore be abused as a Gemini-key proxy. `APP_ACCESS_PIN` is not read by the source.
- The recorded Cloudflare `ALLOWED_ORIGINS` setting points to the Worker URL, not the future frontend host. `/ws` will reject the real frontend until this is changed to the exact hosted frontend origin.
- No live Cloudflare-to-Gemini handshake, model entitlement/quota check, end-to-end voice exchange, or physical Android microphone/speaker test has been completed.
- `npm ci` could not complete in this audit environment: its Node.js version is 22.16.0, below Wrangler 4.174.0's declared minimum of 22.19.0, and the install timed out. The source-only `node --test` suites ran successfully. A fresh Wrangler dry-run was not completed for this revision.

**Release classification:** source-level test package; suitable for controlled integration testing only after the CORS origin is corrected. Not production-secure and not end-to-end verified.


### Hosting topology clarification
The ZIP is a unified source repository, not a single-origin static+Worker deployment. `wrangler.jsonc` has no `assets` binding and the Worker `/` route returns JSON. Publish `index.html` and `assets/` on the static frontend host, then deploy the Worker API separately. Configure `ALLOWED_ORIGINS` to the exact static frontend origin. The `workers.dev` endpoint is the API, not the website UI.
