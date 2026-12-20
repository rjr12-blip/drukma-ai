# DRUKMA audit addendum — 2026-12-17

This addendum records a second-pass audit of the welcome-update package, a byte-level comparison with the previous package, a limited review of recent GitHub commits, and the checks that could and could not be rerun in this environment.

## 1. Confirmed package integrity and preservation

- The delivered ZIP opens successfully; `unzip -t` reports no errors.
- Every file listed in `SHA256SUMS.txt` passed checksum validation before this addendum was added. The checksum manifest has now been regenerated to include this addendum.
- Compared with the earlier `DRUKMA_Complete_Integration_Test_Package.zip`:
  - The entire CSS `<style>` block is byte-for-byte identical.
  - All nine WebP visual assets are byte-for-byte identical.
  - `frontend/assets/pcm-processor.js` is byte-for-byte identical.
  - `backend/src/index.js` and `backend/tests/worker.test.mjs` are byte-for-byte identical.
  - The original first-visit HTML update changed the welcome-dialog copy and advanced the key from v8 to v9; the later root-ready package advanced it again to v10.
- HTML parsing found 39 static IDs and no duplicate IDs. A text-only regex scan can produce a false duplicate for `emptyMessage` because the same ID is also present inside a JavaScript template string used to create a later DOM element; that generated element is not part of the initial static DOM.
- All nine WebP files were opened and inspected as a contact sheet. The expected portrait, scene/environment, and listening/thinking/speaking/voice-state images are present.

## 2. Welcome-dialog behaviour

Current implementation:

- `initialize()` calls `openWelcome()` after the DOM elements have been declared.
- The historical v9 revision of `openWelcome()` read `localStorage['drukma-welcome-seen-v9']`; the delivered root-ready package now uses v10. If the value is `1`, it leaves the dialog hidden; otherwise it displays the dialog and focuses the primary action.
- `closeWelcome()` hides the dialog and stores `1` in that key.
- The primary “Let’s talk” button, “I’d rather write” button, backdrop dismissal, and Escape dismissal all use the close path. The text option then opens the text composer.
- The v9 key originally allowed users who dismissed v8 to see the revised welcome; the final root-ready package uses v10 so v8 and v9 flags both no longer suppress it.
- If localStorage is blocked or unavailable, the exception is caught; the dialog remains usable, but it may reappear on later visits because persistence is unavailable.
- Persistence is per browser profile and site origin, not account-wide. Clearing site data or using another browser/device causes the welcome to appear again.

Regression checks passed: first visit displays; dismissal stores the flag; return visit remains hidden; another clean browser context displays; the v8 flag does not suppress v9; the expected greeting copy is present.

## 3. Frontend/backend regression checks

Re-run during this audit:

- Frontend Node test suite: 6/6 top-level tests passed. The protocol test file includes checks for shared pending WebSocket connection, setup frame shape, successful setup promotion, early-close and timeout cleanup, stopping microphone capture after disconnect, no silent PCM frame loss, and PCM envelope shape.
- Backend Node test suite: 5/5 tests passed. These are mocked Worker tests for health/CORS diagnostics, invalid WebSocket rejection, setup pinning/sanitization and queue release, invalid setup/queue overflow, and upstream handshake error redaction.
- Inline frontend JavaScript syntax and PCM AudioWorklet syntax checks passed.
- CSS hash matches the previous package exactly.
- Static HTML parse found no duplicate IDs.
- All nine image assets and the PCM processor are present; all package checksums passed.

These checks do not establish that a live Gemini session works. The backend tests mock the upstream provider; they do not make a real Gemini WebSocket request.

## 4. Recent GitHub commit issues reviewed (limited, not a complete repository-history audit)

Recent visible commits in `rjr12-blip/drukma-ai` show these implementation problems and fixes:

- Initial Worker commit documented `gemini-3.8-live` as the published Live model fallback and explicitly described `gemini-4-live` as not then published. A later commit (`a9559ac`, “Use exact Gemini Live WebSocket implementation”) removed that configurable documented fallback and hardcoded `gemini-4-live`. The current Worker still hardcodes `gemini-4-live`.
- The initial upstream URL used `wss://` in the Cloudflare Worker `fetch()` call; commit `daf9b42` changed it to `https://`, which is the Worker-side WebSocket upgrade request pattern used by the current source.
- WebSocket lifecycle handling was refined: allow-half-open close handling, legal close-code preservation, setup timeout, upstream handshake timeout, idle-client setup timeout, session warning/refresh deadline, and diagnostic logging were added in later commits.
- CORS handling was aligned across health and Worker routes; `keep_vars: true` was added to preserve dashboard-managed Worker variables during deployment.
- A diagnostic redaction regex was initially committed with an incorrect whitespace escape and corrected in commit `704e17c`.
- These are fixes visible in the recent commit history. This is not a line-by-line review of every historical commit, branch, or production deployment.

## 5. Important unresolved integration risks

### A. Gemini model availability — must be verified before live voice is considered ready

The current backend hardcodes `LIVE_MODEL = 'gemini-4-live'`. The current public Google Cloud Gemini Live model overview lists `gemini-3.8-live` and `gemini-live-2.5-flash-native-audio` among supported Live models; it does not list `gemini-4-live` in that supported-model table. There are recent Google AI Developers Forum reports discussing use of `gemini-4-live`, so this evidence is not enough to declare the ID invalid. However, the exact model's availability for this project's API key and endpoint has not been confirmed by a real upstream handshake. The mocked tests only assert the configured model string. Do not treat the model as live-verified until a real test Worker connects successfully with the project's key.

### B. Identity trigger status — historical note superseded

At the time of the original audit, the backend prompt required a trusted speaker-verification result that the frontend did not supply. The later identity-trigger update replaces that impossible requirement with the agreed “My Ashna” phrase-based conversational trigger. This is model-interpreted phrase recognition only; it is not biometric speaker verification or secure authentication. The `voice-identity.webp` graphic remains a visual asset, not speaker authentication.

### C. Public test Worker hardening

The package documentation correctly notes that origin allowlisting is not authentication and the test Worker has no user authentication or per-user rate limiting. Do not treat it as a hardened public production service.

### D. Runtime verification still outstanding

- No deployment was made to Cloudflare or EdgeOne during this audit.
- No live Gemini handshake or audio turn was completed.
- No physical Android/Chrome microphone, speaker, Bluetooth, or permission test was completed.
- A headless Chromium screenshot attempt timed out in this environment; no browser-rendered screenshot is being represented as verified.
- `npm ci` did not complete in this environment. The available Node runtime is v22.16.0, while the locked Wrangler 4.174.0 dependency declares Node >=22.19.0. The install timed out after reporting engine warnings, so a fresh Wrangler dry-run could not be rerun here. The previously recorded GitHub Actions run did pass its Worker dry-run, but that does not prove a live provider connection.

## 6. Historical operational failures already recorded

- Production Worker logs previously showed `/health` returning 200 while `/ws` returned 502. This proves a health endpoint alone is insufficient; the exact upstream cause was not established.
- Earlier Cloudflare build attempts failed because the repository root lacked a `package.json`. The current test-source package includes a backend `package.json`, lockfile, tests, and a test-only Wrangler configuration.
- Frontend integration repairs include decoding supported WebSocket message payload forms, sharing pending connection attempts, cleaning pending socket state after timeout/early close, guarding actions during microphone startup, stopping microphone capture after unexpected disconnect, and reporting interrupted audio instead of silently losing frames.

## 7. Release recommendation

The welcome-message source implementation and regression tests are in good shape. The CSS and visual assets are preserved. However, the full DRUKMA voice integration is **not yet runtime-verified**. Before calling this release complete, confirm the Gemini model/key handshake on the isolated test Worker, confirm the exact current EdgeOne origin in `ALLOWED_ORIGINS`, and test the welcome dialog plus microphone/speaker flow on the actual Android device. Do not deploy this package to the production Worker as part of this audit.


## 8. Packaging correction applied in the final full-project ZIP

A final repository-layout review found that the supplied workflow was nested at `backend/.github/workflows/`. GitHub Actions only discovers workflows under the repository-root `.github/workflows/` directory, so the nested workflow would not run when this package is uploaded as the repository root. The final package moves it to `.github/workflows/validate-test-worker.yml`, sets backend working directories explicitly, uses `npm ci` against the committed lockfile, pins Node.js 22.19.0 to satisfy the locked Wrangler engine requirement, and keeps the Wrangler command in dry-run mode. This changes CI packaging only; it does not change frontend runtime code, backend Worker logic, styling, audio processing, or visual assets.

The final ZIP is a complete source package for controlled test deployment. It does not include secrets, does not deploy anything, and does not claim production/live Gemini verification.

## Packaging defect found and corrected — 2026-12-17 follow-up

A user-side manual test exposed a deployment-layout ambiguity in the previously delivered ZIP. The prior archive contained `frontend/index.html` and `frontend/assets/`, while static hosts commonly serve the repository root. If the host root was left at the project root rather than explicitly set to `frontend/`, the site entry point and relative image URLs would not resolve. The nine WebP files were present in that archive; they had not been deleted. The package layout was nevertheless unsuitable for a default root deployment and the previous delivery should not have been described as ready without making this explicit.

The corrected archive now places `index.html` and `assets/` at the project root, alongside `backend/`, `tests/`, and `.github/workflows/`. This makes the default static-host root contain the HTML entry point and all referenced assets together. All nine original WebP assets were opened/decoded and visually inspected as a contact sheet; the PCM processor is also retained.

A second first-visit issue was identified: the one-time welcome uses browser local storage. A browser that had already stored the v9 flag could suppress the greeting during manual testing. The corrected frontend advances the key to `drukma-welcome-seen-v10`; v8/v9 flags no longer suppress this revision. The welcome remains a modal overlay over the main interface and is invoked by `initialize()`.

Follow-up automated verification: 9 frontend tests passed (including asset existence/path and welcome initialization), 5 backend tests passed, JavaScript syntax checks passed, and all generated package checksums passed. The test runner environment had Node 22.16.0, below the project's declared Wrangler engine requirement of 22.19.0; direct native Node test execution succeeded, but `npm ci` was not completed in this environment. The GitHub workflow pins Node 22.19.0 and runs the dependency install and Wrangler dry-run in CI. No live deployment was performed.


## Follow-up integration: automatic first spoken welcome and identity trigger

The first-run written welcome card now has an explicit voice-start path. The primary “Let’s talk” button calls `startWelcomeVoice()`. That function resumes the Web Audio context in the tap handler's activation chain, opens the existing Gemini Live session, sends a completed `clientContent` text turn, and waits for the normal streamed audio and turn-completion lifecycle. The audio is Gemini-generated and uses the same PCM playback pipeline as later responses. It does not call `getUserMedia()` or browser speech synthesis. The text-only action and passive dismissals do not trigger the voice welcome.

Typed text turns now use `clientContent.turns` with `turnComplete: true`, which Google documents as the incremental conversation-content mechanism for text input. Microphone audio continues to use `realtimeInput.audio`.

The Worker-owned system instruction has also been updated: “My Ashna” is the only intentional phrase trigger for Rajan's session-scoped personal recognition and exclusive fictional relationship. A speaker's name, developer/creator claim, or relationship claim is not accepted as identity proof. DRUKMA's normal friendly and expressive personality remains available to other users, without making them Rajan's romantic partner. This is a prompt-level phrase trigger, not biometric recognition or security authentication.

Regression tests cover the welcome click path and message envelope, but no real Gemini handshake or Android speaker test was possible without the live Worker secret and device session. The configured `gemini-4-live` model string is deliberately unchanged; availability for the project's key remains unverified.


## 9. Superseding model/API documentation check and integration packaging

The earlier paragraph stating that `gemini-4-live` was not listed in the public supported-model table is superseded by current Google documentation. The current supported-model matrix lists `gemini-4-live` as Stable for the Gemini Developer API (release date 2026-12-02) and `gemini-3.8-live` for Agent Platform. This project's upstream endpoint is the Gemini Developer API `generativelanguage.googleapis.com/.../BidiGenerateContent`, so `gemini-4-live` is the correct model/API pairing. This does not prove that the project's particular key has access or quota; only a live handshake can prove that.

The integrated archive now uses a single root layout: `index.html`, `assets/`, `src/index.js`, `wrangler.jsonc`, `package.json`, tests, and root GitHub workflow. This avoids splitting the static host root from the Worker build root. The frontend API base and derived `/ws` endpoint are checked against the Worker name and health identity by a new regression test.

The Cloudflare dashboard's recorded `ALLOWED_ORIGINS` value is the Worker origin, not the frontend origin. The frontend is not yet hosted, so no correct replacement value is known. Set it to the exact static-site origin only after hosting; do not use a historical preview URL by assumption. `APP_ACCESS_PIN` is not consumed by the current source and must not be considered an authentication control.


## Follow-up source audit — PCM resampling and repository secret hygiene

- A deeper review found that the PCM AudioWorklet resampler could advance beyond a 128-frame browser render quantum and then subtract the unbounded position from the current block length. At common 48 kHz input this reset the resampling phase at every block and generated too many output samples. The processor now clamps consumed input samples to the current joined buffer length and carries the overshoot into the next block.
- Added regression tests for 48 kHz and 44.1 kHz input using 128-frame render blocks, checking output count and sample-position continuity.
- Added a root `.gitignore` covering `node_modules`, Wrangler state, local `.dev.vars*` and `.env*` files, and common build/OS artifacts. This reduces accidental secret commits but does not replace checking Git status before pushing.
- This correction is source-level and simulated at the AudioWorklet algorithm boundary; it is not a physical Android microphone/playback test.


## Security clarification from final deep audit

The `/ws` route checks `Origin` against `ALLOWED_ORIGINS`, but this must not be described as authentication. Browser JavaScript cannot freely set the `Origin` header, which helps reject ordinary cross-site browser requests; custom HTTP/WebSocket clients can send a forged header. Because the Worker holds the Gemini API key and has no authentication, per-user quota, or rate limiting, a reachable public Worker is potentially an unauthenticated Gemini usage proxy. The dashboard's `APP_ACCESS_PIN` secret is not referenced in source and provides no protection. Before unrestricted public exposure, add a real user-authentication mechanism and rate limiting, or place the Worker behind a suitable Cloudflare Access policy.

The final audit also corrected the PCM resampler's phase carry, added 44.1/48 kHz regression tests, and added `.gitignore` rules for local secrets. Current revision tests: 17 frontend + 5 mocked Worker = 22 passing. Live Gemini and Android runtime verification remain outstanding.


### Hosting topology clarification
The ZIP is a unified source repository, not a single-origin static+Worker deployment. `wrangler.jsonc` has no `assets` binding and the Worker `/` route returns JSON. Publish `index.html` and `assets/` on the static frontend host, then deploy the Worker API separately. Configure `ALLOWED_ORIGINS` to the exact static frontend origin. The `workers.dev` endpoint is the API, not the website UI.
