// A local model (Ollama, LM Studio, llama.cpp behind Claude Code) has a much smaller context than
// Claude. When ANTHROPIC_BASE_URL points at this machine, `all` and `recommend` print a shorter
// list as compact JSON, with a note. Ranking is untouched: the list is the same, only cut.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { localModel, LOCAL_TOP } from '../scripts/lib/local-model.mjs';

const SCOUT = fileURLToPath(new URL('../scripts/scout.mjs', import.meta.url));
const PROFILE = fileURLToPath(new URL('./fixtures/output/profile.json', import.meta.url));
const EVAL_CATALOG = fileURLToPath(new URL('./eval/catalog.json', import.meta.url));

test('localModel: a base URL on this machine is local', () => {
  for (const u of ['http://localhost:11434', 'http://127.0.0.1:1234/v1', 'http://[::1]:8080', 'http://ollama.localhost', 'http://0.0.0.0:11434']) {
    assert.equal(localModel({ ANTHROPIC_BASE_URL: u }).local, true, u);
  }
});

test('localModel: no base URL, a remote one, or a malformed one is not local', () => {
  assert.equal(localModel({}).local, false);
  assert.equal(localModel({ ANTHROPIC_BASE_URL: 'https://proxy.example.com' }).local, false);
  assert.equal(localModel({ ANTHROPIC_BASE_URL: 'http://localhost.example.com' }).local, false);
  assert.equal(localModel({ ANTHROPIC_BASE_URL: 'not a url' }).local, false);
});

test('localModel: TOOL_SCOUT_LOCAL_MODEL=1 turns it on, =0 turns it off, whatever the base URL', () => {
  assert.equal(localModel({ TOOL_SCOUT_LOCAL_MODEL: '1' }).local, true);
  assert.equal(localModel({ TOOL_SCOUT_LOCAL_MODEL: '0', ANTHROPIC_BASE_URL: 'http://localhost:11434' }).local, false);
});

function world() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-local-'));
  const data = path.join(root, 'data'), home = path.join(root, 'home');
  fs.mkdirSync(data); fs.mkdirSync(home);
  fs.copyFileSync(PROFILE, path.join(data, 'profile.json'));
  fs.copyFileSync(EVAL_CATALOG, path.join(data, 'catalog.json'));
  const base = { ...process.env };
  delete base.ANTHROPIC_BASE_URL; delete base.TOOL_SCOUT_LOCAL_MODEL;
  const run = (env, ...a) => spawnSync(process.execPath, [SCOUT, 'recommend', '--top', '25', '--json', '--offline', ...a, '--data', data, '--home', home],
    { encoding: 'utf8', cwd: root, env: { ...base, ...env } });
  return { run };
}

test('recommend with a local base URL: at most LOCAL_TOP picks, the same first ones, compact JSON, and a note', () => {
  const w = world();
  const full = w.run({});
  const local = w.run({ ANTHROPIC_BASE_URL: 'http://localhost:11434' });
  assert.equal(full.status, 0, full.stderr);
  assert.equal(local.status, 0, local.stderr);
  const f = JSON.parse(full.stdout), l = JSON.parse(local.stdout);
  assert.ok(f.recommendations.length > LOCAL_TOP, 'the fixture ranks more than LOCAL_TOP, so the cut is tested');
  assert.deepEqual(l.recommendations.map((r) => r.name), f.recommendations.slice(0, LOCAL_TOP).map((r) => r.name));
  assert.equal(local.stdout.trim().split('\n').length, 1, 'compact JSON is one line');
  assert.match(l.notes.join(' '), /local model/i);
  assert.match(l.notes.join(' '), /TOOL_SCOUT_LOCAL_MODEL=0/);
  assert.ok(local.stdout.length < full.stdout.length / 2, `${local.stdout.length} vs ${full.stdout.length}`);
});

test('recommend without a local model, or with TOOL_SCOUT_LOCAL_MODEL=0, is unchanged', () => {
  const w = world();
  const full = JSON.parse(w.run({}).stdout);
  assert.doesNotMatch(full.notes.join(' '), /local model/i);
  const off = JSON.parse(w.run({ ANTHROPIC_BASE_URL: 'http://localhost:11434', TOOL_SCOUT_LOCAL_MODEL: '0' }).stdout);
  assert.equal(off.recommendations.length, full.recommendations.length);
});

test('--compact does the same without any environment variable', () => {
  const w = world();
  const r = w.run({}, '--compact');
  assert.equal(r.status, 0, r.stderr);
  assert.equal(JSON.parse(r.stdout).recommendations.length, LOCAL_TOP);
});
