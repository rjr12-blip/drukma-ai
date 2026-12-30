import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const wrangler = fs.readFileSync(path.join(root, "wrangler.jsonc"), "utf8");
const worker = fs.readFileSync(path.join(root, "src/index.js"), "utf8");
const expectedOrigin = "https://test-live-function-calling-smoke-drukma-ai-live-test.rajensubba559.workers.dev";

test("frontend HTTP and WebSocket endpoints target the active test Worker", () => {
  assert.ok(html.includes(`const API_BASE="${expectedOrigin}";`));
  assert.ok(html.includes('const WS_URL=API_BASE.replace(/^https:/,"wss:")+"/ws";'));
  assert.doesNotMatch(html, /drukma-ai-api\.rajensubba559\.workers\.dev/);
});

test("root Cloudflare configuration and Worker identity match the frontend target", () => {
  assert.match(wrangler, /"name"\s*:\s*"drukma-ai-live-test"/);
  assert.match(wrangler, /"main"\s*:\s*"src\/index\.js"/);
  assert.match(worker, /service:\s*"drukma-ai-live-test"/);
});
