<!-- DRUKMA · Product overview -->
<p align="center">
  <img src="assets/drukma-hero-poster.jpg" alt="DRUKMA — a voice-first AI companion inspired by Bhutan" width="100%">
</p>

<p align="center"><sub>THE CRIMSON SANCTUARY · A REAL-TIME VOICE COMPANION</sub></p>

<h1 align="center">DRUKMA</h1>

<p align="center">
  <strong>A voice-first AI companion inspired by the spirit of Bhutan.</strong><br>
  Speak naturally. Stay present. Let the conversation flow.
</p>

<p align="center">
  <a href="https://rjr12-blip.github.io/drukma-ai/"><strong>EXPLORE THE DRUKMA EXPERIENCE ↗</strong></a>
  &nbsp;·&nbsp;
  <a href="https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4">Watch the demo</a>
</p>

<p align="center">
  <img alt="JavaScript ES modules" src="https://img.shields.io/badge/JavaScript-ES%20Modules-f0db4f?logo=javascript&logoColor=222">
  <img alt="Cloudflare Workers" src="https://img.shields.io/badge/Backend-Cloudflare%20Workers-f38020?logo=cloudflare&logoColor=white">
  <img alt="Gemini Live" src="https://img.shields.io/badge/Voice-Gemini%20Live-4285F4?logo=google">
  <img alt="Node.js tests" src="https://img.shields.io/badge/Tests-Node.js%20test%20runner-339933?logo=nodedotjs&logoColor=white">
</p>

<p align="center"><sub>VOICE · PRESENCE · CONVERSATION</sub></p>

---

## A different kind of interface

DRUKMA is an experimental AI companion built around **real-time spoken conversation**. Instead of treating voice as an add-on to a text chatbot, the project puts listening, speaking and presence at the centre of the experience.

Its visual world draws from Bhutanese identity: a quiet sanctuary, deep crimson tones, warm light and jade accents. Its conversational character is guided by a dedicated instruction layer—not by training a new foundation model.

The project has two parts working together:

- **The experience:** a mobile-first browser interface built with HTML, CSS and JavaScript.
- **The voice gateway:** a Cloudflare Worker that securely brokers the browser's WebSocket connection to the Gemini Live API.

## Inside the experience

<p align="center">
  <img src="assets/companion-portrait.webp" alt="DRUKMA companion portrait artwork" width="48%">
  &nbsp;
  <img src="assets/companion-scene.webp" alt="DRUKMA sanctuary environment artwork" width="48%">
</p>

<p align="center"><sub>THE COMPANION · THE WORLD</sub></p>

<p align="center">
  <img src="assets/listening.webp" alt="Listening state artwork" width="48%">
  &nbsp;
  <img src="assets/speaking.webp" alt="Speaking state artwork" width="48%">
</p>

<p align="center"><sub>LISTENING · RESPONDING</sub></p>

<p align="center">
  <a href="https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4">
    <img src="assets/companion-scene.webp" alt="Open the DRUKMA product demonstration video" width="78%">
  </a>
  <br>
  <strong><a href="https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4">▶ WATCH THE DRUKMA DEMONSTRATION</a></strong>
</p>

<sub>Artwork in this section establishes the product's visual direction; it is not presented as a set of verified live screenshots. The linked MP4 is the project's demonstration recording.</sub>

## What it is built to do

- **Real-time voice interaction** — stream spoken input and receive spoken AI responses through a live session.
- **Voice and text input** — support spoken conversation and typed turns in the browser experience.
- **A distinct companion character** — guide tone and conversational behaviour through a server-side system instruction.
- **A mobile-first interface** — build the experience for touch, microphone permissions and smaller screens.
- **A separate backend gateway** — keep the provider API key on the Worker side rather than exposing it in public frontend code.
- **Automated regression checks** — validate important frontend and Worker behaviour during development.

## How the pieces connect

~~~mermaid
flowchart LR
    A["Browser experience<br/>index.html"] <-->|"WebSocket · /ws"| B["Cloudflare Worker<br/>src/index.js"]
    B <-->|"Live connection"| C["Gemini Live API"]
    A --> D["Microphone and speaker"]
~~~

The browser handles the interface and audio. The Worker validates the browser origin, keeps the provider credential server-side, creates the upstream Live API connection and relays conversation events. The model generates the response; the browser plays the returned audio.

## The technology, and why it is here

| Technology | Why DRUKMA uses it |
|---|---|
| HTML, CSS and JavaScript | A lightweight browser experience without a frontend framework. |
| MediaDevices and Web Audio API | Microphone capture, audio processing and playback. |
| AudioWorklet | Process microphone audio without blocking the main interface thread. |
| WebSocket | Maintain a two-way connection for live conversation events. |
| Cloudflare Workers | Run the server-side gateway and protect the provider key. |
| Gemini Live API | Power the real-time conversational session. |
| Node.js test runner and Wrangler | Run regression tests and develop or deploy the Worker. |

## Run it locally

**You will need:** Node.js 22.19.0 or newer, npm, a Gemini API key with access to the configured Live API model, and (for Worker deployment) a Cloudflare account.

1. Clone the repository and install dependencies:

   ~~~bash
   git clone https://github.com/rjr12-blip/drukma-ai.git
   cd drukma-ai
   npm ci
   ~~~

2. Create the local Worker configuration:

   ~~~bash
   cp .env.example .dev.vars
   ~~~

   Add your own values to <code>.dev.vars</code>:

   ~~~dotenv
   GEMINI_API_KEY=your_real_gemini_api_key
   ALLOWED_ORIGINS=http://localhost:8080
   ~~~

3. Start the Worker in one terminal:

   ~~~bash
   npm run dev:test
   ~~~

4. Serve the frontend from the repository root in another terminal:

   ~~~bash
   python -m http.server 8080
   ~~~

5. Open <code>http://localhost:8080</code> and allow microphone access.

The browser origin must match an entry in <code>ALLOWED_ORIGINS</code>. Never commit <code>.dev.vars</code> or place your API key in frontend code.

**Need the full setup?** See [Developer guide](docs/DEVELOPMENT.md) for Worker configuration, deployment, testing, audio details and troubleshooting.

## Security, privacy and current limits

A few boundaries matter:

- The Gemini API key belongs in a Cloudflare Worker secret or local <code>.dev.vars</code> file—not in the browser or Git.
- Origin validation filters browser origins; **it is not user authentication**. A custom client can forge an Origin header.
- The current project has no user accounts and no per-user quotas or rate limiting. It should not be treated as protected for unrestricted public usage.
- Voice sessions have a configured maximum duration. Session resumption, when available, is not permanent personal memory or durable conversation history.
- A conversational identity phrase is not speaker recognition, biometric verification or secure authentication.
- Live operation depends on provider access to the configured <code>gemini-4-live</code> model, account limits, network conditions, browser support and microphone permissions.
- Automated tests use mocked upstream behaviour. They do not prove that the live provider, deployed Worker or every physical device works end to end.

For the full security notes and configuration guidance, read the [Developer guide](docs/DEVELOPMENT.md).

## Project

**Created by Rajan Subba** · [Source code](https://github.com/rjr12-blip/drukma-ai)

DRUKMA takes inspiration from Bhutan's Druk identity and the project's Bhutanese roots. Its personality is configured in the Worker; the underlying foundation model is provided by Gemini. This project does not claim to have trained or fine-tuned that model.

**License:** No <code>LICENSE</code> file is currently included. Until one is added, do not assume permission to reuse, modify, redistribute or commercially exploit this code.

---

<p align="center">
  <strong>DRUKMA</strong><br>
  <sub>Talk. Connect. Belong.</sub>
</p>
