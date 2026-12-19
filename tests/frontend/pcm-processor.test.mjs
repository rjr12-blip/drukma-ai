import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const source = fs.readFileSync(path.join(root, "assets/pcm-processor.js"), "utf8");

function runProcessor(inputRate, blocks, blockSize = 128) {
  let Processor;
  const emitted = [];
  const context = {
    sampleRate: inputRate,
    AudioWorkletProcessor: class {
      constructor() {
        this.port = { postMessage(buffer) { emitted.push(...new Int16Array(buffer)); } };
      }
    },
    registerProcessor(_name, constructor) { Processor = constructor; },
  };
  vm.runInNewContext(source, context);
  const processor = new Processor();
  let absoluteInputIndex = 0;
  for (let block = 0; block < blocks; block++) {
    const samples = Float32Array.from({ length: blockSize }, () => {
      const value = absoluteInputIndex / 32768;
      absoluteInputIndex++;
      return value;
    });
    processor.process([ [samples] ]);
  }
  return { emitted, pendingOutput: processor.output, inputCount: absoluteInputIndex };
}

test("48 kHz resampling preserves phase across 128-frame render blocks", () => {
  const result = runProcessor(48000, 50);
  const output = [...result.emitted, ...result.pendingOutput.map(Math.round)];
  assert.equal(output.length, Math.floor(result.inputCount / 3));
  for (let i = 0; i < output.length; i++) {
    assert.ok(Math.abs(output[i] - i * 3) <= 1, `sample ${i} drifted: got ${output[i]}, expected ${i * 3}`);
  }
});

test("44.1 kHz resampling retains fractional phase across render blocks", () => {
  const result = runProcessor(44100, 100);
  const output = [...result.emitted, ...result.pendingOutput.map(Math.round)];
  const expectedCount = Math.ceil((result.inputCount - 1) / (44100 / 16000));
  assert.equal(output.length, expectedCount);
  for (let i = 0; i < output.length; i++) {
    const expectedInputPosition = i * (44100 / 16000);
    assert.ok(Math.abs(output[i] - expectedInputPosition) <= 1.6,
      `sample ${i} drifted: got ${output[i]}, expected ${expectedInputPosition}`);
  }
});
