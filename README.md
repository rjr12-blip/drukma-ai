<!--
DRUKMA README
Editorial presentation: dark crimson, warm ivory, ember and jade.
All architecture and implementation notes below are based on the current repository.
-->

<p align="center">
  <img src="assets/drukma-hero-poster.jpg" alt="DRUKMA — illustrated brand poster featuring the AI companion, Bhutanese Himalayan setting and voice-first identity" width="100%">
</p>

<p align="center">
  <img src="assets/editorial-divider.svg" alt="" width="100%">
</p>

<p align="center"><sub>THE CRIMSON SANCTUARY · A REAL-TIME VOICE COMPANION</sub></p>

<h1 align="center">DRUKMA</h1>
<p align="center">A voice-first AI companion inspired by the spirit of Bhutan.</p>

<p align="center">
  <a href="https://rjr12-blip.github.io/drukma-ai/"><strong>↗ OPEN THE LIVE DRUKMA EXPERIENCE</strong></a>
</p>

<p align="center"><sub>VOICE · PRESENCE · CONVERSATION</sub></p>

<p align="center">
  <img alt="JavaScript" src="https://img.shields.io/badge/JavaScript-ES%20Modules-f0db4f?logo=javascript&logoColor=222">
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Backend-Cloudflare%20Workers-f38020?logo=cloudflare&logoColor=white">
  <img alt="Gemini Live" src="https://img.shields.io/badge/Voice-Gemini%20Live-4285F4?logo=google">
  <img alt="Tests" src="https://img.shields.io/badge/Tests-Node.js%20test%20runner-339933?logo=nodedotjs&logoColor=white">
</p>

---

## 01 · Meet DRUKMA

DRUKMA is an experimental, voice-first AI companion experience. It is designed around natural spoken interaction, a distinctive companion personality, and a calm, Bhutan-inspired visual identity.

The project brings together two independently deployed parts:

- **The web experience** — a mobile-first interface built with HTML, CSS and JavaScript.
- **The voice gateway** — a Cloudflare Worker that manages a WebSocket connection between the browser and the Gemini Live API.

The goal is to make real-time voice interaction feel approachable while keeping the implementation understandable and reproducible for other developers.

> **Project status:** This repository contains a working implementation and automated regression tests. Provider access, live API availability, deployed configuration and real-device audio behaviour depend on the environment in which it is run. This README distinguishes implemented behaviour from future ideas.

## 02 · Experience the interface

The repository includes supporting artwork used by the application. The portraits and sanctuary scenes establish DRUKMA's visual identity; the listening and speaking graphics represent voice-state atmospheres. These are artwork assets, not literal screenshots of the rendered interface, and they are not substitutes for a live end-to-end test.

<table>
  <tr>
    <td width="50%">
      <img src="assets/companion-portrait.webp" alt="DRUKMA companion portrait" width="100%">
      <p align="center"><strong>Companion portrait</strong><br><sub>Character artwork</sub></p>
    </td>
    <td width="50%">
      <img src="assets/companion-scene.webp" alt="DRUKMA companion scene" width="100%">
      <p align="center"><strong>Sanctuary scene</strong><br><sub>Bhutan-inspired environment</sub></p>
    </td>
  </tr>
  <tr>
    <td>
      <img src="assets/listening.webp" alt="DRUKMA listening visual state" width="100%">
      <p align="center"><strong>Listening atmosphere</strong><br><sub>Voice-input state artwork</sub></p>
    </td>
    <td>
      <img src="assets/speaking.webp" alt="DRUKMA speaking visual state" width="100%">
      <p align="center"><strong>Speaking atmosphere</strong><br><sub>Spoken-response state artwork</sub></p>
    </td>
  </tr>
</table>

## 03 · Watch DRUKMA in action

The following is the uploaded, compressed demonstration recording from the DRUKMA interface.

<p align="center">
  <a href="https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4">
    <img src="assets/companion-scene.webp" alt="Open the DRUKMA demonstration video" width="78%">
  </a>
</p>

<p align="center">
  <a href="https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4"><strong>▶ Watch or download the DRUKMA demonstration (MP4)</strong></a>
</p>

<p align="center"><img src="assets/editorial-divider.svg" alt="" width="100%"></p>

## 04 · How the system fits together

A useful way to understand DRUKMA is to follow one request from the phone to the AI service and back.

### System architecture

```mermaid
flowchart TD
    U["User on phone or desktop"] --> UI["DRUKMA web interface<br/>index.html"]
    UI --> MIC["Browser microphone and Web Audio"]
    UI <-->|"WebSocket: /ws"| W["Cloudflare Worker<br/>src/index.js"]
    W <-->|"Gemini Live WebSocket"| G["Gemini Live API"]
    G --> W
    W --> UI
    UI --> SPK["Phone or computer speaker"]
    UI --> TXT["Typed message input"]
    TXT -->|"clientContent text turn"| W
```

**In plain English:** the browser displays DRUKMA and captures the user's input. The Cloudflare Worker sits between the browser and Gemini. It holds the provider API key on the server side, prepares the Live API session and relays messages in both directions. The browser plays the returned audio.

**Why use a Worker?** The Gemini API key should not be placed in public frontend JavaScript. A server-side gateway keeps the secret in the Worker environment and gives the project one place to validate connections and manage session limits.

### The real-time voice pipeline

```mermaid
flowchart TD
    A["1 · User speaks"] --> B["2 · getUserMedia captures microphone"]
    B --> C["3 · AudioWorklet processes audio"]
    C --> D["4 · Convert/resample to 16 kHz mono PCM"]
    D --> E["5 · Send audio frames over WebSocket"]
    E --> F["6 · Worker relays frames to Gemini Live"]
    F --> G["7 · Gemini generates audio response"]
    G --> H["8 · Worker relays response frames"]
    H --> I["9 · Browser decodes 24 kHz PCM"]
    I --> J["10 · Web Audio plays through speaker"]
```

**What is PCM?** Pulse-code modulation is a simple digital representation of audio samples. DRUKMA's current browser pipeline prepares microphone audio as 16 kHz mono PCM. The returned audio is handled as 24 kHz PCM for playback. These sample rates describe the current implementation, not a promise that every browser or device will behave identically.

**What is AudioWorklet?** It is a browser feature for running audio processing on a dedicated audio thread. DRUKMA uses it for microphone processing, with a ScriptProcessor fallback in the frontend for browsers where the preferred path is unavailable.

### WebSocket session lifecycle

```mermaid
sequenceDiagram
    autonumber
    participant P as Person
    participant B as Browser UI
    participant W as Cloudflare Worker
    participant G as Gemini Live

    P->>B: Open DRUKMA and allow microphone
    B->>W: WebSocket upgrade request (/ws)
    W->>W: Check Origin and API-key configuration
    W->>G: Open upstream Live connection
    B->>W: Send initial setup message
    W->>G: Validate and forward safe setup
    G-->>W: Setup complete
    W-->>B: Session ready
    loop Conversation
        P->>B: Speak or type
        B->>W: Audio frames or text turn
        W->>G: Relay input
        G-->>W: Audio response and session events
        W-->>B: Relay response events
        B-->>P: Play audio and update interface
    end
    opt Session resumption handle is available
        B->>W: Reconnect with resumption handle
        W->>G: Request session resumption
    end
    W-->>B: Warning before configured session deadline
    W-->>B: Close when maximum session duration is reached
```

The current Worker warns at approximately **8 minutes 30 seconds** and enforces a maximum session duration of approximately **9 minutes 30 seconds**. These are protective limits in this codebase, not Gemini-wide limits. Session resumption is attempted when a valid provider handle is available; it is not permanent chat history or long-term memory.

### How DRUKMA's personality is applied

```mermaid
flowchart TD
    SRC["DRUKMA_SYSTEM_INSTRUCTION<br/>in src/index.js"] --> SETUP["Worker builds initial Live API setup"]
    SETUP --> MODEL["Gemini Live session"]
    USER["User voice or typed turn"] --> MODEL
    MODEL --> RESP["Generated response"]
    RESP --> OUT["Browser audio playback / UI"]
    NOTE["Conversation context is limited to the active provider session<br/>and any context the provider resumes"] -.-> MODEL
```

DRUKMA's identity and conversational boundaries are defined in a system instruction in the Worker. The instruction guides the model's behaviour; it does **not** mean the underlying model was trained or fine-tuned by this project. The current implementation does not provide a separate persistent user-memory database.

## 05 · Technology, explained

| Technology | What it does in DRUKMA |
|---|---|
| HTML | Defines the page structure and controls. |
| CSS | Creates the responsive visual design, animations and interface states. |
| JavaScript ES modules | Connects the interface, microphone, audio playback and Worker. |
| MediaDevices / getUserMedia | Requests microphone access from the browser. |
| Web Audio API | Manages audio playback and processing. |
| AudioWorklet | Processes microphone audio without blocking the main UI thread. |
| WebSocket | Keeps a two-way connection open for streaming voice events. |
| Cloudflare Workers | Runs the server-side gateway and protects the provider key from frontend exposure. |
| Gemini Live API | Provides the model-side real-time conversational session. |
| Node.js test runner | Runs frontend and Worker regression tests. |
| Wrangler | Develops, bundles and deploys the Cloudflare Worker. |

## 06 · Repository map

```text
drukma-ai/
├── .env.example
│   └── Safe placeholders for local Worker configuration
├── .github/
│   └── workflows/
│       └── validate-test-worker.yml
│           └── Automated checks on pushes and pull requests
├── assets/
│   ├── companion-portrait.webp
│   ├── companion-scene.webp
│   ├── drukma-demo-720p.mp4
│   ├── drukma-hero-poster.jpg
│   ├── editorial-divider.svg
│   ├── environment.webp
│   ├── listening.webp
│   ├── night-sanctuary.webp
│   ├── pcm-processor.js
│   ├── quiet-valley.webp
│   ├── speaking.webp
│   ├── thinking.webp
│   └── voice-identity.webp
├── index.html
│   └── Complete browser interface and client-side logic
├── src/
│   └── index.js
│       └── Cloudflare Worker and Gemini Live WebSocket gateway
├── tests/
│   ├── frontend/
│   │   └── Frontend regression tests
│   └── worker.test.mjs
│       └── Worker tests using mocked upstream behaviour
├── package.json
├── package-lock.json
├── wrangler.jsonc
└── README.md
```

**A quick distinction:** `index.html` is the website. `src/index.js` is the backend Worker. They are deployed separately. GitHub Pages can host the static website, but it does not run the Worker.

<p align="center"><img src="assets/editorial-divider.svg" alt="" width="100%"></p>

## 07 · Run the project locally

### Requirements

- Node.js **22.19.0 or newer**
- npm (included with Node.js)
- A Gemini API key with access to the configured Live API model
- A Cloudflare account if you want to deploy the Worker

### Step 1 — Get the source

```bash
git clone https://github.com/rjr12-blip/drukma-ai.git
cd drukma-ai
```

### Step 2 — Install dependencies

```bash
npm ci
```

This installs the exact dependency versions recorded in `package-lock.json`.

### Step 3 — Configure the Worker locally

Copy the example file:

```bash
cp .env.example .dev.vars
```

Open `.dev.vars` and replace the placeholders:

```dotenv
GEMINI_API_KEY=your_real_gemini_api_key
ALLOWED_ORIGINS=http://localhost:8080
```

- `GEMINI_API_KEY` is a **secret**. Never paste it into `index.html`, commit it, or share it in screenshots.
- `ALLOWED_ORIGINS` is a comma-separated list of exact browser origins. Do not add a path such as `/index.html`, and do not add a trailing slash.

The repository's `.gitignore` excludes local secret files. Keep that protection in place.

### Step 4 — Start the Worker

In one terminal:

```bash
npm run dev:test
```

Wrangler starts a local Worker development server. Keep this terminal running.

### Step 5 — Serve the frontend

In a second terminal, from the repository root:

```bash
python -m http.server 8080
```

Open:

```text
http://localhost:8080
```

The browser origin must match an entry in `ALLOWED_ORIGINS`. If you use a different local port or hostname, update the value and restart the Worker.

### Step 6 — Allow microphone access

Use a secure browser context. Localhost is treated as a secure context by modern browsers. Grant microphone permission when prompted. If permission is denied, check the browser's site permissions and the device's microphone permission.

## 08 · Configure and deploy the Worker

The Worker configuration is in `wrangler.jsonc`:

- Worker name: `drukma-ai-live-test`
- Entry point: `src/index.js`
- Compatibility date: `2026-12-13`
- Workers.dev subdomain enabled.

For a deployed Worker, set the following in the Cloudflare dashboard:

| Setting | Type | Value |
|---|---|---|
| `GEMINI_API_KEY` | Secret | Your provider API key |
| `ALLOWED_ORIGINS` | Variable | Exact origin(s) serving the frontend |

The current frontend is configured to connect to:

`https://drukma-ai-live-test.rajensubba559.workers.dev`

Its WebSocket endpoint is derived as `wss://drukma-ai-live-test.rajensubba559.workers.dev/ws`. Confirm that this Worker is deployed and that its environment variables are correct before expecting live voice to work.

**Important when hosting the frontend on GitHub Pages:** add the exact Pages origin, `https://rjr12-blip.github.io`, to the Worker’s `ALLOWED_ORIGINS` configuration if that is the origin from which the app is served. The Worker’s current allowlist must match the actual browser origin. Do not assume Pages configuration automatically updates Cloudflare settings.

### Useful commands

```bash
# Run frontend regression tests and Worker tests
npm test

# Bundle the Worker without deploying
npm run dry-run:test

# Run the local Worker
npm run dev:test

# Deploy the configured test Worker
npm run deploy:test
```

The deploy command targets the **test Worker** named in `wrangler.jsonc`. Review the target before deploying. It does not deploy the static frontend.

## 09 · Tests and continuous integration

The project includes:

- Frontend regression tests under `tests/frontend/`.
- Worker regression tests in `tests/worker.test.mjs`.
- A GitHub Actions workflow at `.github/workflows/validate-test-worker.yml`.

The workflow uses Node.js 22.19.0, installs dependencies with `npm ci`, runs `npm test`, and runs a Wrangler dry-run. It runs on pushes and pull requests targeting `main`.

**What these tests do not prove:** the tests mock upstream Gemini behaviour. They do not replace a live provider test, a real microphone/speaker test on Android, or a test of the deployed Cloudflare environment.

## 10 · Security, privacy and known limits

This section is deliberately direct. A public repository should make its boundaries clear.

- **API key handling:** the Gemini key belongs in the Cloudflare Worker secret store or local `.dev.vars`, never in frontend code or Git.
- **Origin validation:** the Worker checks the request's `Origin` against `ALLOWED_ORIGINS`. This is useful browser-origin filtering, but it is **not authentication**. A custom client can forge an Origin header.
- **No user accounts:** the current project does not implement user login or per-user identity.
- **No per-user quotas or rate limiting:** do not treat the current Worker as protected against unrestricted public usage. Add access control and suitable rate limits before exposing it broadly.
- **Session duration:** the Worker applies its own warning and maximum-duration timers. A session is not designed to run forever.
- **Session resumption is not permanent memory:** the Worker can pass a provider resumption handle when available. The project does not currently store a durable personal conversation history.
- **Identity phrase:** “My Ashna” is a conversational trigger in the system instruction. It is not speaker recognition, biometric verification or secure authentication.
- **Provider dependency:** live interaction depends on the configured Gemini Live model being available to the API key and account. The model identifier in this repository is `gemini-4-live`; access and availability must be confirmed with the provider.
- **Real-device behaviour:** browser support, microphone permission, network quality, audio playback and provider limits can affect the experience.

Do not commit API keys, Cloudflare tokens, personal credentials, or private environment files. If a secret is accidentally committed, rotate it; deleting it from the latest file does not make the exposed credential safe again.

## 11 · Roadmap

The following are improvement directions, not claims that they are already implemented:

- Stronger access control and abuse protection for public use.
- Better reconnect and recovery experience for interrupted sessions.
- Carefully designed persistent memory with explicit user control and privacy boundaries.
- Broader provider adaptability without rebuilding the interface.
- More extensive real-device testing and operational monitoring.
- Accessibility and reduced-motion refinements.

## 12 · Project identity and credits

DRUKMA takes inspiration from Bhutan's Druk identity and the project's Bhutanese roots. The visual language combines a dark sanctuary-like interface with crimson, warm highlights and jade accents.

The companion personality is configured through a system instruction in the Worker. The underlying foundation model is provided by Gemini; this repository does not claim to have trained or fine-tuned that model.

**Created by:** Rajan Subba  
**Repository:** [rjr12-blip/drukma-ai](https://github.com/rjr12-blip/drukma-ai)

## 13 · License

No `LICENSE` file was present in the repository when this README was prepared. Until a license is added, others should not assume they have permission to reuse, modify, distribute or commercially exploit this code. Add a license file if you intend to grant those rights.

---

<p align="center"><strong>DRUKMA</strong><br><sub>Talk. Connect. Belong.</sub></p>
