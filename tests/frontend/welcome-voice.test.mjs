import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.trim());
assert.ok(script, 'inline frontend script exists');
const start = script.indexOf('function closeWelcome(');
const end = script.indexOf('welcomeStart.addEventListener', start);
assert.notEqual(start, -1, 'welcome close function exists');
assert.notEqual(end, -1, 'welcome voice handler follows the voice function');
const source = script.slice(start, end);

function createContext() {
  const events = [];
  const sent = [];
  const store = new Map();
  const ctx = {
    isBusy: false,
    previewMode: false,
    turnInProgress: false,
    refreshRequested: false,
    playbackSources: new Set(),
    welcomeBackdrop: { hidden: false },
    welcomeStart: { focus() {} },
    portraitStage: { focus() { events.push('focus'); } },
    localStorage: {
      getItem: key => store.has(key) ? store.get(key) : null,
      setItem: (key, value) => store.set(key, value),
    },
    console,
    clearError() { events.push('clear-error'); },
    hideSpeakHint() { events.push('hide-hint'); },
    showToast(message) { events.push('toast:' + message); },
    setBusy(value) { ctx.isBusy = value; events.push(`busy:${value}`); },
    setOrbState(value) { events.push(`orb:${value}`); },
    setStatus(title) { events.push(`status:${title}`); },
    ensureAudioContext: async () => { events.push('audio-unlock'); },
    ensureLiveSession: async () => { events.push('connect-live'); },
    sendLive(payload) { sent.push(payload); events.push('send-live'); },
    waitForTurnComplete: async () => { events.push('wait-turn'); ctx.turnInProgress = false; },
    showError(message, retry) { events.push('error'); ctx.error = { message, retry }; },
    performSessionRefresh() { events.push('refresh'); },
  };
  vm.createContext(ctx);
  vm.runInContext(`${source}\nglobalThis.api={startWelcomeVoice,makeTextTurn};`, ctx);
  return { ctx, events, sent, store };
}

test('Let’s talk closes the written card, unlocks audio, connects Gemini Live, then requests spoken welcome', async () => {
  const { ctx, events, sent, store } = createContext();
  await ctx.api.startWelcomeVoice();
  assert.equal(ctx.welcomeBackdrop.hidden, true);
  assert.equal(store.get('drukma-welcome-seen-v10'), '1');
  assert.deepEqual(events.filter(x => ['audio-unlock', 'connect-live', 'send-live', 'wait-turn'].includes(x)), [
    'audio-unlock', 'connect-live', 'send-live', 'wait-turn',
  ]);
  assert.equal(sent.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(sent[0])), {
    clientContent: {
      turns: [{ role: 'user', parts: [{ text: sent[0].clientContent.turns[0].parts[0].text }] }],
      turnComplete: true,
    },
  });
  assert.match(sent[0].clientContent.turns[0].parts[0].text, /first spoken welcome now/i);
  assert.match(sent[0].clientContent.turns[0].parts[0].text, /Begin speaking immediately/i);
  assert.equal(ctx.isBusy, false, 'UI is released after the model turn completes');
  assert.equal(ctx.error, undefined);
});

test('the automatic welcome does not request microphone access', async () => {
  const { ctx, events } = createContext();
  await ctx.api.startWelcomeVoice();
  assert.equal(events.some(x => /microphone|getUserMedia/i.test(x)), false);
});

test('preview mode does not contact Gemini or attempt spoken playback', async () => {
  const { ctx, events, sent } = createContext();
  ctx.previewMode = true;
  await ctx.api.startWelcomeVoice();
  assert.equal(sent.length, 0);
  assert.equal(events.includes('connect-live'), false);
  assert.equal(events.includes('audio-unlock'), false);
});
