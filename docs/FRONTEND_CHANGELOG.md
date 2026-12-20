# Frontend integration changes

Only the inline JavaScript integration layer was changed. The `<style>` block and all markup before the first `<script>` are byte-for-byte identical to the original `DRUKMA_AI_Rebuilt_Integration_Candidate(2).zip` frontend.

- `API_BASE` points to `https://drukma-ai-live-test.rajensubba559.workers.dev`.
- WebSocket JSON decoding accepts string, ArrayBuffer, typed-array views and Blob.
- WebSocket `binaryType` is set to `arraybuffer`.
- Pending connection attempts are shared rather than duplicated; timeout/early-close paths clear stale pending socket state.
- Preview/Clear/Text-send actions cannot race microphone startup.
- Unexpected WebSocket loss during recording stops microphone capture and reports an incomplete turn instead of silently dropping frames.
- `/health` checks have an 8-second timeout.
- Gemini errors are surfaced through the active session handler.

No frontend server-side prompt was added; the backend owns the DRUKMA instruction.

## First-visit welcome update (2026-12-17)

- Replaced the previous long onboarding copy with the user's approved concise, affectionate DRUKMA greeting, including Dzongkha script and the multilingual invitation.
- Kept the existing welcome dialog, accessible focus handling, “Let’s talk” action, and “I’d rather write” action.
- Connected “Let’s talk” to the existing Gemini Live voice session: after the user tap, the app resumes its audio context, opens the Live session, sends a completed `clientContent` text turn asking DRUKMA to deliver a short natural spoken welcome, and plays Gemini's PCM audio through the existing player. No browser TTS or microphone permission is used for this opening greeting.
- Kept “I’d rather write”, backdrop dismissal, and Escape dismissal from triggering spoken audio. Added a retry path for a failed automatic welcome.
- Switched typed chat text turns from `realtimeInput.text` to `clientContent` with `turnComplete: true`, matching Google's documented incremental text-input contract.
- Added tests for the welcome button trigger, Gemini Live request order, completed text-turn envelope, Preview-mode no-network behaviour, and no microphone request.
- The initial welcome revision advanced the key from v8 to v9; the final root-ready package later advanced it to v10 so prior v8/v9 flags do not suppress the current card.
- Added `tests/welcome.test.mjs` for first visit, returning visit, separate-browser behaviour, and approved greeting content.
- The flag is browser/device-local. Clearing site data or using another browser/device will show the welcome again; this is not account-wide cross-device tracking.

## 2026-12-17 — root-hosting package correction
- Moved the static frontend entry point to the project root so default static-host root deployment finds `index.html` and `assets/` together.
- Preserved all nine original WebP assets and the PCM AudioWorklet file.
- Advanced the one-time welcome storage key to v10 so prior v8/v9 browser flags do not suppress the revised greeting.
- Added automated checks for all nine assets, local asset references, and welcome initialization.
- Updated the Cloudflare Worker system instruction to gate Rajan's personal recognition and exclusive relationship behind the intentional “My Ashna” phrase, reject name/role/relationship claims as proof, preserve DRUKMA's normal friendly personality with other users, and scope recognition to the active session.


## Integrated root package re-audit
- Confirmed `API_BASE` remains the active `drukma-ai-live-test` Worker origin; `WS_URL` is derived as its secure `/ws` endpoint.
- Added regression coverage tying the frontend endpoint to root `wrangler.jsonc` and the Worker health service name.
- No interface, style, visual asset, or audio-processing code was changed in this packaging correction.


## Final deep-audit correction — 2026-12-17
- Fixed AudioWorklet PCM resampling phase continuity across browser render blocks at 44.1 kHz and 48 kHz.
- Added deterministic resampler regression tests for both common input rates.
- Added root `.gitignore` rules to reduce accidental commits of `.dev.vars` and `.env` secrets.
