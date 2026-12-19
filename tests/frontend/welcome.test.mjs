import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const root = path.resolve(import.meta.dirname, '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const script = [...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).find(s => s.trim());
assert.ok(script, 'inline frontend script exists');
const start = script.indexOf('function openWelcome()');
const end = script.indexOf('welcomeStart.addEventListener', start);
assert.notEqual(start, -1, 'openWelcome exists');
assert.notEqual(end, -1, 'welcome handlers follow the welcome functions');
const welcomeFunctions = script.slice(start, end);

function makeContext(initialValue = null) {
  const store = new Map();
  if (initialValue !== null) store.set('drukma-welcome-seen-v10', initialValue);
  const ctx = {
    localStorage: {
      getItem: key => store.has(key) ? store.get(key) : null,
      setItem: (key, value) => store.set(key, value),
    },
    welcomeBackdrop: { hidden: true },
    welcomeStart: { focused: false, handler: null, focus() { this.focused = true; }, addEventListener(type, fn) { if (type === 'click') this.handler = fn; } },
    welcomeVoiceCalls: 0,
    startWelcomeVoice() { this.welcomeVoiceCalls++; },
    portraitStage: { focused: false, focus() { this.focused = true; } },
  };
  vm.createContext(ctx);
  vm.runInContext(`${welcomeFunctions}\nstartWelcomeVoice=()=>{welcomeVoiceCalls++};\nwelcomeStart.addEventListener("click",()=>{void startWelcomeVoice()});\nglobalThis.api={openWelcome,closeWelcome};`, ctx);
  return { ctx, store };
}

test('first visit displays welcome and focuses its primary action', () => {
  const { ctx } = makeContext();
  ctx.api.openWelcome();
  assert.equal(ctx.welcomeBackdrop.hidden, false);
  assert.equal(ctx.welcomeStart.focused, true);
});

test('closing welcome stores the one-time flag and returning visit stays hidden', () => {
  const { ctx, store } = makeContext();
  ctx.api.openWelcome();
  ctx.api.closeWelcome(false);
  assert.equal(ctx.welcomeBackdrop.hidden, true);
  assert.equal(store.get('drukma-welcome-seen-v10'), '1');
  ctx.api.openWelcome();
  assert.equal(ctx.welcomeBackdrop.hidden, true);
});

test('a separate browser with no flag receives its own first-visit welcome', () => {
  const { ctx } = makeContext();
  ctx.api.openWelcome();
  assert.equal(ctx.welcomeBackdrop.hidden, false);
});

test('the revised greeting is not suppressed by previous v8 or v9 flags', () => {
  const { ctx } = makeContext();
  ctx.localStorage.setItem('drukma-welcome-seen-v8', '1');
  ctx.localStorage.setItem('drukma-welcome-seen-v9', '1');
  ctx.api.openWelcome();
  assert.equal(ctx.welcomeBackdrop.hidden, false);
});

test('the saved concise greeting and multilingual invitation are present', () => {
  assert.match(html, /ཀུ་ཟུ་བཟང་པོ། ❤️/);
  assert.match(html, /Heyyy, sweetheart!/);
  assert.match(html, /Speak to me in any language you like/);
  assert.match(html, /A big warm welcome to DRUKMA!/);
  assert.match(html, /Your voice\. Your language\. Your companion\./);
  assert.doesNotMatch(html, /Send me your voice/);
});


test('Let’s talk starts the Gemini spoken welcome only when the primary button is clicked', () => {
  const { ctx } = makeContext();
  ctx.api.openWelcome();
  assert.equal(ctx.welcomeVoiceCalls, 0, 'opening the written card does not start audio');
  assert.equal(typeof ctx.welcomeStart.handler, 'function', 'primary action has a click handler');
  ctx.welcomeStart.handler();
  assert.equal(ctx.welcomeVoiceCalls, 1, 'primary action starts the spoken welcome');
});
