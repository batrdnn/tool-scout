// End-to-end eval with a local model as the judge (Ollama, LM Studio, llama.cpp behind Claude Code):
//
//   ANTHROPIC_BASE_URL=http://localhost:11434 npm run eval:local -- --model qwen3-coder [--set main|holdout|both] [--cache DIR]
//
// It runs test/eval/e2e.mjs as it is (the judge prompt is frozen): the same `claude -p` judge, which
// reaches the local model through the environment Claude Code is given. Judgments are cached by
// (model, prompt) in --cache (default: a folder in the OS temp dir), never in test/eval/, which is frozen.
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runE2E, claudeJudge } from './eval/e2e.mjs';
import { localModel } from '../scripts/lib/local-model.mjs';

const EVAL_DIR = fileURLToPath(new URL('./eval/', import.meta.url));

export function localEvalOptions(argv, env = process.env) {
  const val = (k, d) => (argv.includes(k) ? argv[argv.indexOf(k) + 1] : d);
  const model = val('--model');
  if (!model) throw new Error('--model NAME is required: the local model to judge with (e.g. qwen3-coder)');
  if (!localModel({ ANTHROPIC_BASE_URL: env.ANTHROPIC_BASE_URL }).local) {
    throw new Error('ANTHROPIC_BASE_URL must point at a model on this machine (e.g. http://localhost:11434 for Ollama); for Claude, use npm run eval:e2e');
  }
  const which = val('--set', 'both');
  const sets = which === 'both' ? ['main', 'holdout'] : [which];
  const cacheDir = path.resolve(val('--cache', path.join(os.tmpdir(), 'tool-scout-local-eval')));
  if ((cacheDir + path.sep).startsWith(EVAL_DIR)) throw new Error('--cache must be outside test/eval/ (it is frozen)');
  return { model, sets, cacheDir, refresh: argv.includes('--refresh') };
}

export async function runLocalEval({ model, sets, cacheDir, refresh = false, judge = null, log = () => {} }) {
  const doJudge = judge || claudeJudge(model);
  const rows = [];
  for (const set of sets) rows.push(...(await runE2E({ set, model, cacheDir, judge: doJudge, refresh, log })));
  return rows;
}

export function formatLocalEval(rows) {
  const f = (x) => x.toFixed(2);
  const out = [`End-to-end eval, local judge: ${rows[0]?.model}. p@k = relevant / min(k, returned); fp@k = relevant / k.`, '',
    'set      persona      script p@3  e2e p@3 p@5  fp@3 fp@5  picks'];
  for (const set of [...new Set(rows.map((r) => r.set))]) {
    const rs = rows.filter((r) => r.set === set);
    const line = (name, g) => `${set.padEnd(8)} ${name.padEnd(12)} ${f(g('scriptP3'))}        ${f(g('e2eP3'))}    ${f(g('e2eP5'))} ${f(g('e2eFP3'))} ${f(g('e2eFP5'))}  ${g('picksCount').toFixed(1)}`;
    for (const r of rs) out.push(line(r.persona, (k) => r[k]));
    out.push(line('MEAN', (k) => rs.reduce((a, r) => a + r[k], 0) / rs.length));
  }
  return out.join('\n');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const opts = localEvalOptions(process.argv.slice(2));
    const rows = await runLocalEval({ ...opts, log: (m) => process.stderr.write(`[eval:local] ${m}\n`) });
    console.log(formatLocalEval(rows));
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
