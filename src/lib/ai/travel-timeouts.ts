// src/lib/ai/travel-timeouts.ts
//
// The travel route's time budget, kept here so a test can compute the worst case
// without importing a route module (Next rejects unknown exports from one).
// Values are unchanged from the route, where they were FETCH_TIMEOUT_MS,
// GEMINI_TIMEOUT_MS and GEMINI_MODELS.
export const FETCH_TIMEOUT_MS = 15_000;
// Per Gemini model. Shorter than FETCH_TIMEOUT_MS so that one slow model leaves
// time to try the next model and then OpenAI within the function's budget.
export const GEMINI_TIMEOUT_MS = 8_000;

// One or more comma-separated Gemini model ids, tried in order. Configure
// via GEMINI_MODELS if Google retires/renames a model without notice.
// Defaults checked against https://ai.google.dev/gemini-api/docs/deprecations
// (2026-10-12): gemini-2.0-flash shut down 2026-06-01 and gemini-1.5-flash is
// long gone, so the old defaults always failed over to OpenAI.
export const GEMINI_MODELS = (process.env.GEMINI_MODELS || 'gemini-3.8-flash,gemini-3.5-flash-lite')
  .split(',')
  .map((m) => m.trim())
  .filter(Boolean);
