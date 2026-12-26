![The Crimson Sanctuary — a Bhutan-inspired Himalayan nightscape](assets/drukma-hero.svg)

![DRUKMA voice companion mark: microphone, sound waves and conversation bubble](assets/drukma-mark.svg)

<p align="center"><strong>THE CRIMSON SANCTUARY &nbsp;·&nbsp; A BHUTAN-INSPIRED AI COMPANION</strong></p>

<h1 align="center">DRUKMA</h1>

<p align="center"><em>Your AI. Your world. Your command.</em></p>

<p align="center">━━━━━━━━━━━━━━━━━━━━ ✦ ━━━━━━━━━━━━━━━━━━━━</p>

<p align="center"><strong>More than a conversation. A presence you can speak with.</strong></p>

<p align="center">A voice-first AI companion shaped around natural conversation, thoughtful responses and a world inspired by the spirit of Bhutan.</p>

<p align="center"><em>Speak freely. Listen closely. Let the conversation flow.</em></p>

<p align="center">◈ &nbsp; REAL-TIME VOICE &nbsp;&nbsp; · &nbsp;&nbsp; ◈ &nbsp; NATURAL CONVERSATION &nbsp;&nbsp; · &nbsp;&nbsp; ◈ &nbsp; MOBILE-FIRST</p>

<p align="center">[**ENTER THE EXPERIENCE ↗**](https://rjr12-blip.github.io/drukma-ai/) &nbsp; · &nbsp; [**WATCH THE DEMO**](https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4) &nbsp; · &nbsp; [**DEVELOPER GUIDE**](docs/DEVELOPMENT.md)</p>

<p align="center"><sub>VOICE · PRESENCE · CONNECTION</sub></p>

---

## A different kind of interface

DRUKMA is an experimental AI companion built around **real-time spoken conversation**. Voice is not an afterthought or a small button beside a chat box. It is the centre of the experience: listen, respond, and keep the conversation moving.

Its visual identity takes inspiration from Bhutanese landscapes and architecture: deep crimson skies, Himalayan silhouettes, warm sanctuary light, and jade accents. The product is designed to feel calm, personal, and immersive without losing sight of the technology underneath.

The project has two connected parts:

| The experience | The voice gateway |
|---|---|
| A mobile-first browser interface built with HTML, CSS and JavaScript. | A Cloudflare Worker that brokers the browser's WebSocket connection to Gemini Live. |
| Handles the interface, microphone capture, audio processing and playback. | Protects the provider credential and relays live conversation events. |

## Inside the sanctuary

The artwork below presents DRUKMA's visual direction and companion concept. These are **concept artworks**, not screenshots or proof of a live session.

| The companion | The sanctuary |
|---|---|
| ![DRUKMA companion portrait artwork](assets/companion-portrait.webp) | ![DRUKMA sanctuary scene artwork](assets/companion-scene.webp) |
| **A presence to talk to** | **A world to return to** |

| Listening | Thinking |
|---|---|
| ![Listening state concept artwork](assets/listening.webp) | ![Thinking state concept artwork](assets/thinking.webp) |

| Speaking | Voice identity |
|---|---|
| ![Speaking state concept artwork](assets/speaking.webp) | ![Voice identity concept artwork](assets/voice-identity.webp) |

Additional atmosphere studies: [Night sanctuary](assets/night-sanctuary.webp) · [Quiet valley](assets/quiet-valley.webp) · [Environment study](assets/environment.webp)

![Crimson and amber editorial divider](assets/section-divider.svg)

## See the experience

[![DRUKMA demonstration video poster — select to play the original recording](assets/demo-poster.svg)](https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4)

**[▶ PLAY THE DRUKMA DEMONSTRATION — MP4](https://raw.githubusercontent.com/rjr12-blip/drukma-ai/main/assets/drukma-demo-720p.mp4)**

The original 720p MP4 is stored at `assets/drukma-demo-720p.mp4` in this repository. The poster is only a clickable cover image; it is not a substitute for the recording. GitHub does not provide a dependable inline video player inside README files, so selecting the poster or the play link opens the actual MP4 file. If the GitHub app previews it as a download, open the link in your phone's browser or video player.

## Designed around voice

- **Real-time voice interaction** — stream spoken input and receive spoken AI responses through a live session.
- **Voice and text input** — support spoken conversation and typed turns in the browser experience.
- **A distinct companion character** — guide tone and conversational behaviour through a server-side system instruction.
- **Mobile-first interaction** — design for touch, microphone permissions and smaller screens.
- **A separate backend gateway** — keep the provider API key on the Worker side rather than exposing it in public frontend code.
- **Regression testing** — validate important frontend and Worker behaviour during development.

## The voice journey

![DRUKMA voice pipeline illustration](assets/voice-flow.svg)

1. **Speak** — the browser captures microphone audio.
2. **Stream** — audio is prepared and sent through the browser-to-Worker WebSocket.
3. **Understand and respond** — the Worker relays the live session to Gemini Live.
4. **Listen** — the browser receives and plays the assistant's audio response.

## Under the surface

A deliberately small stack, with clear responsibilities.

~~~mermaid
flowchart LR
    A["Browser experience\nindex.html"] <-->|"WebSocket · /ws"| B["Cloudflare Worker\nsrc/index.js"]
    B <-->|"Live session"| C["Gemini Live API"]
    A --> D["Microphone · Web Audio · Speaker"]
~~~

The browser owns the interface and audio experience. The Worker validates the browser origin, keeps the provider credential server-side, opens the upstream Live API connection and relays conversation events. GitHub Pages can host the static frontend; it does not run the Worker.

## Technology

| Technology | Responsibility |
|---|---|
| HTML, CSS and JavaScript | Lightweight browser interface without a frontend framework. |
| MediaDevices and Web Audio API | Microphone capture, audio processing and playback. |
| AudioWorklet | Process microphone audio without blocking the main interface thread. |
| WebSocket | Two-way communication for live conversation events. |
| Cloudflare Workers | Server-side gateway and provider-key protection. |
| Gemini Live API | Real-time conversational model connection. |
| Node.js test runner and Wrangler | Regression tests and Worker development/deployment. |

## Run it locally

**Requirements:** Node.js 22.19.0 or newer, npm, a Gemini API key with access to the configured Live API model, and a Cloudflare account for remote Worker deployment.

**1 — Clone and install**

~~~bash
git clone https://github.com/rjr12-blip/drukma-ai.git
cd drukma-ai
npm ci
~~~

**2 — Create local Worker secrets**

~~~bash
cp .env.example .dev.vars
~~~

Add your own values to `.dev.vars`:

~~~dotenv
GEMINI_API_KEY=your_real_gemini_api_key
ALLOWED_ORIGINS=http://localhost:8080
~~~

**3 — Start the Worker**

~~~bash
npm run dev:test
~~~

**4 — Serve the frontend** from the repository root in another terminal:

~~~bash
python -m http.server 8080
~~~

**5 — Open the experience**

Visit `http://localhost:8080` and allow microphone access.

The browser origin must match an entry in `ALLOWED_ORIGINS`. Never commit `.dev.vars` or place your API key in frontend code.

For full Worker configuration, deployment, tests, audio details and troubleshooting, read the [Developer guide](docs/DEVELOPMENT.md).

## Security, privacy and current limits

A few boundaries are important:

- The Gemini API key belongs in a Cloudflare Worker secret or local `.dev.vars` file—not in the browser or Git.
- Origin validation filters browser origins; **it is not user authentication**. A custom client can forge an Origin header.
- The current project has no user accounts and no per-user quotas or rate limiting. It should not be treated as protected for unrestricted public usage.
- Voice sessions have a configured maximum duration. Session resumption, when available, is not permanent personal memory or durable conversation history.
- A conversational identity phrase is not speaker recognition, biometric verification or secure authentication.
- Live operation depends on provider access to the configured `gemini-4-live` model, account limits, network conditions, browser support and microphone permissions.
- Automated tests use mocked upstream behaviour. They do not prove that the live provider, deployed Worker or every physical device works end to end.

See the [Developer guide](docs/DEVELOPMENT.md) for the detailed security notes and operational configuration.

## Project

**Created by Rajan Subba** · [Source code](https://github.com/rjr12-blip/drukma-ai)

DRUKMA takes inspiration from Bhutan's Druk identity and the project's Bhutanese roots. Its personality is configured in the Worker; the underlying foundation model is provided by Gemini. This project does not claim to have trained or fine-tuned that model.

**License:** No `LICENSE` file is currently included. Until one is added, do not assume permission to reuse, modify, redistribute or commercially exploit this code.

---

*DRUKMA — Talk. Connect. Belong.*
