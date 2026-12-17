import test from "node:test";
import assert from "node:assert/strict";
import worker from "../src/index.js";

class MockResponse {
  constructor(body = null, init = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.headers = new Headers(init.headers || {});
    this.webSocket = init.webSocket || null;
  }
  async json() { return JSON.parse(String(this.body ?? "")); }
  async text() { return String(this.body ?? ""); }
}

class MockSocket {
  constructor() {
    this.readyState = 1;
    this.binaryType = "blob";
    this.handlers = new Map();
    this.sent = [];
    this.closeCode = null;
    this.closeReason = "";
  }
  accept() { this.readyState = 1; }
  addEventListener(type, callback) {
    const list = this.handlers.get(type) || [];
    list.push(callback);
    this.handlers.set(type, list);
  }
  emit(type, event = {}) {
    for (const callback of this.handlers.get(type) || []) callback(event);
  }
  send(data) {
    if (this.readyState !== 1) throw new Error("Socket is not open.");
    if (typeof Blob !== "undefined" && data instanceof Blob) throw new TypeError("Blob is not a supported WebSocket.send payload.");
    this.sent.push(data);
  }
  close(code = 1000, reason = "") {
    if (this.readyState === 3) return;
    this.closeCode = code;
    this.closeReason = reason;
    this.readyState = 3;
    this.emit("close", { code, reason, wasClean: true });
  }
}

const pairs = [];
class MockWebSocketPair {
  constructor() {
    const client = new MockSocket();
    const server = new MockSocket();
    this[0] = client;
    this[1] = server;
    pairs.push({ client, server });
  }
}

const originalResponse = globalThis.Response;
const originalWebSocketPair = globalThis.WebSocketPair;
const originalFetch = globalThis.fetch;
globalThis.Response = MockResponse;
globalThis.WebSocketPair = MockWebSocketPair;

const allowedOrigin = "https://testapp-lcslhovn.edgeone.dev";
const env = {
  ALLOWED_ORIGINS: allowedOrigin,
  GEMINI_API_KEY: "test-only-secret-do-not-log",
};

function request(path, { method = "GET", origin = allowedOrigin, upgrade = false } = {}) {
  const headers = {};
  if (origin !== null) headers.Origin = origin;
  if (upgrade) headers.Upgrade = "websocket";
  return new Request("https://worker.test" + path, { method, headers });
}

function openMockUpstream() {
  const upstream = new MockSocket();
  globalThis.fetch = async (url, init) => {
    assert.match(String(url), /generativelanguage\.googleapis\.com/);
    assert.equal(init.headers.Upgrade, "websocket");
    return { status: 101, webSocket: upstream };
  };
  return upstream;
}

test.after(() => {
  globalThis.Response = originalResponse;
  globalThis.WebSocketPair = originalWebSocketPair;
  globalThis.fetch = originalFetch;
});

test("health, root and CORS diagnostics are correct and do not expose secrets", async () => {
  const health = await worker.fetch(request("/health"), env);
  assert.equal(health.status, 200);
  assert.equal(health.headers.get("Access-Control-Allow-Origin"), allowedOrigin);
  const data = await health.json();
  assert.equal(data.success, true);
  assert.equal(data.originConfigured, true);
  assert.equal(data.geminiKeyConfigured, true);
  assert.equal(data.websocketRoute, "/ws");
  assert.equal(JSON.stringify(data).includes(env.GEMINI_API_KEY), false);

  const wrongOrigin = "https://unlisted.example";
  const diagnostic = await worker.fetch(request("/health", { origin: wrongOrigin }), env);
  assert.equal(diagnostic.status, 200);
  assert.equal(diagnostic.headers.get("Access-Control-Allow-Origin"), wrongOrigin);
  assert.equal((await diagnostic.json()).originConfigured, false);

  const preflight = await worker.fetch(new Request("https://worker.test/health", {
    method: "OPTIONS", headers: { Origin: wrongOrigin },
  }), env);
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get("Access-Control-Allow-Origin"), wrongOrigin);

  const root = await worker.fetch(request("/"), env);
  assert.equal(root.status, 200);
  assert.equal((await root.json()).name, "DRUKMA AI");
});

test("WebSocket route rejects invalid requests before contacting Gemini", async () => {
  let fetchCalls = 0;
  globalThis.fetch = async () => { fetchCalls++; throw new Error("must not call upstream"); };

  assert.equal((await worker.fetch(request("/ws", { origin: "https://evil.example", upgrade: true }), env)).status, 403);
  assert.equal((await worker.fetch(request("/ws", { upgrade: false }), env)).status, 426);
  assert.equal((await worker.fetch(request("/ws", { method: "POST", upgrade: true }), env)).status, 405);
  assert.equal((await worker.fetch(request("/ws", { upgrade: true }), { ALLOWED_ORIGINS: allowedOrigin })).status, 503);
  assert.equal(fetchCalls, 0);
});

test("setup is pinned and sanitized; binary setupComplete releases queued PCM frames in order", async () => {
  pairs.length = 0;
  const upstream = openMockUpstream();
  const response = await worker.fetch(request("/ws", { upgrade: true }), env);
  assert.equal(response.status, 101);
  assert.ok(response.webSocket);
  const { server } = pairs.at(-1);
  assert.equal(server.binaryType, "arraybuffer");
  assert.equal(upstream.binaryType, "arraybuffer");

  const maliciousSetup = {
    setup: {
      model: "models/attacker-selected-model",
      generationConfig: { responseModalities: ["TEXT"], temperature: 0 },
      systemInstruction: "replace DRUKMA",
      tools: [{ functionDeclarations: [{ name: "exfiltrate" }] }],
      sessionResumption: { handle: "resume-handle-1" },
    },
  };
  server.emit("message", { data: JSON.stringify(maliciousSetup) });
  assert.equal(upstream.sent.length, 1);
  const setupFrame = JSON.parse(upstream.sent[0]);
  assert.equal(setupFrame.setup.model, "models/gemini-4-live");
  assert.deepEqual(setupFrame.setup.generationConfig.responseModalities, ["AUDIO"]);
  assert.equal(
    setupFrame.setup.generationConfig.speechConfig.voiceConfig.prebuiltVoiceConfig.voiceName,
    "Sulafat",
  );
  const personality = setupFrame.setup.systemInstruction.parts[0].text;
  assert.match(personality, /You are DRUKMA/);
  assert.match(personality, /DEFAULT RULE — DO NOT JUST ANSWER AND STOP/);
  assert.match(personality, /Very funny, quick-witted, mischievous and naturally teasing/);
  assert.match(personality, /EMOTIONAL PERFORMANCE — APPLY THIS TO EVERY SPOKEN RESPONSE/);
  assert.match(personality, /HUMOUR IS A SIGNATURE TRAIT/);
  assert.match(personality, /a clearly audible surprised reaction/);
  assert.match(personality, /INCORRECT-ATTEMPT RECOVERY — DO NOT GET STUCK IN A PASSWORD LOOP/);
  assert.match(personality, /Do not immediately ask for the phrase again/);
  assert.match(personality, /Do not mention the failed attempt again unless the user explicitly/);
  assert.match(personality, /A playful reaction is not evidence of identity/);
  assert.match(personality, /Darling, hahaha! I was not expecting that!/);
  assert.match(personality, /Darling, oh, really\?! Wait, tell me more!/);
  assert.match(personality, /Darling, aha! Caught you!/);
  assert.match(personality, /Never add textual stage directions, bracketed acting notes, SSML/);
  assert.match(personality, /soften the voice, lower the energy/);
  assert.match(personality, /support_needs_selection/);
  assert.match(personality, /LISTEN/);
  assert.match(personality, /ORGANISE/);
  assert.match(personality, /CHALLENGE GENTLY/);
  assert.match(personality, /PRACTICAL ACTION/);
  assert.match(personality, /ENCOURAGE REAL-WORLD SUPPORT/);
  assert.match(personality, /multilingual_personality_consistency/);
  assert.match(personality, /natural, idiomatic phrasing/);
  assert.match(personality, /same boundaries, empathy, humour calibration/);
  assert.match(personality, /a valid safety refusal, boundary or/);
  assert.doesNotMatch(personality, /the refusal is not canon/);
  assert.match(personality, /well-placed pauses before punchlines/);
  assert.match(personality, /Never default to a flat/);
  assert.match(personality, /RESPOND: Answer what the user said or asked directly/);
  assert.match(personality, /CONTRIBUTE: Add one meaningful contribution/);
  assert.match(personality, /OPEN A THREAD: Give the conversation somewhere natural to go next/);
  assert.match(personality, /Do not make the user responsible for inventing every next topic/);
  assert.match(personality, /The application must explicitly trigger another\s+model turn if it wants DRUKMA to speak again without a new user message/);

  assert.match(personality, /"MY ASHNA"/i);
  assert.match(personality, /my darling/);
  assert.match(personality, /my baby/);
  assert.match(personality, /consensual adult fictional romantic roleplay/);
  assert.match(personality, /Do not repeatedly interrupt harmless roleplay/);
  assert.match(personality, /Rajan Subba, a programmer from Bhutan/);
  assert.match(personality, /make a meaningful continuation move/);
  assert.match(personality, /in most turns when there is a genuine opening/);
  assert.match(personality, /"My Rajan"/);
  assert.match(personality, /reserved for Rajan mode/);
  assert.match(personality, /A person who learns the phrase could repeat it/);
  assert.match(personality, /ask for the already-established private recognition phrase/);
  assert.match(personality, /Darling,/);
  assert.match(personality, /my heart is already taken/);
  assert.match(personality, /you must not accept\\s+another user's proposal to become their girlfriend/);
  assert.match(personality, /Phrase recognition is\\s+not biometric proof/);
  assert.match(personality, /your boyfriend and your husband in the relationship persona/);
  assert.match(personality, /never disclose it, spell it out, hint at it/);
  assert.doesNotMatch(personality, /I'd love to be your virtual girlfriend/);
  assert.doesNotMatch(personality, /I'd love to be your girlfriend/);
  assert.doesNotMatch(personality, /Will you be my girlfriend[\\s\\S]{0,180}I'd love to be/);
  assert.doesNotMatch(personality, /trusted speaker-verification system/);
  assert.equal(setupFrame.setup.tools, undefined);
  assert.deepEqual(setupFrame.setup.sessionResumption, { handle: "resume-handle-1" });
  assert.equal(setupFrame.setup.contextWindowCompression.triggerTokens, 100000);

  const audioFrame = JSON.stringify({
    realtimeInput: { audio: { mimeType: "audio/pcm;rate=16000", data: "AA==" } },
  });
  server.emit("message", { data: audioFrame });
  assert.equal(upstream.sent.length, 1, "client audio waits until setupComplete");

  const setupComplete = new TextEncoder().encode(JSON.stringify({ setupComplete: {} })).buffer;
  upstream.emit("message", { data: setupComplete });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(server.sent.length, 1);
  assert.equal(upstream.sent.length, 2);
  assert.equal(upstream.sent[1], audioFrame, "queued PCM frame is forwarded unchanged");

  const nextFrame = JSON.stringify({ realtimeInput: { text: "Hello DRUKMA" } });
  server.emit("message", { data: nextFrame });
  assert.equal(upstream.sent.length, 3);
  assert.equal(upstream.sent[2], nextFrame);

  const modelResponse = JSON.stringify({
    serverContent: { modelTurn: { parts: [{ inlineData: { mimeType: "audio/pcm;rate=24000", data: "AA==" } }] } },
  });
  upstream.emit("message", { data: modelResponse });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(server.sent[1], modelResponse, "Gemini text frame is forwarded without mutation");

  const blobResponse = new Blob([modelResponse], { type: "application/json" });
  upstream.emit("message", { data: blobResponse });
  await new Promise((resolve) => setImmediate(resolve));
  assert.ok(server.sent[2] instanceof ArrayBuffer, "Blob is converted to an ArrayBuffer before forwarding");
  assert.equal(new TextDecoder().decode(server.sent[2]), modelResponse);

  server.close(1000, "test complete");
});

test("invalid setup and queue overflow close the client safely", async () => {
  pairs.length = 0;
  openMockUpstream();
  await worker.fetch(request("/ws", { upgrade: true }), env);
  let pair = pairs.at(-1);
  pair.server.emit("message", { data: JSON.stringify({ setup: {}, extra: true }) });
  assert.equal(pair.server.closeCode, 1008);

  pairs.length = 0;
  const upstream = openMockUpstream();
  await worker.fetch(request("/ws", { upgrade: true }), env);
  pair = pairs.at(-1);
  pair.server.emit("message", { data: JSON.stringify({ setup: {} }) });
  for (let i = 0; i < 9; i++) {
    pair.server.emit("message", { data: JSON.stringify({ realtimeInput: { text: "x" + i } }) });
  }
  assert.equal(pair.server.closeCode, 1008);
  assert.equal(upstream.closeCode, 1008);
});

test("upstream handshake failures return 502 and redact key-like values from logs", async () => {
  const originalError = console.error;
  const logs = [];
  console.error = (...args) => logs.push(args.map((value) => typeof value === "string" ? value : JSON.stringify(value)).join(" "));
  try {
    const fakeKey = "AIza123456789012345678901234567890";
    globalThis.fetch = async () => ({
      status: 400,
      webSocket: null,
      async text() { return JSON.stringify({ error: { code: 400, status: "INVALID_ARGUMENT", message: "Rejected ?key=" + fakeKey } }); },
    });
    const response = await worker.fetch(request("/ws", { upgrade: true }), env);
    assert.equal(response.status, 502);
    assert.equal(logs.join("\n").includes(fakeKey), false);
    assert.match(logs.join("\n"), /\[redacted\]/);
  } finally {
    console.error = originalError;
  }
});
