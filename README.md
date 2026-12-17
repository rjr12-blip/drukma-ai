# DRUKMA AI — isolated live-test Worker

This branch is the test-only backend source for DRUKMA AI.

## Test Worker

- Worker name: `drukma-ai-live-test`
- Config: `wrangler.live-test.jsonc`
- Entry point: `src/index.js`
- URL: `https://drukma-ai-live-test.rajensubba559.workers.dev`
- WebSocket route: `/ws`
- Health route: `/health`

## Build and deployment

The repository now includes a root `package.json` because the previous Cloudflare build attempts failed at `npm install` with `ENOENT: package.json not found`.

For a local test deployment:

```sh
npm install
npm run dry-run:test
npm run deploy:test
```

**Cloudflare Workers Builds must use `npm install` as the build command and `npm run deploy:test` as the deploy command.** Use the explicit test script even though this feature branch's `wrangler.jsonc` and `wrangler.live-test.jsonc` currently both target `drukma-ai-live-test`. The `main` branch's `wrangler.jsonc` targets the production Worker `drukma-ai-api`; do not copy the test config into `main` or merge this branch without reviewing the deployment target.

Do not merge this branch into `main` or deploy `wrangler.jsonc` as part of this test.

## Required Worker settings

Set these in the test Worker environment:

- `GEMINI_API_KEY`: Cloudflare secret (never commit it).
- `ALLOWED_ORIGINS`: exact EdgeOne test site origin, no trailing slash. Prior records show `https://testapp-rgsx7goz.edgeone.dev` and a later test deployment at `https://testapp-lcslhovn.edgeone.dev`. These are historical candidates, not proof of the currently active site. Use the exact origin shown by the currently deployed EdgeOne test page before setting this variable.

The health endpoint reports whether the key and requesting origin are configured. It does not reveal the key.

## Frontend contract

The matching frontend uses:

- `GET /health` for non-secret configuration diagnostics.
- `WSS /ws` for the live session.
- A first JSON text frame containing only `{ "setup": { ... } }`.
- Subsequent JSON text frames carrying `realtimeInput` messages.
- 16 kHz mono PCM input, sent as base64 with MIME type `audio/pcm;rate=16000`.
- Gemini audio output frames, decoded by the browser frontend.

The Worker owns the model selection and DRUKMA system instruction. Client setup cannot override the pinned model, response modality, or system instruction.

## Scope and known limitations

- This is a test Worker branch; production `main` is not changed.
- Speaker verification is not implemented. The DRUKMA instruction requires a trusted verification result before treating a speaker as Rajan; the current frontend streams microphone audio directly and does not provide such a result.
- Origin allowlisting is not user authentication and is not a complete quota-abuse defense.
- A successful `/health` check does not prove the Gemini WebSocket handshake or a real audio turn works.
