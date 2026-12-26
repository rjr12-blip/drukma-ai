# DRUKMA — Developer guide

This document contains the implementation and operational notes that intentionally do not belong in the product-facing README.

> **Scope:** These instructions describe the repository as currently configured. They do not guarantee that a provider account has access to Gemini Live, that a remote Worker is deployed, or that live audio works on every device.

## 1. Project layout

| Path | Responsibility |
|---|---|
| <code>index.html</code> | Browser interface, styling and client-side application logic. |
| <code>src/index.js</code> | Cloudflare Worker and Gemini Live WebSocket gateway. |
| <code>assets/</code> | Artwork, demonstration video and audio worklet asset. |
| <code>tests/frontend/</code> | Frontend regression tests. |
| <code>tests/worker.test.mjs</code> | Worker tests with mocked upstream behaviour. |
| <code>.env.example</code> | Safe local configuration template. |
| <code>wrangler.jsonc</code> | Wrangler Worker configuration. |
| <code>.github/workflows/validate-test-worker.yml</code> | GitHub Actions validation workflow. |

The frontend and Worker are separate deployment targets. GitHub Pages can host the static browser experience; it does not execute the Worker.

## 2. Requirements

- Node.js 22.19.0 or newer.
- npm.
- A Gemini API key with access to the configured Live API model.
- A Cloudflare account for remote Worker deployment.
- A modern browser with microphone permission and Web Audio support for voice interaction.

Install the locked dependency versions:

~~~bash
npm ci
~~~

The project uses Wrangler 4.174.0 as its development dependency.

## 3. Local configuration

Copy the example environment file:

~~~bash
cp .env.example .dev.vars
~~~

Set the values in <code>.dev.vars</code>:

~~~dotenv
GEMINI_API_KEY=your_real_gemini_api_key
ALLOWED_ORIGINS=http://localhost:8080
~~~

### Environment variables

| Variable | Purpose |
|---|---|
| <code>GEMINI_API_KEY</code> | Secret used by the Worker to authenticate with Gemini. |
| <code>ALLOWED_ORIGINS</code> | Comma-separated list of exact browser origins allowed by the Worker. |

Origin values should contain only the scheme, host and optional port. Do not include a page path such as <code>/index.html</code> or a trailing slash.

Examples:

- Local: <code>http://localhost:8080</code>
- GitHub Pages: <code>https://rjr12-blip.github.io</code>

Keep <code>.dev.vars</code> private. The repository's ignore rules are intended to prevent local secret files from being committed. Never put a real key in <code>index.html</code>, screenshots, issues or commit history.

## 4. Run the frontend and Worker locally

Start the Worker in the first terminal:

~~~bash
npm run dev:test
~~~

Serve the frontend from the repository root in a second terminal:

~~~bash
python -m http.server 8080
~~~

Open <code>http://localhost:8080</code> in a browser and grant microphone permission.

The browser origin must exactly match an entry in <code>ALLOWED_ORIGINS</code>. If the hostname or port changes, update the allowlist and restart the Worker.

Use a secure browser context for microphone access. Modern browsers treat localhost as a secure context. If permission is denied, inspect the browser's site permissions and the operating system's microphone permission.

## 5. Worker configuration and deployment

The current <code>wrangler.jsonc</code> configuration is:

| Setting | Current value |
|---|---|
| Worker name | <code>drukma-ai-live-test</code> |
| Entry point | <code>src/index.js</code> |
| Compatibility date | <code>2026-12-13</code> |
| Workers.dev | Enabled |

### Configure Cloudflare

In the Cloudflare dashboard, open the Worker named <code>drukma-ai-live-test</code> and configure:

- <code>GEMINI_API_KEY</code> as a **secret**.
- <code>ALLOWED_ORIGINS</code> as a variable containing the exact frontend origin(s).

The current frontend configuration points to:

- HTTPS base: <code>https://drukma-ai-live-test.rajensubba559.workers.dev</code>
- WebSocket: <code>wss://drukma-ai-live-test.rajensubba559.workers.dev/ws</code>

These are configuration values found in the repository, not confirmation that the remote service is currently deployed or healthy. Verify the Worker and its environment before relying on live operation.

If the frontend is served from GitHub Pages, add <code>https://rjr12-blip.github.io</code> to <code>ALLOWED_ORIGINS</code>. Cloudflare's environment configuration is separate from GitHub Pages settings.

### Deployment commands

~~~bash
# Bundle the Worker without deploying
npm run dry-run:test

# Deploy the Worker configured in wrangler.jsonc
npm run deploy:test
~~~

Both commands target the test Worker named in <code>wrangler.jsonc</code>. Review the target before deploying. This does not publish the static frontend.

## 6. Useful scripts

| Command | Purpose |
|---|---|
| <code>npm test</code> | Run frontend and Worker regression tests. |
| <code>npm run test:frontend</code> | Run frontend tests only. |
| <code>npm run test:worker</code> | Run Worker tests only. |
| <code>npm run dry-run:test</code> | Bundle the Worker without deploying. |
| <code>npm run dev:test</code> | Start local Worker development. |
| <code>npm run deploy:test</code> | Deploy the configured test Worker. |

## 7. Audio and live-session implementation

The current browser audio pipeline uses:

- Microphone capture through MediaDevices / <code>getUserMedia</code>.
- Audio processing through the Web Audio API and AudioWorklet, with a ScriptProcessor fallback in the frontend.
- Microphone audio prepared as **16 kHz mono PCM**.
- A browser-to-Worker WebSocket connection at <code>/ws</code>.
- A Worker-to-Gemini Live WebSocket connection.
- Returned audio handled as **24 kHz PCM** for browser playback.

PCM (pulse-code modulation) is a digital representation of audio samples. These rates describe the current implementation; actual behaviour can vary with browser and device audio pipelines.

### Session behaviour

The Worker currently:

1. Validates the WebSocket upgrade and checks the request Origin against <code>ALLOWED_ORIGINS</code>.
2. Checks that <code>GEMINI_API_KEY</code> is configured.
3. Opens the upstream Gemini Live WebSocket.
4. Accepts the initial client setup message and constructs a controlled provider setup containing the configured model and system instruction.
5. Queues a limited number of client messages until Gemini reports setup completion.
6. Relays conversation events in both directions.
7. Sends a session warning at approximately **8 minutes 30 seconds** and enforces a maximum connection duration of approximately **9 minutes 30 seconds**.

Those session timers are project-level safeguards in the current Worker implementation. They are not general statements about Gemini's universal session limits.

Session resumption is attempted when a provider resumption handle is supplied. It does not create a durable personal memory store or guarantee recovery of an interrupted conversation.

## 8. Tests and continuous integration

Run the full test suite:

~~~bash
npm test
~~~

The tests are divided into frontend regression tests and Worker tests. The GitHub Actions workflow at <code>.github/workflows/validate-test-worker.yml</code> runs on pushes and pull requests targeting <code>main</code>, and can also be started manually.

The workflow:

1. Checks out the repository.
2. Sets up Node.js 22.19.0.
3. Installs dependencies with <code>npm ci --no-audit --no-fund</code>.
4. Runs <code>npm test</code>.
5. Runs <code>npm run dry-run:test</code>.

The Worker tests mock upstream provider behaviour. Passing tests establish regression coverage for the tested code paths; they do **not** prove live Gemini access, deployed Cloudflare configuration, real microphone capture, speaker playback or end-to-end performance on a physical Android device.

## 9. Security and privacy notes

- **Provider credentials:** store the Gemini key as a Cloudflare Worker secret or in local <code>.dev.vars</code>. Never expose it to frontend JavaScript.
- **Origin checks are not authentication:** a browser-origin allowlist is a useful restriction for normal browser requests, but a custom client can forge an Origin header. Do not treat it as identity verification.
- **No user accounts:** the current project does not implement user login or per-user identity.
- **No per-user rate limits:** the current Worker does not provide per-user quotas or rate limiting. Add authentication, abuse controls and appropriate limits before opening the service to unrestricted public use.
- **No durable personal conversation history:** provider session context and resumption are not equivalent to a persistent memory database.
- **Identity phrase:** “My Ashna” is a conversational trigger in the system instruction. It is not speaker recognition, biometric verification or secure authentication.
- **System instruction:** it guides model behaviour but does not train or fine-tune the underlying foundation model.
- **Provider dependency:** the Worker is configured for <code>gemini-4-live</code>. Availability and access depend on the provider and the account's current entitlement and limits.
- **Session limits:** the Worker closes long-running sessions according to its own configured timers.

If a secret is committed or exposed, rotate it immediately. Removing it from the latest version of a file does not make the exposed credential safe; it may remain in Git history or copies.

## 10. Troubleshooting checklist

**The browser cannot connect to the Worker**
- Confirm the Worker is deployed and the configured endpoint is correct.
- Confirm the browser's exact Origin is included in <code>ALLOWED_ORIGINS</code>.
- Confirm <code>GEMINI_API_KEY</code> exists in the Worker environment.
- Check the browser console and Cloudflare Worker logs for the failure stage.

**The Worker rejects the connection**
- Confirm the request is a WebSocket upgrade to <code>/ws</code>.
- Confirm the request includes an allowed Origin.
- Confirm the API key is configured and has access to the selected Live API model.

**The microphone does not start**
- Use localhost or a secure HTTPS origin.
- Grant browser microphone permission.
- Check Android app/browser microphone permissions and the selected input device.

**The model connection is rejected**
- Confirm the provider account has access to <code>gemini-4-live</code>.
- Check provider-side availability, quota and account limits.
- Do not assume that a successful local test suite proves provider access.

**Tests pass but live voice does not work**
- This is possible: the automated tests mock upstream behaviour. Test the deployed Worker, provider connection and physical device separately.

## 11. Further development

Potential next steps—not claims of implemented features—include stronger authentication and abuse protection, more robust reconnect recovery, explicit user-controlled memory, expanded real-device testing, monitoring, accessibility improvements and reduced-motion support.
