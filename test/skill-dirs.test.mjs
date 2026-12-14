// Tests that read every skill list only real skill folders, so a stray file in skills/
// (macOS writes .DS_Store there when the folder is opened in Finder) doesn't break the suite.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { skillNames } from './skill-dirs.mjs';

test('skillNames lists folders with a SKILL.md and skips stray files and empty folders', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skill-dirs-'));
  try {
    fs.mkdirSync(path.join(dir, 'scout'));
    fs.writeFileSync(path.join(dir, 'scout', 'SKILL.md'), '# scout\n');
    fs.mkdirSync(path.join(dir, 'empty'));
    fs.writeFileSync(path.join(dir, '.DS_Store'), 'x');
    assert.deepEqual(skillNames(dir), ['scout']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("skillNames on the repo's skills/ finds the four skills", () => {
  assert.deepEqual(skillNames(), ['check', 'kickoff', 'me', 'scout']);
});
