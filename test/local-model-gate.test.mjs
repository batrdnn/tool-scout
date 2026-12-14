// A local model is weaker at the install and build consent flow (asking before it confirms a plan),
// so even with the experimental installer on, install and build refuse while Claude Code runs on a
// model on this machine. TOOL_SCOUT_LOCAL_MODEL=0 can't lift this: it only changes output size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { setExperimental } from '../scripts/lib/experimental.mjs';
import { localModelGate } from '../scripts/lib/local-model.mjs';
import { testEnv } from './run-tests.mjs';

const SCOUT = fileURLToPath(new URL('../scripts/scout.mjs', import.meta.url));
const LOCAL = 'http://localhost:11434';

test('localModelGate: refuses for a base URL on this machine or TOOL_SCOUT_LOCAL_MODEL=1, and =0 does not lift it', () => {
  assert.equal(localModelGate({ ANTHROPIC_BASE_URL: LOCAL }).refuse, true);
  assert.equal(localModelGate({ ANTHROPIC_BASE_URL: LOCAL, TOOL_SCOUT_LOCAL_MODEL: '0' }).refuse, true);
  assert.equal(localModelGate({ TOOL_SCOUT_LOCAL_MODEL: '1' }).refuse, true);
  assert.equal(localModelGate({}).refuse, false);
  assert.equal(localModelGate({ ANTHROPIC_BASE_URL: 'https://proxy.example.com' }).refuse, false);
});

function run(args, env) {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-lmgate-data-'));
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'scout-lmgate-home-'));
  setExperimental(data, true);
  const base = { ...process.env, NO_COLOR: '1' };
  delete base.ANTHROPIC_BASE_URL; delete base.TOOL_SCOUT_LOCAL_MODEL;
  const r = spawnSync(process.execPath, [SCOUT, ...args, '--data', data, '--home', home], { encoding: 'utf8', cwd: data, env: { ...base, ...env } });
  return { ...r, data, out: `${r.stdout}${r.stderr}` };
}

for (const args of [['install', 'o/r', '--plan'], ['install', 'o/r', '--confirm', 'abc'], ['build', '--start', '--form', 'skill', '--name', 'x'], ['build', '--confirm', 'abc'], ['build', '--confirm-hook', 'abc']]) {
  test(`with the experimental installer on, ${args.slice(0, 2).join(' ')} refuses under a local model and writes nothing`, () => {
    const r = run([...args, '--plain'], { ANTHROPIC_BASE_URL: LOCAL, TOOL_SCOUT_LOCAL_MODEL: '0' });
    assert.equal(r.status, 1, r.out);
    assert.match(r.out, /local model/i);
    assert.match(r.out, /Nothing was (installed|built)/);
    assert.doesNotMatch(r.out, /EXPERIMENTAL/, 'refused before the experimental warning');
    assert.ok(!fs.existsSync(path.join(r.data, 'drafts')), 'no draft folder');
  });
}

test('the refusal in --json says ok:false and why', () => {
  const o = JSON.parse(run(['build', '--start', '--form', 'skill', '--name', 'x', '--json'], { ANTHROPIC_BASE_URL: LOCAL }).stdout);
  assert.equal(o.ok, false);
  assert.equal(o.localModel, true);
  assert.match(o.reason, /local model/i);
});

test('without a local model, the experimental build still starts a draft (the gate is only for local models)', () => {
  const r = run(['build', '--start', '--form', 'skill', '--name', 'x', '--plain'], {});
  assert.equal(r.status, 0, r.out);
  assert.ok(fs.existsSync(path.join(r.data, 'drafts', 'x')));
});

test("the suite's own environment drops ANTHROPIC_BASE_URL and TOOL_SCOUT_LOCAL_MODEL, so results don't depend on the user's model", () => {
  const e = testEnv({ PATH: '/bin', ANTHROPIC_BASE_URL: LOCAL, TOOL_SCOUT_LOCAL_MODEL: '1' });
  assert.equal(e.ANTHROPIC_BASE_URL, undefined);
  assert.equal(e.TOOL_SCOUT_LOCAL_MODEL, undefined);
  assert.equal(e.PATH, '/bin');
});
