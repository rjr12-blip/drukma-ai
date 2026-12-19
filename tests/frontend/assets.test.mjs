import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const required = [
  'quiet-valley.webp', 'companion-portrait.webp', 'voice-identity.webp',
  'thinking.webp', 'environment.webp', 'listening.webp',
  'companion-scene.webp', 'speaking.webp', 'night-sanctuary.webp'
];

test('all nine original visual assets exist and are non-empty', () => {
  for (const name of required) {
    const asset = path.join(root, 'assets', name);
    assert.ok(fs.existsSync(asset), `missing asset: assets/${name}`);
    assert.ok(fs.statSync(asset).size > 1000, `asset is unexpectedly small: ${name}`);
  }
});

test('all statically referenced local assets resolve from the hosting root', () => {
  const refs = new Set([...html.matchAll(/(?:src|href)=[\"'](assets\/[^\"']+)/g)].map(m => m[1]));
  for (const ref of refs) assert.ok(fs.existsSync(path.join(root, ref)), `broken local reference: ${ref}`);
});

test('welcome overlay is present and initialization invokes it', () => {
  assert.match(html, /id="welcomeBackdrop"/);
  assert.match(html, /function initialize\(\)[\s\S]*?openWelcome\(\)/);
  assert.match(html, /drukma-welcome-seen-v10/);
});
