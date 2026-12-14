// Is Claude Code talking to a model on this machine (Ollama, LM Studio, llama.cpp)? Such models have
// far less context than Claude, so `all` and `recommend` then print fewer picks as compact JSON.
// Only the environment is read: ANTHROPIC_BASE_URL (which Claude Code's shells inherit) and the
// TOOL_SCOUT_LOCAL_MODEL override (1 on, 0 off). Nothing is sent anywhere.

/** How many picks a local model sees. Enough for the skill's 5, with room to filter. */
export const LOCAL_TOP = 12;

const LOOPBACK = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\]|0\.0\.0\.0|[\w-]+(?:\.[\w-]+)*\.localhost)$/i;

export function localModel(env = process.env) {
  const force = env.TOOL_SCOUT_LOCAL_MODEL;
  if (force === '0') return { local: false, why: 'TOOL_SCOUT_LOCAL_MODEL=0' };
  if (force === '1') return { local: true, why: 'TOOL_SCOUT_LOCAL_MODEL=1' };
  let host;
  try { host = new URL(env.ANTHROPIC_BASE_URL || '').hostname; } catch { return { local: false, why: null }; }
  return LOOPBACK.test(host) ? { local: true, why: 'ANTHROPIC_BASE_URL is on this machine' } : { local: false, why: null };
}

/** The note `all` and `recommend` add when they cut the list for a local model. */
export function localNote(why, shown, total) {
  return `Local model (${why}): showing the top ${shown} of ${total} as compact JSON to save context. Set TOOL_SCOUT_LOCAL_MODEL=0 for the full list.`;
}

/**
 * Install and build refuse under a local model, even with the experimental installer on: their consent
 * flow relies on the model asking before it confirms a plan. TOOL_SCOUT_LOCAL_MODEL=0 does not lift
 * this (it only changes output size); =1 turns it on.
 */
export function localModelGate(env = process.env) {
  const r = localModel({ ANTHROPIC_BASE_URL: env.ANTHROPIC_BASE_URL, TOOL_SCOUT_LOCAL_MODEL: env.TOOL_SCOUT_LOCAL_MODEL === '1' ? '1' : undefined });
  return { refuse: r.local, why: r.why };
}

export function localModelRefusal(what, why) {
  return [
    `Claude Code is running on a local model (${why}), so the experimental installer is off for it. Nothing was ${what}.`,
    'Small local models are weaker at the consent steps (asking you before a plan is confirmed). Install or build by hand after reading the repo, or switch Claude Code back to a Claude model.',
  ].join('\n');
}
