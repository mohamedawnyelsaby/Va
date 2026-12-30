// src/lib/plan/generate.ts
// Talking to the model, and nothing else. The route above this decides who may
// ask and what is stored; this module decides what is sent, what comes back,
// and what the caller is told when it does not come back at all.
//
// Every failure is a named reason, never a thrown error, so the screen can say
// what happened in the same words the design specified.

import { planOutputTokens } from '@/lib/ai/daily-ceiling';
import { attemptTimeoutMs, backoffMs, capacityFailure, sleep } from '@/lib/ai/retry';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import {
  materializePlan,
  modelDaySchema,
  modelItemSchema,
  modelPlanSchema,
  type Brief,
  type ModelDay,
  type ModelItem,
  type PlanDocument,
} from './schema';
import {
  buildAddItemPrompt,
  buildDayPrompt,
  buildGeneratePrompt,
  buildRepairPrompt,
  buildReplaceItemPrompt,
  COMPACT_RETRY,
} from './prompt';

export type PlanFailure = 'ai_unavailable' | 'ai_timeout' | 'ai_busy' | 'ai_malformed';

export const FAILURE_STATUS: Record<PlanFailure, number> = {
  ai_unavailable: 503,
  ai_timeout: 504,
  ai_busy: 503,
  ai_malformed: 502,
};

const GEMINI_TIMEOUT_MS = 20_000;
const OPENAI_TIMEOUT_MS = 25_000;
// Groq's free tier is the second provider that costs nothing; a plan is worth
// waiting for but not worth the whole deadline.
const GROQ_TIMEOUT_MS = 15_000;
const GROQ_BASE_URL = 'https://api.groq.com/openai/v1';
// Every call for one request, repair included, shares this. It must stay below
// the route's maxDuration (60s), so the route can still refund the budget.
export const TOTAL_TIMEOUT_MS = 50_000;
// Kept back from the deadline so the last attempt cannot run past it and the
// route always has room to refund and answer.
export const ATTEMPT_RESERVE_MS = 2_000;
// An attempt shorter than this cannot produce a reply, so it is not worth
// starting; it is also the floor a fair share is raised to.
const MIN_ATTEMPT_MS = 3_000;
// Capacity spikes are short. Three tries per model rides one out and still ends
// well inside the deadline; more than that just makes a real outage slower.
const MAX_TRIES_PER_MODEL = 3;
const MAX_OUTPUT_TOKENS = 3000;

/** Defaults checked against https://ai.google.dev/gemini-api/docs/deprecations (2026-10-12). */
function geminiModels(): string[] {
  return (process.env.GEMINI_MODELS || 'gemini-3.8-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean);
}

function openAiModel(): string {
  return process.env.OPENAI_MODEL || 'gpt-4o-mini';
}

/**
 * Groq serves the OpenAI chat-completions shape, so it slots in as another
 * provider rather than another integration. The default is the model Groq's
 * own docs list first among the production models that do structured JSON:
 * openai/gpt-oss-120b, 500 tokens/sec, 65,536 max completion, 10 requests a
 * minute and 8K tokens a minute on the free tier (console.groq.com/docs/models
 * and /docs/rate-limits, read 2026-12-22). Override with GROQ_MODEL.
 */
function groqModel(): string {
  return process.env.GROQ_MODEL || 'openai/gpt-oss-120b';
}

export function aiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.GEMINI_API_KEY || env.OPENAI_API_KEY || env.GROQ_API_KEY);
}

export interface CallOptions {
  fetchImpl?: typeof fetch;
  maxTokens?: number;
  /** Per-model Gemini timeout, for replies too long for the default. */
  geminiTimeoutMs?: number;
  /** ms since epoch after which no provider call may still be running. */
  deadline?: number;
}

export type CallResult =
  | { ok: true; text: string; /** The provider stopped at the output cap, so the reply is incomplete. */ truncated?: boolean }
  | { ok: false; reason: PlanFailure; detail?: string };

const isTimeout = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  ['TimeoutError', 'AbortError'].includes((error as { name?: string }).name ?? '');

/** One model call: Gemini models in order, then OpenAI. */
export async function callModel(
  system: string,
  user: string,
  options: CallOptions = {}
): Promise<CallResult> {
  const doFetch = options.fetchImpl ?? fetch;
  const maxTokens = options.maxTokens ?? MAX_OUTPUT_TOKENS;

  if (!aiConfigured()) {
    return { ok: false, reason: 'ai_unavailable' };
  }

  let timedOut = false;
  const deadline = options.deadline ?? Date.now() + TOTAL_TIMEOUT_MS;
  const within = (limit: number) => AbortSignal.timeout(Math.max(1, Math.min(limit, deadline - Date.now())));

  // What each model was asked and what it last said. The failure detail is the
  // only thing an operator sees in production, so it names every model that was
  // tried rather than the last one to complain.
  const tried = new Map<string, { tries: number; last: string }>();
  const note = (model: string, last: string) => {
    const seen = tried.get(model);
    tried.set(model, { tries: (seen?.tries ?? 0) + 1, last: last.slice(0, 90) });
  };
  const summary = () =>
    [...tried].map(([model, entry]) => `${model}: ${entry.last} (${entry.tries} ${entry.tries === 1 ? 'try' : 'tries'})`);

  /** What is left for another attempt, after the reserve the failure path needs. */
  const room = () => deadline - Date.now() - ATTEMPT_RESERVE_MS;

  const geminiKey = process.env.GEMINI_API_KEY;
  const models = geminiKey ? geminiModels() : [];
  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    // Models still waiting their turn, this one included: each gets its share
    // of what is left, so one slow model cannot spend the whole deadline.
    const slotsLeft = models.length - index;

    for (let attempt = 1; attempt <= MAX_TRIES_PER_MODEL; attempt += 1) {
      const remaining = room();
      if (remaining < MIN_ATTEMPT_MS) {
        timedOut = true;
        break;
      }
      const timeoutMs = attemptTimeoutMs({
        remainingMs: remaining,
        slotsLeft,
        capMs: options.geminiTimeoutMs ?? GEMINI_TIMEOUT_MS,
        minimumMs: MIN_ATTEMPT_MS,
      });

      let retry = false;
      try {
        const res = await doFetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            signal: within(timeoutMs),
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey as string },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: system }] },
              contents: [{ role: 'user', parts: [{ text: user }] }],
              generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
            }),
          }
        );
        const data = await res.json().catch(() => null);
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        // A reply the provider cut off at maxOutputTokens is not a reply the
        // model chose to write: it ends mid-object. Say so, so the caller can
        // ask for something that fits instead of trying to repair a fragment.
        if (typeof text === 'string' && text.trim()) {
          return data?.candidates?.[0]?.finishReason === 'MAX_TOKENS'
            ? { ok: true, text, truncated: true }
            : { ok: true, text };
        }
        const message = data?.error?.message || (res.ok ? 'empty response' : `HTTP ${res.status}`);
        note(model, message);
        // Capacity and gateways clear up; an empty 200 does not.
        retry = capacityFailure(res.status, message);
        logger.warn(`[plan] Gemini ${model} failed: ${message.slice(0, 120)}`);
      } catch (error) {
        if (isTimeout(error)) {
          // Slow, not busy: the same model would take the same time again.
          timedOut = true;
          note(model, 'timeout');
          logger.warn(`[plan] Gemini ${model} timed out`);
        } else {
          note(model, error instanceof Error ? error.message : String(error));
          retry = true;
          logger.warn(`[plan] Gemini ${model} failed: ${error instanceof Error ? error.name : 'error'}`);
        }
      }

      if (!retry || attempt === MAX_TRIES_PER_MODEL) {break;}
      const wait = backoffMs(attempt);
      if (room() - wait < MIN_ATTEMPT_MS) {break;}
      await sleep(wait);
    }

    if (room() < MIN_ATTEMPT_MS) {break;}
  }

  /**
   * One provider that speaks the OpenAI chat-completions shape. OpenAI and Groq
   * are the same call with a different base URL, key and model, so they share
   * this: a capacity failure is retried with the same jittered backoff as
   * Gemini, a timeout is not.
   */
  const compatible = async (
    label: string,
    url: string,
    key: string,
    model: string,
    timeoutMs: number,
    tokenField: 'max_tokens' | 'max_completion_tokens'
  ): Promise<CallResult | null> => {
    for (let attempt = 1; attempt <= MAX_TRIES_PER_MODEL; attempt += 1) {
      const remaining = room();
      if (remaining < MIN_ATTEMPT_MS) {
        timedOut = true;
        note(label, 'no time left');
        return null;
      }
      let retry = false;
      try {
        const res = await doFetch(url, {
          method: 'POST',
          signal: within(Math.min(timeoutMs, remaining)),
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
          body: JSON.stringify({
            model,
            [tokenField]: maxTokens,
            temperature: 0.7,
            messages: [
              { role: 'system', content: system },
              { role: 'user', content: user },
            ],
          }),
        });
        const data = await res.json().catch(() => null);
        const text = data?.choices?.[0]?.message?.content;
        if (typeof text === 'string' && text.trim()) {
          return data?.choices?.[0]?.finish_reason === 'length'
            ? { ok: true, text, truncated: true }
            : { ok: true, text };
        }
        const message = data?.error?.message || (res.ok ? 'empty response' : `HTTP ${res.status}`);
        note(label, message);
        retry = capacityFailure(res.status, message);
        logger.warn(`[plan] ${label} failed: ${message.slice(0, 120)}`);
      } catch (error) {
        if (isTimeout(error)) {
          timedOut = true;
          note(label, 'timeout');
          logger.warn(`[plan] ${label} timed out`);
        } else {
          note(label, error instanceof Error ? error.message : String(error));
          retry = true;
          logger.warn(`[plan] ${label} failed`);
        }
      }
      if (!retry || attempt === MAX_TRIES_PER_MODEL) {return null;}
      const wait = backoffMs(attempt);
      if (room() - wait < MIN_ATTEMPT_MS) {return null;}
      await sleep(wait);
    }
    return null;
  };

  // aiConfigured() is true with only one key, so the chain can be one provider
  // deep without anything saying so. A failure detail that lists only Gemini
  // reads as "Gemini was busy"; it must also say what was behind it, including
  // when the answer is "nothing".
  const openAiKey = process.env.OPENAI_API_KEY;
  if (!openAiKey) {note('openai', 'not configured');}
  else {
    const result = await compatible(
      'openai',
      'https://api.openai.com/v1/chat/completions',
      openAiKey,
      openAiModel(),
      OPENAI_TIMEOUT_MS,
      'max_tokens'
    );
    if (result) {return result;}
  }

  // Groq: free, OpenAI-compatible, and the only second provider this app can
  // have without a bill. It runs after Gemini is exhausted, like OpenAI.
  const groqKey = process.env.GROQ_API_KEY;
  if (!groqKey) {note('groq', 'not configured');}
  else {
    const result = await compatible(
      'groq',
      `${GROQ_BASE_URL}/chat/completions`,
      groqKey,
      groqModel(),
      GROQ_TIMEOUT_MS,
      'max_completion_tokens'
    );
    if (result) {return result;}
  }

  const detail = summary().join(' | ').slice(0, 400);
  if (timedOut) {return { ok: false, reason: 'ai_timeout', detail };}
  return { ok: false, reason: 'ai_busy', detail };
}

/** The first JSON object in a reply, with fences and chatter removed. */
export function extractJson(text: string): unknown | null {
  const cleaned = text
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) {return null;}
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

function problems(error: z.ZodError): string[] {
  return error.issues
    .slice(0, 8)
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`);
}

export type JsonResult<T> = { ok: true; value: T } | { ok: false; reason: PlanFailure; detail?: string };

/**
 * Ask for one object in a schema. One repair attempt: the model gets its own
 * output and the validation problems. After that, nothing is invented to fill
 * the gap — the caller is told the reply could not be read.
 */
export async function askForJson<S extends z.ZodTypeAny>(
  schema: S,
  system: string,
  user: string,
  options: CallOptions = {}
): Promise<JsonResult<z.infer<S>>> {
  const deadline = options.deadline ?? Date.now() + TOTAL_TIMEOUT_MS;
  const first = await callModel(system, user, { ...options, deadline });
  if (!first.ok) {return first;}

  const parsed = extractJson(first.text);
  const checked = parsed === null ? null : schema.safeParse(parsed);
  if (checked?.success) {return { ok: true, value: checked.data };}

  // Cut off at the output limit: the reply is a fragment, not an answer the
  // model got wrong. Repairing it asks for the same object at the same size and
  // is cut off in the same place, so ask for the same object written smaller
  // instead, in the budget this request already paid for.
  if (first.truncated) {
    const second = await callModel(system, `${user}\n\n${COMPACT_RETRY}`, { ...options, deadline });
    if (!second.ok) {return second;}

    const parsedAgain = extractJson(second.text);
    const checkedAgain = parsedAgain === null ? null : schema.safeParse(parsedAgain);
    if (checkedAgain?.success) {return { ok: true, value: checkedAgain.data };}

    return {
      ok: false,
      reason: 'ai_malformed',
      detail: second.truncated
        ? 'cut off at the output limit twice'
        : 'not JSON after the compact retry',
    };
  }

  const repair = buildRepairPrompt({
    raw: first.text,
    problems: checked ? problems(checked.error) : ['the reply was not JSON'],
  });
  const second = await callModel(repair.system, repair.user, { ...options, deadline });
  if (!second.ok) {return second;}

  const parsedAgain = extractJson(second.text);
  const checkedAgain = parsedAgain === null ? null : schema.safeParse(parsedAgain);
  if (checkedAgain?.success) {return { ok: true, value: checkedAgain.data };}

  return {
    ok: false,
    reason: 'ai_malformed',
    detail: checkedAgain ? problems(checkedAgain.error).join(' | ') : 'not JSON after repair',
  };
}

export interface GenerateArgs {
  brief: Brief;
  today: string;
  timezone: string;
  language: string;
  dayCount: number;
  fetchImpl?: typeof fetch;
}

export type GenerateResult =
  | { ok: true; plan: PlanDocument; removed: string[] }
  | { ok: false; reason: PlanFailure; detail?: string };

export async function generatePlan(args: GenerateArgs): Promise<GenerateResult> {
  const { system, user } = buildGeneratePrompt(args);
  const result = await askForJson(modelPlanSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: planOutputTokens(args.dayCount),
    ...(args.dayCount > 4 ? { geminiTimeoutMs: 35_000 } : {}),
  });
  if (!result.ok) {return result;}
  const { plan, removed } = materializePlan(args.brief, result.value);
  return { ok: true, plan, removed };
}

export interface FragmentResult<T> {
  ok: boolean;
  value?: T;
  reason?: PlanFailure;
  detail?: string;
}

export async function generateReplacementItem(
  args: Parameters<typeof buildReplaceItemPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelItem>> {
  const { system, user } = buildReplaceItemPrompt(args);
  const result = await askForJson(modelItemSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 700,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}

export async function generateAddedItem(
  args: Parameters<typeof buildAddItemPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelItem>> {
  const { system, user } = buildAddItemPrompt(args);
  const result = await askForJson(modelItemSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 700,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}

export async function generateDay(
  args: Parameters<typeof buildDayPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelDay>> {
  const { system, user } = buildDayPrompt(args);
  const result = await askForJson(modelDaySchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 1200,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}
