// The README says what works with a local model (Ollama) behind Claude Code, and what to set,
// so people running one don't find out from a silently truncated context.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const README = fs.readFileSync(new URL('../README.md', import.meta.url), 'utf8');
const section = README.split(/^## /m).find((s) => s.startsWith('Local models (Ollama)')) || '';

test('the README has a "Local models (Ollama)" section before the FAQ', () => {
  assert.ok(section, 'no "## Local models (Ollama)" section');
  assert.ok(README.indexOf('## Local models (Ollama)') < README.indexOf('## FAQ'));
});

test('it says the scripts call no model and need no API key', () => {
  assert.match(section, /no model|never calls? a model/i);
  assert.match(section, /API key/);
});

test('it names the context-size setting and a 64k minimum', () => {
  assert.match(section, /OLLAMA_CONTEXT_LENGTH/);
  assert.match(section, /num_ctx/);
  assert.match(section, /64k|65536/);
});

test('it says the skills need tool calling and that the evals use Claude, not local models', () => {
  assert.match(section, /tool call/i);
  assert.match(section, /eval/i);
  assert.match(section, /https:\/\/docs\.ollama\.com\//);
});

test('it explains the automatic compact output, --compact and TOOL_SCOUT_LOCAL_MODEL', () => {
  assert.match(section, /--compact/);
  assert.match(section, /TOOL_SCOUT_LOCAL_MODEL=0/);
  assert.match(section, /top 12/);
});

test('it shows how to measure a local model with npm run eval:local', () => {
  assert.match(section, /npm run eval:local -- --model/);
});

test('it says install and build refuse under a local model, and that TOOL_SCOUT_LOCAL_MODEL=0 does not lift it', () => {
  assert.match(section, /install and build refuse/i);
  assert.match(section, /does not lift/i);
});
