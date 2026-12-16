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

function jsonResponse(data, request, env, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: corsHeaders(request, env),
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
    "Content-Type": "application/json; charset=utf-8",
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

function isAllowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && getAllowedOrigins(env).includes(origin));
}

function getTextFrameSize(value) {
  return new TextEncoder().encode(value).byteLength;
}

function prepareSetupFrame(raw) {
  if (typeof raw !== "string") throw new Error("The setup message must be JSON text.");
  if (getTextFrameSize(raw) > MAX_CLIENT_FRAME_BYTES) throw new Error("The setup message is too large.");
  let message;
  try { message = JSON.parse(raw); }
  catch { throw new Error("Invalid JSON setup message."); }
  if (!message || typeof message !== "object" || Array.isArray(message) ||
      Object.keys(message).length !== 1 || !message.setup ||
      typeof message.setup !== "object" || Array.isArray(message.setup)) {
    throw new Error("The first message must contain a valid setup object.");
  }
  const requestedHandle = message.setup.sessionResumption?.handle;
  const safeSetup = {
    model: `models/${LIVE_MODEL}`,
    generationConfig: { responseModalities: ["AUDIO"] },
    sessionResumption: typeof requestedHandle === "string" && requestedHandle.length > 0
      ? { handle: requestedHandle }
      : {},
    contextWindowCompression: {
      triggerTokens: 100000,
      slidingWindow: { targetTokens: 80000 },
    },
  };
  return JSON.stringify({ setup: safeSetup });
}

function safeClose(socket, code = 1000, reason = "Connection closed.") {
  try {
    if (socket && (socket.readyState === 1 || socket.readyState === 2)) {
      socket.close(code, reason.slice(0, 120));
    }
  } catch { /* The peer may already have completed the close handshake. */ }
}

function allowedCloseCode(code) {
  return Number.isInteger(code) &&
    ((code >= 1000 && code <= 1014 && ![1004, 1005, 1006].includes(code)) ||
     (code >= 3000 && code <= 4999));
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


function sanitizeProviderText(value) {
  return String(value || "")
    .replace(/([?&]key=)[^&\\s]+/gi, "$1[redacted]")
    .replace(/AIza[0-9A-Za-z_-]{20,}/g, "[redacted]")
    .slice(0, 300);
}

function logGeminiSetupEvent(event, parsedMessage, sequence) {
  const data = event?.data;
  const summary = {
    sequence,
    dataType: typeof data,
    byteLength: typeof data === "string" ? getTextFrameSize(data) : undefined,
    topLevelKeys: parsedMessage && typeof parsedMessage === "object"
      ? Object.keys(parsedMessage).slice(0, 20)
      : [],
    setupComplete: Boolean(parsedMessage?.setupComplete),
    hasError: Boolean(parsedMessage?.error),
  };
  if (parsedMessage?.error) {
    summary.providerError = {
      code: parsedMessage.error.code,
      status: parsedMessage.error.status,
      message: sanitizeProviderText(parsedMessage.error.message),
    };
  }
  console.info("[DRUKMA] Gemini setup diagnostic", summary);
}

async function handleLiveSocket(request, env) {
  if (request.method !== "GET") return jsonResponse({ error: "Method not allowed." }, request, env, 405);
  if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket") {
    return jsonResponse({ error: "WebSocket upgrade required." }, request, env, 426);
  }
  if (!isAllowedOrigin(request, env)) return jsonResponse({ error: "Origin not allowed." }, request, env, 403);
  if (!env.GEMINI_API_KEY) return jsonResponse({ error: "Server configuration is incomplete." }, request, env, 503);

  let upstreamResponse;
  const connectController = new AbortController();
  const connectTimer = setTimeout(() => connectController.abort("Gemini WebSocket handshake timed out."), UPSTREAM_CONNECT_TIMEOUT_MS);
  try {
    const upstreamUrl = `${GEMINI_LIVE_ENDPOINT}?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;
    upstreamResponse = await fetch(upstreamUrl, {
      headers: { Upgrade: "websocket" },
      signal: connectController.signal,
    });
  } catch (error) {
    logUpstreamFailure("websocket_handshake", error);
    clearTimeout(connectTimer);
    return jsonResponse({ error: "The AI service connection failed or timed out." }, request, env, 502);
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
      } catch { providerError = { message: body.slice(0, 300) }; }
    } catch { providerError = { message: "Provider error body unavailable." }; }
    console.error("[DRUKMA] Gemini rejected WebSocket handshake", {
      httpStatus: upstreamResponse.status,
      providerError,
    });
    return jsonResponse({ error: "The AI service rejected the WebSocket connection." }, request, env, 502);
  }

  console.info("[DRUKMA] Gemini WebSocket handshake accepted", {
    httpStatus: upstreamResponse.status,
    model: LIVE_MODEL,
  });

  const pair = new WebSocketPair();
  const clientSocket = pair[0];
  const serverSocket = pair[1];
  serverSocket.accept({ allowHalfOpen: true });
  upstreamSocket.accept({ allowHalfOpen: true });

  let setupReceived = false;
  let setupReady = false;
  let setupDiagnosticCount = 0;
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
  setupTimer = setTimeout(() => {
    console.error("[DRUKMA] Client did not send the initial setup message in time.");
    closeBoth(1008, "Setup message timed out.");
  }, SETUP_TIMEOUT_MS);

  function flushQueue() {
    if (!setupReady || closed) return;
    while (queuedFrames.length > 0) {
      const frame = queuedFrames.shift();
      try { upstreamSocket.send(frame); }
      catch (error) {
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
      try { setupFrame = prepareSetupFrame(event.data); }
      catch {
        closeBoth(1008, "Invalid setup message.");
        return;
      }
      setupReceived = true;
      clearTimeout(setupTimer);
      try { upstreamSocket.send(setupFrame); }
      catch (error) {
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
      if (queuedFrames.length >= MAX_QUEUED_FRAMES || queuedBytes + frameSize > MAX_QUEUED_BYTES) {
        closeBoth(1008, "Too many messages before setup completed.");
        return;
      }
      queuedFrames.push(event.data);
      queuedBytes += frameSize;
      return;
    }
    try { upstreamSocket.send(event.data); }
    catch (error) {
      logUpstreamFailure("client_message_forward", error);
      closeBoth(1011, "Could not forward client message.");
    }
  });

  upstreamSocket.addEventListener("message", (event) => {
    if (closed) return;
    let message;
    if (typeof event.data === "string") {
      try { message = JSON.parse(event.data); }
      catch { /* Forward non-JSON text unchanged. */ }
    }
    if (!setupReady && setupDiagnosticCount < 3) {
      setupDiagnosticCount += 1;
      logGeminiSetupEvent(event, message, setupDiagnosticCount);
    }
    if (typeof event.data === "string") {
      if (message?.setupComplete) {
        setupReady = true;
        clearTimeout(setupTimer);
      }
      if (message?.error) {
        try { serverSocket.send(event.data); } catch { /* Client may be disconnected. */ }
        closeBoth(1011, "The AI service returned an error.");
        return;
      }
    }
    try { serverSocket.send(event.data); }
    catch (error) {
      logUpstreamFailure("upstream_response_forward", error);
      closeBoth(1011, "Could not forward AI response.");
      return;
    }
    if (setupReady) flushQueue();
  });

  serverSocket.addEventListener("close", (event) => {
    const code = allowedCloseCode(event.code) ? event.code : 1000;
    closeBoth(code, event.reason || "Client disconnected.");
  });
  upstreamSocket.addEventListener("close", (event) => {
    console.error("[DRUKMA] Gemini upstream WebSocket closed", {
      code: event.code,
      reason: sanitizeProviderText(event.reason),
      wasClean: event.wasClean,
      setupReady,
    });
    const code = allowedCloseCode(event.code) ? event.code : 1011;
    closeBoth(code, event.reason || "AI connection closed.");
  });
  serverSocket.addEventListener("error", (event) => {
    logUpstreamFailure("client_websocket", event?.error || "Client socket error");
    closeBoth(1011, "Client WebSocket error.");
  });
  upstreamSocket.addEventListener("error", (event) => {
    console.error("[DRUKMA] Gemini upstream WebSocket error event", {
      name: event?.error?.name || "WebSocketError",
      message: sanitizeProviderText(event?.error?.message || "No error detail provided."),
      setupReady,
    });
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
    } catch (error) { logUpstreamFailure("session_warning_send", error); }
  }, SESSION_WARNING_MS);
  sessionTimer = setTimeout(() => closeBoth(1012, "Connection refresh deadline reached."), MAX_SESSION_MS);

  return new Response(null, { status: 101, webSocket: clientSocket });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS" && url.pathname === "/health") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    if (url.pathname === "/" && request.method === "GET") {
      return jsonResponse({ name: "DRUKMA AI", status: "online", message: "DRUKMA backend is online." }, request, env);
    }
    if (url.pathname === "/health" && request.method === "GET") {
      const requestOrigin = request.headers.get("Origin");
      return new Response(JSON.stringify({
        success: true,
        status: "ok",
        service: "drukma-ai-api",
        originConfigured: requestOrigin ? isAllowedOrigin(request, env) : null,
        geminiKeyConfigured: Boolean(env.GEMINI_API_KEY),
        websocketRoute: "/ws",
        timestamp: new Date().toISOString(),
      }), { status: 200, headers: corsHeaders(request, env) });
    }
    if (url.pathname === "/ws") return handleLiveSocket(request, env);
    return jsonResponse({ error: "Not found." }, request, env, 404);
  },
};
