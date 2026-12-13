/**
 * DRUKMA AI backend (Cloudflare Worker).
 *
 * Endpoints:
 *   GET /      - service banner
 *   GET /health - health probe
 *   GET /ws     - WebSocket proxy to the Gemini Live API (browser <-> Gemini)
 *
 * The Gemini API key never leaves the Worker. It is read from the
 * GEMINI_API_KEY secret and is added to the upstream URL on the server side.
 */

const GEMINI_LIVE_ENDPOINT =
  "wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

// Documented Live model IDs (Gemini Developer API): "gemini-3.8-live",
// "gemini-live-2.5-flash-native-audio". "gemini-4-live" is not a published
// Live model ID, so the model stays configurable through the
// GEMINI_LIVE_MODEL variable and this documented ID is the fallback.
const DEFAULT_LIVE_MODEL = "gemini-3.8-live";

const MAX_CLIENT_FRAME_BYTES = 1024 * 1024; // 1 MiB per client frame

function jsonResponse(body, status) {
  return Response.json(body, { status });
}

/**
 * The first browser frame must be the Gemini "setup" message. The model is
 * forced here, so a browser can never pick a model or smuggle in credentials.
 * Returns the serialized frame, or null when the frame is not a valid setup.
 */
function prepareSetupFrame(raw, model) {
  if (typeof raw !== "string") return null;

  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    return null;
  }

  if (message === null || typeof message !== "object" || Array.isArray(message)) {
    return null;
  }

  const keys = Object.keys(message);
  if (keys.length !== 1 || keys[0] !== "setup") return null;

  const setup = message.setup;
  if (setup === null || typeof setup !== "object" || Array.isArray(setup)) {
    return null;
  }

  setup.model = `models/${model}`;
  return JSON.stringify(message);
}

function frameSize(data) {
  if (typeof data === "string") return data.length;
  if (data && typeof data.byteLength === "number") return data.byteLength;
  return 0;
}

async function handleLiveSocket(request, env) {
  if (request.method !== "GET") {
    return jsonResponse(
      {
        error: "Method Not Allowed",
        message: "The live voice endpoint accepts GET requests only."
      },
      405
    );
  }

  const upgrade = request.headers.get("Upgrade");
  if (!upgrade || upgrade.toLowerCase() !== "websocket") {
    return jsonResponse(
      {
        error: "Upgrade Required",
        message: "The live voice endpoint accepts WebSocket connections only."
      },
      426
    );
  }

  const apiKey = env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse(
      {
        error: "Service Unavailable",
        message: "The live voice service is not configured yet."
      },
      503
    );
  }

  const model = env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL;

  let upstreamResponse;
  try {
    upstreamResponse = await fetch(
      `${GEMINI_LIVE_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
      { headers: { Upgrade: "websocket" } }
    );
  } catch {
    // Never log the failing URL: it carries the API key.
    console.log("drukma live: upstream connection failed");
    return jsonResponse(
      {
        error: "Bad Gateway",
        message: "The live voice service is not reachable right now."
      },
      502
    );
  }

  const upstream = upstreamResponse.webSocket;
  if (!upstream) {
    console.log("drukma live: upstream did not return a WebSocket");
    return jsonResponse(
      {
        error: "Bad Gateway",
        message: "The live voice service did not accept the session."
      },
      502
    );
  }

  const pair = new WebSocketPair();
  const browser = pair[1];
  const client = pair[0];

  browser.accept();
  upstream.accept();

  let closed = false;
  let setupDone = false;

  const closeBoth = (code, reason) => {
    if (closed) return;
    closed = true;
    try {
      browser.close(code, reason);
    } catch {
      // The socket may already be gone.
    }
    try {
      upstream.close(code, reason);
    } catch {
      // The socket may already be gone.
    }
  };

  browser.addEventListener("message", (event) => {
    if (closed) return;

    const data = event.data;
    if (frameSize(data) > MAX_CLIENT_FRAME_BYTES) {
      closeBoth(1009, "Message too large");
      return;
    }

    let frame;
    if (!setupDone) {
      frame = prepareSetupFrame(data, model);
      if (frame === null) {
        closeBoth(1008, "The first message must be a valid setup message");
        return;
      }
      setupDone = true;
    } else {
      if (typeof data !== "string") {
        closeBoth(1003, "Binary frames are not supported");
        return;
      }
      frame = data;
    }

    try {
      upstream.send(frame);
    } catch {
      closeBoth(1011, "The live voice service stopped receiving data");
    }
  });

  upstream.addEventListener("message", (event) => {
    if (closed) return;
    try {
      browser.send(event.data);
    } catch {
      closeBoth(1011, "The browser connection stopped receiving data");
    }
  });

  browser.addEventListener("close", (event) => {
    closeBoth(event.code === 1000 ? 1000 : 1001, "Client closed the session");
  });

  browser.addEventListener("error", () => {
    closeBoth(1011, "Browser connection error");
  });

  upstream.addEventListener("close", (event) => {
    closeBoth(event.code === 1000 ? 1000 : 1011, "Live voice session ended");
  });

  upstream.addEventListener("error", () => {
    closeBoth(1011, "Live voice service error");
  });

  return new Response(null, { status: 101, webSocket: client });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/") {
      return Response.json({
        name: "DRUKMA AI",
        status: "initializing",
        message: "DRUKMA backend is online."
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return Response.json({
        status: "ok",
        service: "drukma-ai-api",
        timestamp: new Date().toISOString()
      });
    }

    if (url.pathname === "/ws") {
      return handleLiveSocket(request, env);
    }

    return Response.json(
      {
        error: "Not Found",
        message: "The requested endpoint does not exist."
      },
      { status: 404 }
    );
  }
};
