const GEMINI_LIVE_ENDPOINT =
  "https://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContent";

const LIVE_MODEL = "gemini-4-live";

const MAX_CLIENT_FRAME_BYTES = 1024 * 1024;
const MAX_QUEUED_FRAMES = 8;
const MAX_QUEUED_BYTES = 2 * 1024 * 1024;
const UPSTREAM_CONNECT_TIMEOUT_MS = 12_000;
const SETUP_TIMEOUT_MS = 25_000;
const SESSION_WARNING_MS = 8 * 60 * 1000 + 30_000;
const MAX_SESSION_MS = 9 * 60 * 1000 + 30_000;

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function getAllowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function corsHeaders(request, env) {
  const origin = request.headers.get("Origin");
  const headers = {
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };

  if (origin && getAllowedOrigins(env).includes(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "GET, OPTIONS";
    headers["Access-Control-Allow-Headers"] = "Content-Type";
  }

  return headers;
}

function healthResponse(data, request, env) {
  return new Response(JSON.stringify(data), {
    status: 200,
    headers: {
      ...corsHeaders(request, env),
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function isAllowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  const allowed = getAllowedOrigins(env);
  return Boolean(origin && allowed.includes(origin));
}

function getTextFrameSize(value) {
  return new TextEncoder().encode(value).byteLength;
}

function prepareSetupFrame(raw) {
  if (typeof raw !== "string") {
    throw new Error("The setup message must be JSON text.");
  }
  if (getTextFrameSize(raw) > MAX_CLIENT_FRAME_BYTES) {
    throw new Error("The setup message is too large.");
  }

  let message;
  try {
    message = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON setup message.");
  }

  if (
    !message ||
    typeof message !== "object" ||
    Array.isArray(message) ||
    Object.keys(message).length !== 1 ||
    !message.setup ||
    typeof message.setup !== "object" ||
    Array.isArray(message.setup)
  ) {
    throw new Error("The first message must contain a valid setup object.");
  }

  message.setup.model = `models/${LIVE_MODEL}`;
  return JSON.stringify(message);
}

function safeClose(socket, code = 1000, reason = "Connection closed.") {
  try {
    // In allowHalfOpen mode, a peer-initiated close leaves the socket in
    // CLOSING. Calling close() is required to complete that handshake.
    if (socket && (socket.readyState === 1 || socket.readyState === 2)) {
      socket.close(code, reason.slice(0, 120));
    }
  } catch {
    // The peer may already have completed the close handshake.
  }
}

function allowedCloseCode(code) {
  return (
    Number.isInteger(code) &&
    (
      (code >= 1000 && code <= 1014 && ![1004, 1005, 1006].includes(code)) ||
      (code >= 3000 && code <= 4999)
    )
  );
}

function logUpstreamFailure(stage, error) {
  const message = String(error?.message || error || "Unknown error")
    .replace(/([?&]key=)[^&\s]+/gi, "$1[redacted]")
    .slice(0, 500);
  console.error("[DRUKMA] Gemini upstream failure", {
    stage,
    name: error?.name || "Error",
    message,
  });
}

async function handleLiveSocket(request, env) {
  if (request.method !== "GET") {
    return jsonResponse({ error: "Method not allowed." }, 405);
  }

  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return jsonResponse({ error: "WebSocket upgrade required." }, 426);
  }

  if (!isAllowedOrigin(request, env)) {
    return jsonResponse({ error: "Origin not allowed." }, 403);
  }

  if (!env.GEMINI_API_KEY) {
    console.error("[DRUKMA] GEMINI_API_KEY is not configured.");
    return jsonResponse({ error: "Server configuration is incomplete." }, 503);
  }

  let upstreamResponse;
  const connectController = new AbortController();
  const connectTimer = setTimeout(
    () => connectController.abort("Gemini WebSocket handshake timed out."),
    UPSTREAM_CONNECT_TIMEOUT_MS
  );

  try {
    const upstreamUrl =
      `${GEMINI_LIVE_ENDPOINT}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

    upstreamResponse = await fetch(upstreamUrl, {
      headers: { Upgrade: "websocket" },
      signal: connectController.signal,
    });
  } catch (error) {
    logUpstreamFailure("websocket_handshake", error);
    clearTimeout(connectTimer);
    return jsonResponse(
      { error: "The AI service connection failed or timed out." },
      502
    );
  } finally {
    clearTimeout(connectTimer);
  }

  const upstreamSocket = upstreamResponse.webSocket;
  if (upstreamResponse.status !== 101 || !upstreamSocket) {
    let providerError = null;
    try {
      const body = await upstreamResponse.text();
      try {
        const parsed = JSON.parse(body);
        providerError = {
          code: parsed?.error?.code,
          status: parsed?.error?.status,
          message: String(parsed?.error?.message || "").slice(0, 300),
        };
      } catch {
        providerError = { message: body.slice(0, 300) };
      }
    } catch {
      providerError = { message: "Provider error body unavailable." };
    }

    console.error("[DRUKMA] Gemini rejected WebSocket handshake", {
      httpStatus: upstreamResponse.status,
      providerError,
    });

    return jsonResponse(
      { error: "The AI service rejected the WebSocket connection." },
      502
    );
  }

  const pair = new WebSocketPair();
  const clientSocket = pair[0];
  const serverSocket = pair[1];

  serverSocket.accept({ allowHalfOpen: true });
  upstreamSocket.accept({ allowHalfOpen: true });

  let setupReceived = false;
  let setupReady = false;
  let closed = false;

  const queuedFrames = [];
  let queuedBytes = 0;
  let setupTimer;
  let sessionTimer;
  let sessionWarningTimer;

  function clearTimers() {
    clearTimeout(setupTimer);
    clearTimeout(sessionTimer);
    clearTimeout(sessionWarningTimer);
  }

  function closeBoth(code = 1000, reason = "Connection closed.") {
    if (closed) return;
    closed = true;
    clearTimers();
    safeClose(serverSocket, code, reason);
    safeClose(upstreamSocket, code, reason);
  }

  // Do not leave an accepted client connection idle indefinitely before setup.
  setupTimer = setTimeout(() => {
    console.error("[DRUKMA] Client did not send the initial setup message in time.");
    closeBoth(1008, "Setup message timed out.");
  }, SETUP_TIMEOUT_MS);

  function flushQueue() {
    if (!setupReady || closed) return;

    while (queuedFrames.length > 0) {
      const frame = queuedFrames.shift();
      try {
        upstreamSocket.send(frame);
      } catch (error) {
        logUpstreamFailure("queued_message_forward", error);
        closeBoth(1011, "Could not forward client message.");
        return;
      }
    }
    queuedBytes = 0;
  }

  serverSocket.addEventListener("message", (event) => {
    if (closed) return;

    if (typeof event.data !== "string") {
      closeBoth(1008, "Only JSON text messages are accepted.");
      return;
    }

    const frameSize = getTextFrameSize(event.data);
    if (frameSize > MAX_CLIENT_FRAME_BYTES) {
      closeBoth(1009, "Message is too large.");
      return;
    }

    if (!setupReceived) {
      let setupFrame;
      try {
        setupFrame = prepareSetupFrame(event.data);
      } catch {
        closeBoth(1008, "Invalid setup message.");
        return;
      }

      setupReceived = true;
      clearTimeout(setupTimer);
      try {
        upstreamSocket.send(setupFrame);
      } catch (error) {
        logUpstreamFailure("setup_message_send", error);
        closeBoth(1011, "Could not send setup message.");
        return;
      }

      setupTimer = setTimeout(() => {
        console.error("[DRUKMA] Gemini setupComplete was not received in time.");
        closeBoth(1011, "AI setup timed out.");
      }, SETUP_TIMEOUT_MS);
      return;
    }

    if (!setupReady) {
      if (
        queuedFrames.length >= MAX_QUEUED_FRAMES ||
        queuedBytes + frameSize > MAX_QUEUED_BYTES
      ) {
        closeBoth(1008, "Too many messages before setup completed.");
        return;
      }
      queuedFrames.push(event.data);
      queuedBytes += frameSize;
      return;
    }

    try {
      upstreamSocket.send(event.data);
    } catch (error) {
      logUpstreamFailure("client_message_forward", error);
      closeBoth(1011, "Could not forward client message.");
    }
  });

  upstreamSocket.addEventListener("message", (event) => {
    if (closed) return;

    if (typeof event.data === "string") {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        // Forward non-JSON text unchanged.
      }

      if (message?.setupComplete) {
        setupReady = true;
        clearTimeout(setupTimer);
      }

      if (message?.error) {
        try {
          serverSocket.send(event.data);
        } catch {
          // Client may already be disconnected.
        }
        closeBoth(1011, "The AI service returned an error.");
        return;
      }
    }

    try {
      serverSocket.send(event.data);
    } catch (error) {
      logUpstreamFailure("upstream_response_forward", error);
      closeBoth(1011, "Could not forward AI response.");
      return;
    }

    if (setupReady) flushQueue();
  });

  serverSocket.addEventListener("close", (event) => {
    const code = allowedCloseCode(event.code) ? event.code : 1000;
    const reason = event.reason || "Client disconnected.";
    closeBoth(code, reason);
  });

  upstreamSocket.addEventListener("close", (event) => {
    const code = allowedCloseCode(event.code) ? event.code : 1011;
    const reason = event.reason || "AI connection closed.";
    closeBoth(code, reason);
  });

  serverSocket.addEventListener("error", (event) => {
    logUpstreamFailure("client_websocket", event?.error || "Client socket error");
    closeBoth(1011, "Client WebSocket error.");
  });

  upstreamSocket.addEventListener("error", (event) => {
    logUpstreamFailure("gemini_websocket", event?.error || "Upstream socket error");
    closeBoth(1011, "AI WebSocket error.");
  });

  sessionWarningTimer = setTimeout(() => {
    if (closed) return;
    try {
      serverSocket.send(JSON.stringify({
        drukmaControl: {
          type: "session_warning",
          message: "The voice connection is approaching its refresh limit.",
          reconnectWithinMs: 45_000,
        },
      }));
    } catch (error) {
      logUpstreamFailure("session_warning_send", error);
    }
  }, SESSION_WARNING_MS);

  sessionTimer = setTimeout(() => {
    closeBoth(1012, "Connection refresh deadline reached.");
  }, MAX_SESSION_MS);

  return new Response(null, {
    status: 101,
    webSocket: clientSocket,
  });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders(request, env),
      });
    }

    if (url.pathname === "/" && request.method === "GET") {
      return jsonResponse({
        name: "DRUKMA AI",
        status: "online",
        message: "DRUKMA backend is online.",
      });
    }

    if (url.pathname === "/health" && request.method === "GET") {
      return healthResponse({
        success: true,
        status: "ok",
        service: "drukma-ai-api",
        timestamp: new Date().toISOString(),
      }, request, env);
    }

    if (url.pathname === "/ws") {
      return handleLiveSocket(request, env);
    }

    return jsonResponse({ error: "Not found." }, 404);
  },
};
