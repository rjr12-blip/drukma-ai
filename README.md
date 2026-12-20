# DRUKMA

**Your AI. Your world. Your command.**

DRUKMA is a voice-first, multilingual AI companion with a Bhutan-inspired, dark crimson interface. This repository is the active integrated project: a static frontend and a Cloudflare Worker that connects to the Gemini Live API.

## Architecture

The frontend and Worker are **two separate deployments**:

- `index.html` and `assets/` are the static site. Publish them together from the repository root.
- `src/index.js` is the Cloudflare Worker API. It owns the Gemini system instruction, validates the browser origin, and proxies the Gemini Live WebSocket.
- The Worker root (`/`) returns a small JSON status response. It does not serve the interface.
- The active test Worker is `https://drukma-ai-live-test.rajensubba559.workers.dev`. The frontend derives `wss://.../ws` from that origin and checks `/health`.

Typed turns use completed `clientContent` text messages. Microphone input uses 16 kHz mono PCM through `realtimeInput.audio`. Gemini returns 24 kHz PCM audio, which the frontend plays through Web Audio.

## Project layout

```text
.
├── .env.example                     Placeholder Worker configuration
├── .github/workflows/
│   └── validate-test-worker.yml     CI tests and Wrangler dry-run
├── .gitignore
├── assets/
│   ├── pcm-processor.js             16 kHz PCM AudioWorklet resampler
│   └── *.webp                       Nine original DRUKMA visual assets
├── docs/
│   ├── AUDIT_ADDENDUM_2026-12-17.md Historical audit record
│   ├── FRONTEND_CHANGELOG.md        Historical frontend changes
│   ├── SHA256SUMS.txt               Checksums for tracked project files
│   └── VERIFICATION_REPORT.md       Historical verification record
├── index.html                       Complete DRUKMA frontend
├── package.json
├── package-lock.json
├── src/index.js                     Cloudflare Worker backend
├── tests/
│   ├── frontend/                    Frontend regression tests
│   └── worker.test.mjs              Mocked Worker regression tests
└── wrangler.jsonc                   Test Worker deployment configuration
```

The documents in `docs/` are historical records. They can mention earlier layouts (`frontend/`, `backend/`) and older test counts. This README describes the current repository.

## Requirements

- Node.js 22.19.0 or newer (required by the pinned Wrangler version; this audit also ran the checks on Node.js 24.22.1).
- npm.
- A Gemini API key for live voice.
- A Cloudflare account for deployment.

## Install and verify

From the repository root:

```sh
npm ci
npm test
npm run dry-run:test
```

`npm test` runs 17 frontend tests and 5 mocked Worker tests. The dry-run bundles the Worker without deploying it.

## Configuration

Copy `.env.example` to `.dev.vars` for local Wrangler development, then replace the placeholders. For a deployed Worker, set these values in the Cloudflare dashboard:

| Name | Type | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Secret | Gemini API key. Never put it in the frontend or commit it. |
| `ALLOWED_ORIGINS` | Variable | Comma-separated exact frontend origins, with no trailing slash. |

Set `ALLOWED_ORIGINS` to the exact origin shown in the browser when the static frontend is hosted. A local frontend origin, such as `http://localhost:8080`, must be added separately if you test locally.

`.dev.vars`, `.env`, and `.env.*` are ignored by Git, except for the placeholder `.env.example`. The dashboard may contain an `APP_ACCESS_PIN` value, but the current source does not read or enforce it.

## Run locally or deploy the test Worker

```sh
# Local Worker with .dev.vars configured
npm run dev:test

# Bundle only
npm run dry-run:test

# Deploy only the isolated test Worker named in wrangler.jsonc
npm run deploy:test
```

Serve `index.html` and `assets/` from the repository root with a static file server. Do not deploy this project to the production Worker without reviewing the target and configuration first.

## Security and current limits

- The Worker checks `Origin` against `ALLOWED_ORIGINS`. This is a browser-origin check, not authentication. Custom clients can forge the header.
- The Worker has no user authentication, per-user quota, or rate limiting. Do not expose it for unrestricted public use without adding access control, such as Cloudflare Access, and appropriate limits.
- The “My Ashna” identity trigger is conversational phrase recognition. It is not biometric voice recognition or secure authentication.
- The frontend and Worker have not been verified end-to-end against the live Gemini service in this repository state. A real handshake, valid API key, hosted frontend origin, and physical Android microphone and speaker test are still required.
- Automated tests mock the upstream Gemini service. A passing local test does not prove the live service or production deployment works.

## Documentation and verification

- [Frontend changelog](docs/FRONTEND_CHANGELOG.md)
- [Verification report](docs/VERIFICATION_REPORT.md)
- [Audit addendum](docs/AUDIT_ADDENDUM_2026-12-17.md)
- [File checksums](docs/SHA256SUMS.txt)

To verify the checksum manifest from the repository root:

```sh
sha256sum -c docs/SHA256SUMS.txt
```
