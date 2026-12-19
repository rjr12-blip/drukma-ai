# DRUKMA AI — integrated frontend + Cloudflare Worker test project

This is the **second / active DRUKMA project**. The first project was a draft and is not used as a source for this package. The existing visual interface, nine WebP assets, PCM audio processor, DRUKMA personality, and current welcome experience are preserved.

## 1. Correct project root

The archive is intentionally arranged as one repository root so the static frontend and Cloudflare Worker can be built from the same project:

- `index.html` — complete DRUKMA frontend.
- `assets/` — all nine original WebP visuals plus `pcm-processor.js` (16 kHz PCM resampler with phase-continuity regression tests).
- `.gitignore` — excludes local secrets, dependencies, Wrangler state, and build artifacts.
- `src/index.js` — Cloudflare Worker backend.
- `wrangler.jsonc` — Worker deployment configuration.
- `package.json` / `package-lock.json` — pinned Worker tooling and test scripts.
- `tests/frontend/` — welcome, protocol, endpoint, and asset regression tests.
- `tests/worker.test.mjs` — mocked Worker regression tests.
- `.github/workflows/validate-test-worker.yml` — root-level CI workflow.

Do not upload only `index.html`; keep `assets/` beside it. The repository root can be used as the static site's document root. **The frontend and Worker are still two separate deployments:** publish `index.html` plus `assets/` to your static host, and deploy `src/index.js` with `wrangler.jsonc` as the Cloudflare Worker API. The Worker does not currently have a Cloudflare Static Assets binding; its `/` route returns a small JSON status response, not the HTML app. Do not expect the `workers.dev` URL itself to display the DRUKMA interface.

## 2. Frontend ↔ backend endpoint (verified in this package)

The active test Worker origin is:

`https://drukma-ai-live-test.rajensubba559.workers.dev`

The frontend's `API_BASE` points to that exact origin. The frontend derives the WebSocket endpoint as `wss://drukma-ai-live-test.rajensubba559.workers.dev/ws` and checks `GET https://drukma-ai-live-test.rajensubba559.workers.dev/health`. The root `wrangler.jsonc` names the Worker `drukma-ai-live-test` and loads `src/index.js`. Do not replace these with the old draft/production Worker URL `drukma-ai-api`.

The frontend protocol and Worker are aligned: the first WebSocket text frame is the server-sanitized `setup` message; typed turns use completed `clientContent`; microphone input uses 16 kHz mono PCM via `realtimeInput.audio`; Gemini audio is forwarded to the existing browser PCM playback pipeline.

## 3. Welcome experience

The welcome is an overlay inside the main DRUKMA interface, not a separate landing page. The versioned browser key is `drukma-welcome-seen-v10`. On the first visit, tapping **“Let’s talk”** resumes the audio context, opens the existing Gemini Live session, sends a short completed text turn, and plays Gemini's returned audio through the existing PCM pipeline. It does not request microphone access or use browser speech synthesis. **“I’d rather write”** opens the text composer without starting voice. Passive backdrop/Escape dismissal does not start voice. A failed welcome has a retry action.

To see the welcome again during testing, clear this site's local storage or use a fresh browser profile.

## 4. Cloudflare settings — important before hosting

Required on the `drukma-ai-live-test` Worker:

- `GEMINI_API_KEY` — Cloudflare **secret**, never put it in this ZIP, frontend, or GitHub.
- `ALLOWED_ORIGINS` — exact origin of the hosted frontend, for example `https://your-site.example`, with no path and no trailing slash.

**Known dashboard issue:** the currently recorded `ALLOWED_ORIGINS` value is the Worker URL itself. That is not the frontend's origin and will cause `/ws` to reject a browser connection from the hosted site. The frontend has not yet been hosted, so its final origin is not known; do not guess or substitute an old EdgeOne preview URL. After hosting, copy the exact origin shown in the browser address bar and replace the `ALLOWED_ORIGINS` value with it. The Worker `/health` response exposes only whether the requesting origin is configured; it never reveals the Gemini key.

The dashboard also contains `APP_ACCESS_PIN`, but the current frontend and Worker source do not read or enforce it. It is **not authentication** and does not protect the app. Do not rely on it as a security control; review/remove it separately only after confirming no other deployed code uses it.

## 5. Test and deploy the isolated test Worker

Use Node.js 22.19.0 or newer. From the project root:

```sh
npm ci
npm test
npm run dry-run:test
```

Only when intentionally deploying the test Worker:

```sh
npm run deploy:test
```

This config targets only `drukma-ai-live-test`. Do not change it to `drukma-ai-api`, do not merge it into `main` without reviewing the target, and do not deploy production as part of this package. The CI workflow runs tests and a dry run; it does not deploy.

## 6. Verification limits

Local automated tests validate source-level integration, PCM resampler continuity at 44.1/48 kHz, and mocked Worker behaviour (22 tests in this revision). They do **not** prove a live Gemini handshake, the actual Cloudflare secret's validity/quota, the hosted frontend's CORS origin, or real Android microphone/speaker playback. Those require the hosted frontend and deployed test Worker. No Cloudflare setting or deployment was changed while preparing this archive.

The Worker uses the Gemini Developer API `BidiGenerateContent` endpoint and pins `gemini-4-live`. Google's current model documentation lists `gemini-4-live` as stable for the Gemini Developer API; `gemini-3.8-live` is the corresponding Agent Platform model. This validates the model identifier/API pairing, not the availability of this particular API key or a successful live handshake.

The “My Ashna” trigger is conversational phrase-based recognition, not biometric speaker verification or secure authentication. The test Worker has no user authentication or per-user rate limiting. Its `Origin` allowlist is only a browser-origin check, not authentication: a custom client can forge an `Origin` header. Anyone able to reach the public Worker can potentially use it as a proxy against the configured Gemini key. Do not expose this Worker for unrestricted public use until real authentication and rate limiting (or an equivalent Cloudflare Access policy) are implemented. `APP_ACCESS_PIN` is currently unused and does not protect it.
