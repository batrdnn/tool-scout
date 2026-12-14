// `npm run eval:local -- --model NAME` runs the end-to-end eval with a local model as the judge.
// It reuses test/eval/e2e.mjs as it is (frozen) and keeps its cache out of test/eval/.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { localEvalOptions, runLocalEval, formatLocalEval } from './local-eval.mjs';

const EVAL_DIR = fileURLToPath(new URL('./eval/', import.meta.url));
const LOCAL = { ANTHROPIC_BASE_URL: 'http://localhost:11434' };

test('localEvalOptions needs --model', () => {
  assert.throws(() => localEvalOptions([], LOCAL), /--model/);
});

test('localEvalOptions refuses when ANTHROPIC_BASE_URL is not on this machine', () => {
  assert.throws(() => localEvalOptions(['--model', 'qwen3-coder'], {}), /ANTHROPIC_BASE_URL/);
  assert.throws(() => localEvalOptions(['--model', 'qwen3-coder'], { ANTHROPIC_BASE_URL: 'https://api.example.com' }), /ANTHROPIC_BASE_URL/);
});

test('localEvalOptions: both sets by default, --set picks one, and the cache is never inside test/eval/', () => {
  const o = localEvalOptions(['--model', 'qwen3-coder'], LOCAL);
  assert.equal(o.model, 'qwen3-coder');
  assert.deepEqual(o.sets, ['main', 'holdout']);
  assert.ok(!path.resolve(o.cacheDir).startsWith(EVAL_DIR), o.cacheDir);
  assert.deepEqual(localEvalOptions(['--model', 'm', '--set', 'holdout'], LOCAL).sets, ['holdout']);
  assert.throws(() => localEvalOptions(['--model', 'm', '--cache', path.join(EVAL_DIR, 'x')], LOCAL), /test\/eval/);
});

test('runLocalEval scores a judge and caches only in the given folder', async () => {
  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'local-eval-'));
  const before = fs.readdirSync(path.join(EVAL_DIR, 'e2e-cache')).length;
  const judge = async (_prompt, shortlist) => shortlist.slice(0, 3);
  const rows = await runLocalEval({ model: 'fake-local', sets: ['main'], cacheDir, judge });
  assert.ok(rows.length > 0);
  for (const r of rows) { assert.equal(r.model, 'fake-local'); assert.equal(r.picks.length, Math.min(3, r.shortlist)); }
  assert.equal(fs.readdirSync(cacheDir).length, rows.length);
  assert.equal(fs.readdirSync(path.join(EVAL_DIR, 'e2e-cache')).length, before);
  const text = formatLocalEval(rows);
  assert.match(text, /fake-local/);
  assert.match(text, /main\s+MEAN/);
});
