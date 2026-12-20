# DRUKMA

**Your AI. Your world. Your command.**

DRUKMA is a voice-first, multilingual AI companion with a Bhutan-inspired dark crimson interface. The repository contains the complete project: a static frontend and a Cloudflare Worker that connects to the Gemini Live API.

## Architecture

The frontend and Worker are **two separate deployments**:

- `index.html` and `assets/` are the static site. Publish them together from the repository root.
- `src/index.js` is the Cloudflare Worker API. It owns the Gemini system instruction, validates the browser origin, and proxies the Gemini Live WebSocket.
- The Worker root (`/`) returns a small JSON status response. It does not serve the interface.
- The configured test Worker is `https://drukma-ai-live-test.rajensubba559.workers.dev`. The frontend derives `wss://.../ws` from that origin and checks `/health`.

Typed turns use completed `clientContent` text messages. Microphone input uses 16 kHz mono PCM through `realtimeInput.audio`. Gemini returns 24 kHz PCM audio, which the frontend plays through Web Audio.

## Project structure

```text
.
├── .env.example                     Placeholder Worker configuration
├── .github/workflows/
│   └── validate-test-worker.yml     CI tests and Wrangler dry-run
├── .gitignore
├── assets/
│   ├── pcm-processor.js             16 kHz PCM AudioWorklet resampler
│   └── *.webp                       Nine DRUKMA visual assets
├── index.html                       Complete DRUKMA frontend
├── package.json
├── package-lock.json
├── src/index.js                     Cloudflare Worker backend
├── tests/
│   ├── frontend/                    Frontend regression tests
│   └── worker.test.mjs              Mocked Worker regression tests
└── wrangler.jsonc                   Test Worker deployment configuration
```

## Requirements

- Node.js 22.19.0 or newer
- npm
- A Gemini API key for live voice
- A Cloudflare account for deployment

## Setup and checks

From the repository root:

```sh
npm ci
npm test
npm run dry-run:test
```

`npm test` runs the frontend regression tests and the mocked Worker tests. The dry-run bundles the Worker without deploying it. The same commands run in GitHub Actions on pushes and pull requests to `main`.

## Configuration

Copy `.env.example` to `.dev.vars` for local Wrangler development, then replace the placeholders. For a deployed Worker, set these values in the Cloudflare dashboard:

| Name | Type | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Secret | Gemini API key. Never put it in the frontend or commit it. |
| `ALLOWED_ORIGINS` | Variable | Comma-separated exact frontend origins, with no trailing slash. |

Set `ALLOWED_ORIGINS` to the exact origin shown in the browser when the static frontend is hosted. A local frontend origin, such as `http://localhost:8080`, must be added separately if you test locally.

`.dev.vars`, `.env`, and `.env.*` are ignored by Git, except for the placeholder `.env.example`.

## Run locally or deploy the test Worker

```sh
# Local Worker with .dev.vars configured
npm run dev:test

# Bundle only
npm run dry-run:test

# Deploy only the test Worker named in wrangler.jsonc
npm run deploy:test
```

Serve `index.html` and `assets/` from the repository root with a static file server. Do not deploy this project to the production Worker without reviewing the target and configuration first.

## Security and current limits

- The Worker checks `Origin` against `ALLOWED_ORIGINS`. This is a browser-origin check, not authentication. Custom clients can forge the header.
- The Worker has no user authentication, per-user quota, or rate limiting. Do not expose it for unrestricted public use without adding access control, such as Cloudflare Access, and appropriate limits.
- The “My Ashna” identity trigger is conversational phrase recognition. It is not biometric voice recognition or secure authentication.
- Automated tests mock the upstream Gemini service. Live end-to-end voice behavior and physical Android microphone and speaker behavior must still be verified in the target environment.
